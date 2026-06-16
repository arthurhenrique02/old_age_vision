/**
 * Repositório local de Lembrete: grava no SQLite e enfileira no outbox.
 * Padrão a ser reaproveitado por mensagens/eventos de risco nas próximas fases.
 * Resolve conflitos com o servidor por last-write-wins (T2.4), usando
 * `atualizado_em` (epoch ms) como critério de "mais recente".
 */
import * as Crypto from 'expo-crypto';
import { getDb } from '@/services/database';
import { enfileirar } from '@/services/outboxService';
import type { Lembrete } from '@/types';

interface LembreteLocalRow {
  lembrete_id: string;
  usuario_id: string;
  titulo: string;
  descricao: string | null;
  categoria: string;
  data_hora: string;
  recorrencia: string | null;
  origem: string;
  notificado: number;
  criado_em: string;
  atualizado_em: number;
  sync_status: string;
  excluido: number;
}

function rowToLembrete(row: LembreteLocalRow): Lembrete {
  return {
    lembreteId: row.lembrete_id,
    usuarioId: row.usuario_id,
    titulo: row.titulo,
    descricao: row.descricao ?? undefined,
    categoria: row.categoria as Lembrete['categoria'],
    dataHora: row.data_hora,
    recorrencia: row.recorrencia ?? undefined,
    origem: row.origem as Lembrete['origem'],
    notificado: Boolean(row.notificado),
    criadoEm: row.criado_em,
  };
}

export async function criarLembreteLocal(input: {
  usuarioId: string;
  titulo: string;
  descricao?: string;
  categoria: Lembrete['categoria'];
  dataHora: string;
  recorrencia?: string;
  origem: Lembrete['origem'];
}): Promise<Lembrete> {
  const db = getDb();
  const id = Crypto.randomUUID();
  const agora = new Date().toISOString();
  const atualizadoEm = Date.now();

  await db.runAsync(
    `INSERT INTO lembretes
      (lembrete_id, usuario_id, titulo, descricao, categoria, data_hora, recorrencia, origem, notificado, criado_em, atualizado_em, sync_status, excluido)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'pendente', 0)`,
    [
      id,
      input.usuarioId,
      input.titulo,
      input.descricao ?? null,
      input.categoria,
      input.dataHora,
      input.recorrencia ?? null,
      input.origem,
      agora,
      atualizadoEm,
    ],
  );

  await enfileirar('lembrete', id, 'criar', {
    lembrete_id: id,
    usuario_id: input.usuarioId,
    titulo: input.titulo,
    descricao: input.descricao ?? null,
    categoria: input.categoria,
    data_hora: input.dataHora,
    recorrencia: input.recorrencia ?? null,
    origem: input.origem,
    notificado: false,
    criado_em: agora,
    atualizado_em: new Date(atualizadoEm).toISOString(),
  });

  return {
    lembreteId: id,
    usuarioId: input.usuarioId,
    titulo: input.titulo,
    descricao: input.descricao,
    categoria: input.categoria,
    dataHora: input.dataHora,
    recorrencia: input.recorrencia,
    origem: input.origem,
    notificado: false,
    criadoEm: agora,
  };
}

export async function listarLembretesLocais(usuarioId: string): Promise<Lembrete[]> {
  const db = getDb();
  const rows = await db.getAllAsync<LembreteLocalRow>(
    `SELECT * FROM lembretes WHERE usuario_id = ? AND excluido = 0 ORDER BY data_hora ASC`,
    [usuarioId],
  );
  return rows.map(rowToLembrete);
}

export async function excluirLembreteLocal(lembreteId: string): Promise<void> {
  const db = getDb();
  const atualizadoEm = Date.now();
  await db.runAsync(
    `UPDATE lembretes SET excluido = 1, atualizado_em = ?, sync_status = 'pendente' WHERE lembrete_id = ?`,
    [atualizadoEm, lembreteId],
  );
  await enfileirar('lembrete', lembreteId, 'excluir', {
    lembrete_id: lembreteId,
    atualizado_em: new Date(atualizadoEm).toISOString(),
  });
}
