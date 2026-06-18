/**
 * Orquestrador de lembretes (T5.3/T5.4): une extração via IA, criação local
 * (offline-first via lembreteRepository) e agendamento de notificação local.
 *
 * Fluxo principal:
 *  1. Chamar `gerarLembreteDeTexto(texto, usuarioId)` — usa o endpoint
 *     /assistant/extract para extrair título/data/categoria a partir de texto
 *     livre ou OCR.
 *  2. Persistir localmente via criarLembreteLocal + enfileirar outbox.
 *  3. Agendar notificação local via agendarNotificacaoLembrete.
 *
 * Se o usuário estiver offline ou o backend de IA falhar, `extrairLembrete`
 * lança e este serviço deixa o chamador tratar — a UI pode pedir que o
 * usuário preencha os campos manualmente (degradação graciosa).
 */
import { criarLembreteLocal, listarLembretesLocais } from '@/services/lembreteRepository';
import { extrairLembrete } from '@/services/assistantService';
import {
  agendarNotificacaoLembrete,
  cancelarNotificacaoLembrete,
  reagendarLembretes,
} from '@/services/notificationService';
import type { Lembrete } from '@/types';

function parseDataHoraIA(raw: string | undefined | null): string {
  if (!raw) return fallbackAmanha();

  const direto = new Date(raw);
  if (!isNaN(direto.getTime()) && raw.includes('-')) return direto.toISOString();

  const match = raw.match(/(\d{1,2})\s*[hH:]\s*(\d{0,2})/);
  if (match) {
    const horas = parseInt(match[1], 10);
    const minutos = match[2] ? parseInt(match[2], 10) : 0;
    if (horas >= 0 && horas <= 23 && minutos >= 0 && minutos <= 59) {
      const d = new Date();
      d.setHours(horas, minutos, 0, 0);
      if (d <= new Date()) d.setDate(d.getDate() + 1);
      return d.toISOString();
    }
  }

  return fallbackAmanha();
}

function fallbackAmanha(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}

export interface EntradaLembrete {
  titulo: string;
  descricao?: string;
  categoria: Lembrete['categoria'];
  dataHora: string;
  recorrencia?: string;
  origem: Lembrete['origem'];
}

/**
 * T5.3 — Gera um lembrete estruturado a partir de texto livre via IA
 * e persiste localmente. Retorna o objeto criado (pronto para agendamento).
 * Lança se o backend de IA falhar — tratar na UI para fallback manual.
 */
export async function gerarLembreteDeTexto(
  texto: string,
  usuarioId: string,
): Promise<Lembrete> {
  const extraido = await extrairLembrete(texto);

  const dataHora = parseDataHoraIA(extraido.dataHora);

  const lembrete = await criarLembreteLocal({
    usuarioId,
    titulo: extraido.titulo,
    categoria: (extraido.categoria as Lembrete['categoria']) || 'geral',
    dataHora,
    recorrencia: extraido.recorrencia || undefined,
    origem: 'ia',
  });

  try {
    await agendarNotificacaoLembrete(lembrete);
  } catch {
    // Notificação é best-effort — não impedir a criação do lembrete
  }
  return lembrete;
}

/**
 * Cria lembrete manualmente (entrada pelo usuário) e agenda notificação.
 * É o caminho padrão da tela de criação de lembrete (T5.5).
 */
export async function criarLembrete(
  entrada: EntradaLembrete,
  usuarioId: string,
): Promise<Lembrete> {
  const lembrete = await criarLembreteLocal({ ...entrada, usuarioId });
  try {
    await agendarNotificacaoLembrete(lembrete);
  } catch {
    // Notificação é best-effort
  }
  return lembrete;
}

/**
 * Exclui localmente e cancela notificação correspondente.
 */
export { cancelarNotificacaoLembrete };

/**
 * Chama após sync bem-sucedido para garantir que todos os lembretes
 * locais ainda tenham notificações agendadas (podem ter sido perdidas
 * caso o app tenha sido desinstalado/reinstalado, ex.: novo dispositivo).
 */
export async function reagendarAposSync(usuarioId: string): Promise<void> {
  const lembretes = await listarLembretesLocais(usuarioId);
  await reagendarLembretes(lembretes);
}
