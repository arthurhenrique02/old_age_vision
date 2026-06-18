import * as Crypto from 'expo-crypto';
import { getDb } from '@/services/database';

export interface MensagemConversa {
  mensagemId: string;
  usuarioId: string;
  role: 'user' | 'assistant';
  conteudo: string;
  criadoEm: string;
}

interface ConversaRow {
  mensagem_id: string;
  usuario_id: string;
  role: string;
  conteudo: string;
  criado_em: string;
}

function rowToMensagem(row: ConversaRow): MensagemConversa {
  return {
    mensagemId: row.mensagem_id,
    usuarioId: row.usuario_id,
    role: row.role as 'user' | 'assistant',
    conteudo: row.conteudo,
    criadoEm: row.criado_em,
  };
}

export async function salvarMensagemConversa(
  usuarioId: string,
  role: 'user' | 'assistant',
  conteudo: string,
): Promise<MensagemConversa> {
  const db = getDb();
  const id = Crypto.randomUUID();
  const criadoEm = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO conversas (mensagem_id, usuario_id, role, conteudo, criado_em)
     VALUES (?, ?, ?, ?, ?)`,
    [id, usuarioId, role, conteudo, criadoEm],
  );

  return { mensagemId: id, usuarioId, role, conteudo, criadoEm };
}

export async function listarConversa(
  usuarioId: string,
  limite: number = 100,
): Promise<MensagemConversa[]> {
  const db = getDb();
  const rows = await db.getAllAsync<ConversaRow>(
    `SELECT * FROM conversas WHERE usuario_id = ? ORDER BY criado_em ASC LIMIT ?`,
    [usuarioId, limite],
  );
  return rows.map(rowToMensagem);
}

export async function limparConversa(usuarioId: string): Promise<void> {
  const db = getDb();
  await db.runAsync(`DELETE FROM conversas WHERE usuario_id = ?`, [usuarioId]);
}
