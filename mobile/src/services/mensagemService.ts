/**
 * Serviço de mensagens (T6.1/T6.3). Envia mensagens online diretamente ou
 * enfileira no outbox quando offline (FA1 — fila offline, T2.2/T6.3).
 *
 * T6.5 — `pedirAjuda` envia mensagem de alerta para todos os guardiões via
 * POST /mensagens/ajuda, ou enfileira offline quando sem conexão.
 */
import { getAccessToken } from '@/services/authService';
import * as Crypto from 'expo-crypto';
import { getDb } from '@/services/database';
import { enfileirar } from '@/services/outboxService';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export interface MensagemDTO {
  mensagem_id: string;
  remetente_id: string;
  destinatario_id: string;
  canal: string;
  conteudo: string;
  enviada_em: string;
  lida: boolean;
  contexto: string;
}

async function _post<T>(path: string, body: unknown): Promise<T> {
  const token = await getAccessToken();
  const resp = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err?.detail ?? `Erro ${resp.status} ao enviar mensagem.`);
  }
  return resp.json();
}

async function _get<T>(path: string): Promise<T> {
  const token = await getAccessToken();
  const resp = await fetch(`${BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!resp.ok) throw new Error(`Erro ${resp.status} ao buscar mensagens.`);
  return resp.json();
}

/**
 * Persiste a mensagem localmente no SQLite antes de enviá-la (FA3 —
 * cancelar descarta; o outbox envia ao reconectar).
 * Se `isOnline=true`, tenta enviar agora e sinaliza sincronizado.
 */
export async function enviarMensagem(input: {
  usuarioId: string;
  destinatarioId: string;
  conteudo: string;
  canal?: string;
  contexto?: string;
  imagemRelacionadaId?: string;
  isOnline: boolean;
}): Promise<MensagemDTO> {
  const id = Crypto.randomUUID();
  const agora = new Date().toISOString();
  const canal = input.canal ?? 'chat';
  const contexto = input.contexto ?? 'geral';

  const db = getDb();
  await db.runAsync(
    `INSERT INTO mensagens
      (mensagem_id, remetente_id, destinatario_id, canal, conteudo, enviada_em, lida, imagem_relacionada_id, contexto, atualizado_em, sync_status)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'pendente')`,
    [
      id,
      input.usuarioId,
      input.destinatarioId,
      canal,
      input.conteudo,
      agora,
      input.imagemRelacionadaId ?? null,
      contexto,
      Date.now(),
    ],
  );

  await enfileirar('mensagem', id, 'criar', {
    mensagem_id: id,
    remetente_id: input.usuarioId,
    destinatario_id: input.destinatarioId,
    canal,
    conteudo: input.conteudo,
    enviada_em: agora,
    lida: false,
    imagem_relacionada_id: input.imagemRelacionadaId ?? null,
    contexto,
    atualizado_em: new Date().toISOString(),
  });

  if (input.isOnline) {
    try {
      const criada = await _post<MensagemDTO>('/mensagens', {
        destinatario_id: input.destinatarioId,
        canal,
        conteudo: input.conteudo,
        contexto,
        imagem_relacionada_id: input.imagemRelacionadaId,
      });
      await db.runAsync(
        `UPDATE mensagens SET sync_status = 'sincronizado' WHERE mensagem_id = ?`,
        [id],
      );
      return criada;
    } catch {
      // Falha online — mensagem ficou no outbox para reenvio. Retorna a local.
    }
  }

  return {
    mensagem_id: id,
    remetente_id: input.usuarioId,
    destinatario_id: input.destinatarioId,
    canal,
    conteudo: input.conteudo,
    enviada_em: agora,
    lida: false,
    contexto,
  };
}

export async function listarMensagens(): Promise<MensagemDTO[]> {
  return _get<MensagemDTO[]>('/mensagens');
}

/** T6.5 — Pedido de ajuda: notifica todos os guardiões. */
export async function pedirAjuda(
  usuarioId: string,
  conteudo: string = 'Preciso de ajuda!',
  isOnline: boolean = true,
): Promise<void> {
  if (isOnline) {
    await _post<MensagemDTO[]>('/mensagens/ajuda', { conteudo });
  } else {
    // Offline — não há destinatario_id fixo (vai para todos os guardiões).
    // Enfileiramos como outbox especial com destinatario_id='__guardioes__'
    // (o backend de sync resolverá quando reconectar).
    const id = Crypto.randomUUID();
    const agora = new Date().toISOString();
    await enfileirar('mensagem', id, 'criar', {
      mensagem_id: id,
      remetente_id: usuarioId,
      destinatario_id: '__guardioes__',
      canal: 'alerta',
      conteudo,
      enviada_em: agora,
      lida: false,
      contexto: 'geral',
      atualizado_em: agora,
    });
  }
}
