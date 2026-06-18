/**
 * Cliente do Assistente Contextual (T4.3/T4.6/T4.7). Consome o streaming SSE
 * de POST /assistant/chat via XMLHttpRequest — `fetch` no React Native/Hermes
 * não expõe leitura incremental do corpo de forma confiável em todas as
 * engines, mas `XMLHttpRequest.onprogress` recebe `responseText` parcial à
 * medida que os bytes chegam, o que é suficiente para SSE.
 *
 * Resiliência (T4.7): se a chamada falhar (timeout, rate limit, offline), o
 * chamador deve cair para `respostaLocalDeFallback`, que usa apenas regras
 * locais — não há LLM on-device nesta versão (ver riscosEConsideracoes).
 */
import { getAccessToken, refreshTokens } from '@/services/authService';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export interface ChatMessageDTO {
  role: 'user' | 'assistant';
  content: string;
}

interface StreamCallbacks {
  onToken: (token: string) => void;
  onDone: () => void;
  onError: (erro: Error) => void;
}

/** Envia o histórico de mensagens e recebe tokens incrementalmente (RNF02 < 3s). */
export function enviarMensagemStream(
  messages: ChatMessageDTO[],
  callbacks: StreamCallbacks,
): { cancelar: () => void } {
  const xhr = new XMLHttpRequest();
  let posicaoLida = 0;
  let concluido = false;

  function iniciarStream(token: string | null) {
    xhr.open('POST', `${BASE_URL}/assistant/chat`);
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.onprogress = () => {
      const novoTrecho = xhr.responseText.slice(posicaoLida);
      posicaoLida = xhr.responseText.length;
      processarEventosSSE(novoTrecho);
    };

    xhr.onload = () => {
      if (xhr.status === 401 && !tentouRefresh) {
        tentouRefresh = true;
        refreshTokens().then((tokens) => {
          if (tokens) {
            posicaoLida = 0;
            iniciarStream(tokens.access_token);
          } else {
            callbacks.onError(new Error('Sessão expirada. Faça login novamente.'));
          }
        });
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        callbacks.onError(new Error(`Assistente respondeu com status ${xhr.status}`));
        return;
      }
      if (!concluido) {
        concluido = true;
        callbacks.onDone();
      }
    };

    xhr.onerror = () => callbacks.onError(new Error('Falha de conexão com o assistente.'));
    xhr.ontimeout = () => callbacks.onError(new Error('Tempo esgotado ao falar com o assistente.'));
    xhr.timeout = 30000;

    xhr.send(JSON.stringify({ messages, max_new_tokens: 512 }));
  }

  let tentouRefresh = false;
  getAccessToken().then((token) => iniciarStream(token));

  function processarEventosSSE(trecho: string): void {
    const linhas = trecho.split('\n');
    for (const linha of linhas) {
      if (!linha.startsWith('data: ')) continue;
      const dado = linha.slice(6);
      if (dado === '[DONE]') {
        if (!concluido) {
          concluido = true;
          callbacks.onDone();
        }
        continue;
      }
      callbacks.onToken(dado);
    }
  }

  return { cancelar: () => xhr.abort() };
}

/**
 * T4.7 — Resiliência offline: tenta usar um LLM on-device (llama.rn) se
 * instalado, caso contrário cai para respostas estáticas pré-definidas.
 *
 * Para ativar o LLM on-device:
 *  1. Instalar: `npm install llama.rn`
 *  2. Baixar um modelo GGUF pequeno (ex.: Qwen2.5-1.5B-Instruct-Q4_K_M.gguf)
 *     para `assets/models/`
 *  3. O require() dinâmico abaixo detecta automaticamente a disponibilidade.
 *
 * Sem a dependência instalada, o app funciona normalmente com respostas
 * estáticas — não há crash nem erro visível ao usuário.
 */
// llama.rn is not in package.json — skip require to avoid Metro crash
// To enable: npm install llama.rn, then uncomment the try/catch below
let _llamaRN: { initLlama: (config: unknown) => Promise<unknown> } | null = null;
// try {
//   // eslint-disable-next-line @typescript-eslint/no-var-requires
//   _llamaRN = require('llama.rn');
// } catch {
//   _llamaRN = null;
// }

let _llamaContext: unknown = null;

async function gerarRespostaOnDevice(mensagem: string): Promise<string | null> {
  if (!_llamaRN) return null;

  try {
    if (!_llamaContext) {
      _llamaContext = await _llamaRN.initLlama({
        model: 'file://assets/models/assistant.gguf',
        n_ctx: 512,
        n_threads: 2,
      });
    }
    const ctx = _llamaContext as { completion: (params: unknown) => Promise<{ text: string }> };
    const result = await ctx.completion({
      prompt: `<|system|>Você é um assistente acolhedor para idosos. Fale em PT-BR, frases curtas e simples.<|end|><|user|>${mensagem}<|end|><|assistant|>`,
      n_predict: 128,
      temperature: 0.7,
    });
    return result.text;
  } catch {
    return null;
  }
}

const _RESPOSTAS_OFFLINE = [
  'Estou sem conexão agora, mas fico feliz em conversar com você.',
  'Sem internet no momento. Anotei sua mensagem para revisar mais tarde.',
  'Não consigo pensar com calma sem conexão, mas estou aqui com você.',
];
let _contadorOffline = 0;

/**
 * Fallback local (T4.7): primeiro tenta LLM on-device (llama.rn), depois
 * cai para respostas estáticas se o modelo não estiver disponível.
 */
export async function respostaLocalDeFallbackAsync(mensagem: string): Promise<string> {
  const onDevice = await gerarRespostaOnDevice(mensagem);
  if (onDevice) return onDevice;
  return respostaLocalDeFallback();
}

export function respostaLocalDeFallback(): string {
  const resposta = _RESPOSTAS_OFFLINE[_contadorOffline % _RESPOSTAS_OFFLINE.length];
  _contadorOffline += 1;
  return resposta;
}

export interface LembreteExtraidoDTO {
  titulo: string;
  dataHora?: string;
  categoria: string;
  recorrencia?: string;
}

/** T4.4 — extrai um lembrete estruturado a partir de texto livre/OCR. */
export async function extrairLembrete(texto: string): Promise<LembreteExtraidoDTO> {
  const token = await getAccessToken();
  const resp = await fetch(`${BASE_URL}/assistant/extract`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ texto, tipo: 'lembrete' }),
  });
  if (!resp.ok) throw new Error('Não foi possível extrair o lembrete.');
  const json = await resp.json();
  return json.dados as LembreteExtraidoDTO;
}

/**
 * T4.5 — enriquece a análise on-device com descrição de um VLM aberto quando
 * online. Recebe a imagem já em base64 (sem o prefixo data:...). Em caso de
 * falha (offline, rate limit), devolve string vazia — quem chama deve manter
 * apenas o resultado do ML Kit nesse caso (degradação graciosa).
 */
export async function descreverImagemOnline(imageBase64: string): Promise<string> {
  try {
    const token = await getAccessToken();
    const resp = await fetch(`${BASE_URL}/assistant/describe-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ image_b64: imageBase64 }),
    });
    if (!resp.ok) return '';
    const json = await resp.json();
    return (json.descricao as string) ?? '';
  } catch {
    return '';
  }
}
