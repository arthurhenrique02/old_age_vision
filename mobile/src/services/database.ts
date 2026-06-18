/**
 * Store local offline-first (expo-sqlite).
 * Espelha as entidades sincronizáveis (lembretes, mensagens, eventos de risco)
 * e mantém uma tabela de outbox para a fila de sincronização (T2.2).
 */
import * as SQLite from 'expo-sqlite';

const DB_NAME = 'cognitive_companion.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export function getDb(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync(DB_NAME);
  }
  return dbInstance;
}

/**
 * Cria as tabelas locais se não existirem. Chamar uma vez no boot do app.
 *
 * Convenções:
 * - Toda linha sincronizável tem `atualizado_em` (epoch ms) para resolução
 *   last-write-wins (T2.4) e `sync_status` ('pendente' | 'sincronizado').
 * - `outbox` guarda operações pendentes de envio ao backend.
 */
export async function initDatabase(): Promise<void> {
  const db = getDb();

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS lembretes (
      lembrete_id TEXT PRIMARY KEY NOT NULL,
      usuario_id TEXT NOT NULL,
      titulo TEXT NOT NULL,
      descricao TEXT,
      categoria TEXT NOT NULL DEFAULT 'geral',
      data_hora TEXT NOT NULL,
      recorrencia TEXT,
      origem TEXT NOT NULL DEFAULT 'manual',
      notificado INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL,
      atualizado_em INTEGER NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'pendente',
      excluido INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS mensagens (
      mensagem_id TEXT PRIMARY KEY NOT NULL,
      remetente_id TEXT NOT NULL,
      destinatario_id TEXT NOT NULL,
      canal TEXT NOT NULL,
      conteudo TEXT NOT NULL,
      enviada_em TEXT NOT NULL,
      lida INTEGER NOT NULL DEFAULT 0,
      imagem_relacionada_id TEXT,
      contexto TEXT NOT NULL DEFAULT 'geral',
      atualizado_em INTEGER NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'pendente'
    );

    CREATE TABLE IF NOT EXISTS eventos_risco (
      evento_id TEXT PRIMARY KEY NOT NULL,
      usuario_id TEXT NOT NULL,
      tipo TEXT NOT NULL,
      confianca REAL NOT NULL,
      frames_confirmacao INTEGER NOT NULL DEFAULT 0,
      imagem_relacionada_id TEXT,
      detectado_em TEXT NOT NULL,
      notificado_em TEXT,
      falso_positivo INTEGER NOT NULL DEFAULT 0,
      atualizado_em INTEGER NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'pendente'
    );

    CREATE TABLE IF NOT EXISTS imagens (
      imagem_id TEXT PRIMARY KEY NOT NULL,
      usuario_id TEXT NOT NULL,
      caminho_arquivo TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
      tamanho_bytes INTEGER,
      capturada_em TEXT NOT NULL,
      finalidade TEXT NOT NULL,
      rotulos_ia TEXT,
      confianca_media REAL,
      privada INTEGER NOT NULL DEFAULT 0,
      sync_status TEXT NOT NULL DEFAULT 'pendente'
    );

    CREATE TABLE IF NOT EXISTS conversas (
      mensagem_id TEXT PRIMARY KEY NOT NULL,
      usuario_id TEXT NOT NULL,
      role TEXT NOT NULL,
      conteudo TEXT NOT NULL,
      criado_em TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outbox (
      outbox_id TEXT PRIMARY KEY NOT NULL,
      entidade TEXT NOT NULL,         -- 'lembrete' | 'mensagem' | 'evento_risco'
      entidade_id TEXT NOT NULL,
      operacao TEXT NOT NULL,         -- 'criar' | 'atualizar' | 'excluir'
      payload TEXT NOT NULL,          -- JSON serializado
      criado_em INTEGER NOT NULL,
      tentativas INTEGER NOT NULL DEFAULT 0,
      ultimo_erro TEXT
    );

    CREATE INDEX IF NOT EXISTS ix_lembretes_sync_status ON lembretes (sync_status);
    CREATE INDEX IF NOT EXISTS ix_mensagens_sync_status ON mensagens (sync_status);
    CREATE INDEX IF NOT EXISTS ix_eventos_risco_sync_status ON eventos_risco (sync_status);
    CREATE INDEX IF NOT EXISTS ix_imagens_usuario_id ON imagens (usuario_id);
    CREATE INDEX IF NOT EXISTS ix_outbox_criado_em ON outbox (criado_em);
    CREATE INDEX IF NOT EXISTS ix_conversas_usuario ON conversas (usuario_id, criado_em);
  `);
}

export async function resetDatabase(): Promise<void> {
  const db = getDb();
  await db.execAsync(`
    DROP TABLE IF EXISTS lembretes;
    DROP TABLE IF EXISTS mensagens;
    DROP TABLE IF EXISTS conversas;
    DROP TABLE IF EXISTS eventos_risco;
    DROP TABLE IF EXISTS imagens;
    DROP TABLE IF EXISTS outbox;
  `);
  await initDatabase();
}
