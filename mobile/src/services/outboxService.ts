/**
 * Padrão Outbox (T2.2): toda escrita feita offline (criar/atualizar/excluir
 * lembrete, mensagem ou evento de risco) grava localmente E enfileira uma
 * entrada na tabela `outbox`. Quando a conectividade retorna (T2.3), a fila
 * é drenada em ordem de criação e cada item é enviado ao backend via /sync.
 */
import * as Crypto from 'expo-crypto';
import { getDb } from '@/services/database';
import { api } from '@/services/authService';

export type EntidadeSincronizavel = 'lembrete' | 'mensagem' | 'evento_risco' | 'imagem';
export type OperacaoOutbox = 'criar' | 'atualizar' | 'excluir';

export interface OutboxItem {
  outbox_id: string;
  entidade: EntidadeSincronizavel;
  entidade_id: string;
  operacao: OperacaoOutbox;
  payload: string;
  criado_em: number;
  tentativas: number;
  ultimo_erro: string | null;
}

const MAX_TENTATIVAS = 5;

export async function enfileirar(
  entidade: EntidadeSincronizavel,
  entidadeId: string,
  operacao: OperacaoOutbox,
  payload: Record<string, unknown>,
): Promise<void> {
  const db = getDb();
  const outboxId = Crypto.randomUUID();
  await db.runAsync(
    `INSERT INTO outbox (outbox_id, entidade, entidade_id, operacao, payload, criado_em, tentativas)
     VALUES (?, ?, ?, ?, ?, ?, 0)`,
    [outboxId, entidade, entidadeId, operacao, JSON.stringify(payload), Date.now()],
  );
}

export async function listarPendentes(): Promise<OutboxItem[]> {
  const db = getDb();
  return db.getAllAsync<OutboxItem>(
    `SELECT * FROM outbox WHERE tentativas < ? ORDER BY criado_em ASC`,
    [MAX_TENTATIVAS],
  );
}

async function removerDaFila(outboxId: string): Promise<void> {
  const db = getDb();
  await db.runAsync(`DELETE FROM outbox WHERE outbox_id = ?`, [outboxId]);
}

async function registrarFalha(outboxId: string, erro: string): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `UPDATE outbox SET tentativas = tentativas + 1, ultimo_erro = ? WHERE outbox_id = ?`,
    [erro, outboxId],
  );
}

async function marcarEntidadeSincronizada(
  entidade: EntidadeSincronizavel,
  entidadeId: string,
): Promise<void> {
  const db = getDb();
  const tabela = {
    lembrete: 'lembretes',
    mensagem: 'mensagens',
    evento_risco: 'eventos_risco',
    imagem: 'imagens',
  }[entidade];
  const coluna = {
    lembrete: 'lembrete_id',
    mensagem: 'mensagem_id',
    evento_risco: 'evento_id',
    imagem: 'imagem_id',
  }[entidade];
  await db.runAsync(
    `UPDATE ${tabela} SET sync_status = 'sincronizado' WHERE ${coluna} = ?`,
    [entidadeId],
  );
}

/**
 * Drena a fila de outbox enviando cada item ao endpoint /sync do backend.
 * Idempotente: o backend deve aceitar reenvio do mesmo entidade_id sem duplicar
 * (upsert por id + comparação de atualizado_em — ver T2.4).
 */
export async function drenarFila(): Promise<{ enviados: number; falhas: number }> {
  const itens = await listarPendentes();
  let enviados = 0;
  let falhas = 0;

  for (const item of itens) {
    try {
      await api.post('/sync/push', {
        entidade: item.entidade,
        entidade_id: item.entidade_id,
        operacao: item.operacao,
        payload: JSON.parse(item.payload),
      });
      await marcarEntidadeSincronizada(item.entidade, item.entidade_id);
      await removerDaFila(item.outbox_id);
      enviados += 1;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'erro desconhecido';
      await registrarFalha(item.outbox_id, msg);
      falhas += 1;
    }
  }

  return { enviados, falhas };
}

export async function contarPendentes(): Promise<number> {
  const db = getDb();
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COUNT(*) as total FROM outbox WHERE tentativas < ?`,
    [MAX_TENTATIVAS],
  );
  return row?.total ?? 0;
}
