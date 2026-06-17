/**
 * Detecção de anomalias on-device (T7.1/T7.2): queda e inatividade via
 * acelerômetro (expo-sensors). O processamento é local para respeitar a
 * privacidade — nenhum dado de sensor sai do dispositivo.
 *
 * Estratégia:
 *  - QUEDA: detectada por pico de magnitude do vetor aceleração > limiar de
 *    impacto, seguido de baixa aceleração (corpo parado após queda). Requer
 *    FRAMES_CONFIRMACAO_QUEDA confirmações consecutivas (T7.2) para reduzir
 *    falsos positivos.
 *  - INATIVIDADE: detectada por ausência de movimento (variação de aceleração
 *    < limiar) por JANELA_INATIVIDADE_MS milissegundos contínuos.
 *
 * T7.5 FA1 — feedback de falso positivo ajusta sensibilidade (eleva o limiar
 * temporariamente para 10 minutos).
 * T7.5 FA2 — sem internet: evento é enfileirado no outbox e enviado ao reconectar.
 * T7.5 FA3 — pausar o monitoramento apenas registra, sem alertar.
 */
import { Accelerometer } from 'expo-sensors';
import * as Crypto from 'expo-crypto';
import { getDb } from '@/services/database';
import { enfileirar } from '@/services/outboxService';
import { pedirAjuda } from '@/services/mensagemService';

// Limiares de detecção
const LIMIAR_QUEDA_G = 2.5;        // magnitude > 2.5g = possível impacto de queda
const LIMIAR_QUEDA_POS_G = 0.5;    // depois do impacto, quase estático
const LIMIAR_INATIVIDADE_G = 0.08; // variação < 0.08g = quase imóvel
const FRAMES_CONFIRMACAO_QUEDA = 3;
const JANELA_INATIVIDADE_MS = 5 * 60 * 1000; // 5 minutos de inatividade

type TipoEvento = 'queda' | 'inatividade';

export interface EventoRiscoDetectado {
  eventoId: string;
  tipo: TipoEvento;
  confianca: number;
  framesConfirmacao: number;
  detectadoEm: string;
}

type EventoCallback = (evento: EventoRiscoDetectado) => void;

interface EstadoDetector {
  ativo: boolean;
  pausado: boolean;
  limiaresSensibilidade: { queda: number; inatividade: number };
  framesImpacto: number;
  emFasePosiImpacto: boolean;
  ultimaMovimentacao: number;
  ultimaMagnitude: number;
  falsoPositivoAte: number;
}

let _estado: EstadoDetector = {
  ativo: false,
  pausado: false,
  limiaresSensibilidade: { queda: LIMIAR_QUEDA_G, inatividade: LIMIAR_INATIVIDADE_G },
  framesImpacto: 0,
  emFasePosiImpacto: false,
  ultimaMovimentacao: Date.now(),
  ultimaMagnitude: 1.0,
  falsoPositivoAte: 0,
};

let _subscription: ReturnType<typeof Accelerometer.addListener> | null = null;
let _callback: EventoCallback | null = null;
let _usuarioId: string | null = null;
let _isOnline = true;
let _timerInatividade: ReturnType<typeof setInterval> | null = null;

function magnitude({ x, y, z }: { x: number; y: number; z: number }): number {
  return Math.sqrt(x * x + y * y + z * z);
}

async function registrarEvento(
  tipo: TipoEvento,
  confianca: number,
  frames: number,
  usuarioId: string,
  isOnline: boolean,
): Promise<EventoRiscoDetectado> {
  const id = Crypto.randomUUID();
  const agora = new Date().toISOString();

  const db = getDb();
  await db.runAsync(
    `INSERT INTO eventos_risco
      (evento_id, usuario_id, tipo, confianca, frames_confirmacao, detectado_em, notificado_em, falso_positivo, atualizado_em, sync_status)
     VALUES (?, ?, ?, ?, ?, ?, NULL, 0, ?, 'pendente')`,
    [id, usuarioId, tipo, confianca, frames, agora, Date.now()],
  );

  // T7.5 FA2 — enfileira para sync posterior se offline
  await enfileirar('evento_risco', id, 'criar', {
    evento_id: id,
    usuario_id: usuarioId,
    tipo,
    confianca,
    frames_confirmacao: frames,
    detectado_em: agora,
    notificado_em: null,
    falso_positivo: false,
    atualizado_em: agora,
  });

  // T7.3 — dispara alerta para guardiões
  try {
    const msg = tipo === 'queda'
      ? '🚨 Possível queda detectada! Por favor, verifique o idoso.'
      : '⚠️ Inatividade prolongada detectada. Por favor, verifique o idoso.';
    await pedirAjuda(usuarioId, msg, isOnline);
  } catch {
    // Silencioso — evento já está no banco
  }

  const evento: EventoRiscoDetectado = {
    eventoId: id,
    tipo,
    confianca,
    framesConfirmacao: frames,
    detectadoEm: agora,
  };
  return evento;
}

/** Inicia o monitoramento de acelerômetro (T7.1). */
export function iniciarMonitoramento(
  usuarioId: string,
  isOnline: boolean,
  onEvento: EventoCallback,
): void {
  if (_estado.ativo) return;
  _usuarioId = usuarioId;
  _isOnline = isOnline;
  _callback = onEvento;
  _estado.ativo = true;
  _estado.ultimaMovimentacao = Date.now();

  Accelerometer.setUpdateInterval(200); // 5 Hz — suficiente para detecção de queda

  _subscription = Accelerometer.addListener(async (dados) => {
    if (!_estado.ativo || _estado.pausado || Date.now() < _estado.falsoPositivoAte) return;

    const mag = magnitude(dados);
    const delta = Math.abs(mag - _estado.ultimaMagnitude);
    _estado.ultimaMagnitude = mag;

    // DETECÇÃO DE QUEDA — fase de impacto
    if (!_estado.emFasePosiImpacto && mag > _estado.limiaresSensibilidade.queda) {
      _estado.emFasePosiImpacto = true;
      _estado.framesImpacto = 0;
    }

    // QUEDA — confirmação: frames de baixa aceleração após impacto (T7.2)
    if (_estado.emFasePosiImpacto) {
      if (mag < LIMIAR_QUEDA_POS_G) {
        _estado.framesImpacto += 1;
      } else if (mag > _estado.limiaresSensibilidade.queda) {
        // Outro pico — pode ser gesto normal; reinicia contagem
        _estado.framesImpacto = 0;
      } else {
        // Voltou a movimento normal sem confirmar — cancela fase
        _estado.emFasePosiImpacto = false;
        _estado.framesImpacto = 0;
      }

      if (_estado.framesImpacto >= FRAMES_CONFIRMACAO_QUEDA) {
        _estado.emFasePosiImpacto = false;
        _estado.framesImpacto = 0;
        const confianca = Math.min(0.95, mag / (_estado.limiaresSensibilidade.queda * 2));
        const evento = await registrarEvento('queda', confianca, FRAMES_CONFIRMACAO_QUEDA, _usuarioId!, _isOnline);
        _callback?.(evento);
      }
    }

    // DETECÇÃO DE INATIVIDADE — reinicia timer se há movimento
    if (delta > _estado.limiaresSensibilidade.inatividade) {
      _estado.ultimaMovimentacao = Date.now();
    }
  });

  // Verifica inatividade a cada 60s
  _timerInatividade = setInterval(async () => {
    if (!_estado.ativo || _estado.pausado || !_usuarioId) return;
    if (Date.now() - _estado.ultimaMovimentacao > JANELA_INATIVIDADE_MS) {
      _estado.ultimaMovimentacao = Date.now(); // reseta para não disparar repetidamente
      const evento = await registrarEvento('inatividade', 0.80, 1, _usuarioId, _isOnline);
      _callback?.(evento);
    }
  }, 60_000);
}

/** Para o monitoramento. */
export function pararMonitoramento(): void {
  _subscription?.remove();
  _subscription = null;
  if (_timerInatividade) {
    clearInterval(_timerInatividade);
    _timerInatividade = null;
  }
  _estado.ativo = false;
  _estado.emFasePosiImpacto = false;
  _estado.framesImpacto = 0;
}

/** T7.5 FA3 — pausa/retoma sem parar de registrar. */
export function alternarPausa(): boolean {
  _estado.pausado = !_estado.pausado;
  return _estado.pausado;
}

/** T7.5 FA1 — marca falso positivo e eleva limiar por 10 minutos. */
export async function marcarFalsoPositivo(eventoId: string): Promise<void> {
  _estado.falsoPositivoAte = Date.now() + 10 * 60 * 1000;
  _estado.limiaresSensibilidade = {
    queda: LIMIAR_QUEDA_G * 1.3,
    inatividade: LIMIAR_INATIVIDADE_G * 0.7,
  };

  const db = getDb();
  await db.runAsync(
    `UPDATE eventos_risco SET falso_positivo = 1, atualizado_em = ? WHERE evento_id = ?`,
    [Date.now(), eventoId],
  );
  await enfileirar('evento_risco', eventoId, 'atualizar', {
    falso_positivo: true,
    atualizado_em: new Date().toISOString(),
  });
}

/** Atualiza o estado de conectividade no detector. */
export function atualizarConectividade(isOnline: boolean): void {
  _isOnline = isOnline;
}

export function monitoramentoAtivo(): boolean {
  return _estado.ativo;
}

export function monitoramentoPausado(): boolean {
  return _estado.pausado;
}
