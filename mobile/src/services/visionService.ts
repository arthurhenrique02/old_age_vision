/**
 * Visão computacional on-device (T3.1/T3.3/T3.4): OCR e reconhecimento de
 * objetos via Google ML Kit, executados localmente para atender RNF03
 * (offline) e RNF02 (< 3s, sem round-trip de rede).
 *
 * IMPORTANTE — limitação conhecida (ver riscosEConsideracoes do prompt.json):
 * `@react-native-ml-kit/*` são módulos nativos. Eles NÃO funcionam no Expo Go
 * — exigem `expo prebuild` ou EAS Build (development build / build nativo).
 * Em Expo Go, as funções abaixo detectam a ausência do módulo nativo e
 * retornam um resultado vazio sinalizando `disponivel: false`, para que a UI
 * oriente o uso de um development build em vez de quebrar o app.
 */
import * as FileSystem from 'expo-file-system';

export interface TextoReconhecido {
  disponivel: boolean;
  texto: string;
  blocos: string[];
}

export interface ObjetoDetectado {
  rotulo: string;
  confianca: number;
}

export interface DeteccaoObjetos {
  disponivel: boolean;
  objetos: ObjetoDetectado[];
}

// eslint-disable-next-line @typescript-eslint/no-var-requires
let _TextRecognition: typeof import('@react-native-ml-kit/text-recognition').default | null = null;
try {
  _TextRecognition = require('@react-native-ml-kit/text-recognition').default;
} catch {
  _TextRecognition = null;
}

let _ObjectDetection: typeof import('@react-native-ml-kit/object-detection').default | null = null;
// object-detection is not in package.json — skip require to avoid Metro crash
// To enable: npm install @react-native-ml-kit/object-detection, then uncomment below
// try {
//   _ObjectDetection = require('@react-native-ml-kit/object-detection').default;
// } catch {
//   _ObjectDetection = null;
// }

/** RF03 — Extrai texto de uma imagem via OCR on-device (ML Kit Text Recognition). */
export async function reconhecerTexto(imageUri: string): Promise<TextoReconhecido> {
  if (!_TextRecognition) {
    return { disponivel: false, texto: '', blocos: [] };
  }

  try {
    const resultado = await _TextRecognition.recognize(imageUri);
    const blocos = resultado.blocks.map((b: { text: string }) => b.text);

    return {
      disponivel: true,
      texto: resultado.text,
      blocos,
    };
  } catch {
    // Native module installed but not linked (e.g. running in Expo Go)
    return { disponivel: false, texto: '', blocos: [] };
  }
}

/** RF01 — Detecta objetos em uma imagem on-device (ML Kit Object Detection). */
export async function detectarObjetos(imageUri: string): Promise<DeteccaoObjetos> {
  if (!_ObjectDetection) {
    return { disponivel: false, objetos: [] };
  }

  try {
    const resultado = await _ObjectDetection.detect(imageUri, {
      mode: 'single',
      classificationEnabled: true,
      multipleObjectsEnabled: true,
    });

    const objetos: ObjetoDetectado[] = resultado.flatMap((deteccao: {
      labels: { text: string; confidence: number }[];
    }) =>
      deteccao.labels.map((l) => ({ rotulo: l.text, confianca: l.confidence })),
    );

    return { disponivel: true, objetos };
  } catch {
    return { disponivel: false, objetos: [] };
  }
}

/** Tamanho do arquivo em bytes — usado ao persistir metadados da Imagem (T3.5). */
export async function tamanhoArquivo(uri: string): Promise<number | null> {
  const info = await FileSystem.getInfoAsync(uri, { size: true });
  return info.exists ? (info.size ?? null) : null;
}
