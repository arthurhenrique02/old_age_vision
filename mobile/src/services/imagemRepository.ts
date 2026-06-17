/**
 * Persistência de Imagem + metadados (T3.5). A foto capturada fica em um
 * cache temporário do sistema; aqui ela é movida para o diretório persistente
 * do app (`documentDirectory`) antes de gravar os metadados localmente e
 * enfileirar no outbox. Imagens marcadas como `privada` nunca saem do
 * dispositivo (T9 — privacidade): o outbox apenas envia os metadados,
 * nunca o arquivo, quando `privada = true`.
 */
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system';
import { getDb } from '@/services/database';
import { enfileirar } from '@/services/outboxService';
import { tamanhoArquivo } from '@/services/visionService';
import type { Imagem } from '@/types';

const PASTA_IMAGENS = `${FileSystem.documentDirectory}imagens/`;

async function garantirPasta(): Promise<void> {
  const info = await FileSystem.getInfoAsync(PASTA_IMAGENS);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(PASTA_IMAGENS, { intermediates: true });
  }
}

interface ImagemLocalRow {
  imagem_id: string;
  usuario_id: string;
  caminho_arquivo: string;
  mime_type: string;
  tamanho_bytes: number | null;
  capturada_em: string;
  finalidade: string;
  rotulos_ia: string | null;
  confianca_media: number | null;
  privada: number;
  sync_status: string;
}

function rowToImagem(row: ImagemLocalRow): Imagem {
  return {
    imagemId: row.imagem_id,
    usuarioId: row.usuario_id,
    caminhoArquivo: row.caminho_arquivo,
    capturadaEm: row.capturada_em,
    finalidade: row.finalidade as Imagem['finalidade'],
    rotulosIA: row.rotulos_ia ? JSON.parse(row.rotulos_ia) : undefined,
    confiancaMedia: row.confianca_media ?? undefined,
    privada: Boolean(row.privada),
  };
}

export async function persistirImagemCapturada(input: {
  usuarioId: string;
  uriTemporaria: string;
  finalidade: Imagem['finalidade'];
  rotulosIA?: string[];
  confiancaMedia?: number;
  privada?: boolean;
}): Promise<Imagem> {
  await garantirPasta();

  const id = Crypto.randomUUID();
  const destino = `${PASTA_IMAGENS}${id}.jpg`;
  await FileSystem.copyAsync({ from: input.uriTemporaria, to: destino });

  const tamanho = await tamanhoArquivo(destino);
  const capturadaEm = new Date().toISOString();
  const rotulosJson = input.rotulosIA ? JSON.stringify(input.rotulosIA) : null;

  const db = getDb();
  await db.runAsync(
    `INSERT INTO imagens
      (imagem_id, usuario_id, caminho_arquivo, mime_type, tamanho_bytes, capturada_em, finalidade, rotulos_ia, confianca_media, privada, sync_status)
     VALUES (?, ?, ?, 'image/jpeg', ?, ?, ?, ?, ?, ?, 'pendente')`,
    [
      id,
      input.usuarioId,
      destino,
      tamanho,
      capturadaEm,
      input.finalidade,
      rotulosJson,
      input.confiancaMedia ?? null,
      input.privada ? 1 : 0,
    ],
  );

  // Imagens privadas: apenas metadados (sem caminho de arquivo) vão ao backend.
  await enfileirar('imagem', id, 'criar', {
    imagem_id: id,
    usuario_id: input.usuarioId,
    mime_type: 'image/jpeg',
    tamanho_bytes: tamanho,
    capturada_em: capturadaEm,
    finalidade: input.finalidade,
    rotulos_ia: rotulosJson,
    confianca_media: input.confiancaMedia ?? null,
    privada: Boolean(input.privada),
    caminho_arquivo: input.privada ? null : destino,
  });

  return {
    imagemId: id,
    usuarioId: input.usuarioId,
    caminhoArquivo: destino,
    capturadaEm,
    finalidade: input.finalidade,
    rotulosIA: input.rotulosIA,
    confiancaMedia: input.confiancaMedia,
    privada: Boolean(input.privada),
  };
}

export async function listarImagensLocais(usuarioId: string): Promise<Imagem[]> {
  const db = getDb();
  const rows = await db.getAllAsync<ImagemLocalRow>(
    `SELECT * FROM imagens WHERE usuario_id = ? ORDER BY capturada_em DESC`,
    [usuarioId],
  );
  return rows.map(rowToImagem);
}

/** Descarta a captura sem persistir (cancelar na tela de Análise de Imagem). */
export async function descartarCapturaTemporaria(uriTemporaria: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(uriTemporaria, { idempotent: true });
  } catch {
    // arquivo de cache do sistema — falha ao remover não é crítica
  }
}
