/**
 * Tela de Análise de Imagem (T3.3/T3.4/T3.5/T3.6).
 *
 * Recebe a foto capturada em CaptureScreen, executa OCR (RF03) e detecção de
 * objetos (RF01) on-device, e oferece ações pós-análise: salvar (persiste
 * Imagem + metadados local e enfileira no outbox — T3.5), criar lembrete a
 * partir do texto/objeto (placeholder para fase-5), pedir ajuda (placeholder
 * para fase-6) ou cancelar (descarta a captura — FA3).
 *
 * Se o ML Kit não estiver disponível (Expo Go, ver visionService.ts), a tela
 * informa a limitação em vez de travar (degradação graciosa).
 */
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  Switch,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';
import { RootStackParamList } from '@/navigation';
import { useAuthStore } from '@/store/authStore';
import { useConnectivity } from '@/hooks/useConnectivity';
import {
  reconhecerTexto,
  detectarObjetos,
  TextoReconhecido,
  DeteccaoObjetos,
} from '@/services/visionService';
import { persistirImagemCapturada, descartarCapturaTemporaria } from '@/services/imagemRepository';
import { descreverImagemOnline } from '@/services/assistantService';
import { gerarLembreteDeTexto } from '@/services/lembreteService';

type Nav = NativeStackNavigationProp<RootStackParamList, 'ImageAnalysis'>;
type Rota = RouteProp<RootStackParamList, 'ImageAnalysis'>;

export default function ImageAnalysisScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Rota>();
  const { imageUri } = route.params;
  const usuarioId = useAuthStore((s) => s.user?.usuario_id);
  const { isOnline } = useConnectivity();

  const [analisando, setAnalisando] = useState(true);
  const [texto, setTexto] = useState<TextoReconhecido | null>(null);
  const [objetos, setObjetos] = useState<DeteccaoObjetos | null>(null);
  const [descricaoOnline, setDescricaoOnline] = useState('');
  const [privada, setPrivada] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let ativo = true;
    async function analisar() {
      setAnalisando(true);
      try {
        const [resTexto, resObjetos] = await Promise.all([
          reconhecerTexto(imageUri),
          detectarObjetos(imageUri),
        ]);
        if (!ativo) return;
        setTexto(resTexto);
        setObjetos(resObjetos);
      } finally {
        if (ativo) setAnalisando(false);
      }

      // T4.5 — online, enriquece com um VLM aberto; offline mantém só o ML Kit.
      // Imagens privadas não são enviadas ao servidor (T9 — privacidade).
      if (isOnline && !privada) {
        try {
          const base64 = await FileSystem.readAsStringAsync(imageUri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          const descricao = await descreverImagemOnline(base64);
          if (ativo) setDescricaoOnline(descricao);
        } catch {
          // Enriquecimento é best-effort — falha aqui não afeta o fluxo principal.
        }
      }
    }
    analisar();
    return () => {
      ativo = false;
    };
  }, [imageUri]);

  const nadaIdentificado =
    !analisando &&
    texto?.disponivel &&
    objetos?.disponivel &&
    texto.blocos.length === 0 &&
    objetos.objetos.length === 0;

  const indisponivel = !analisando && texto?.disponivel === false && objetos?.disponivel === false;

  function rotulosDetectados(): string[] {
    const rotulos: string[] = [];
    if (texto?.disponivel && texto.texto) rotulos.push(texto.texto.slice(0, 200));
    if (objetos?.disponivel) rotulos.push(...objetos.objetos.map((o) => o.rotulo));
    if (descricaoOnline) rotulos.push(descricaoOnline);
    return rotulos;
  }

  function confiancaMedia(): number | undefined {
    if (!objetos?.disponivel || objetos.objetos.length === 0) return undefined;
    const soma = objetos.objetos.reduce((acc, o) => acc + o.confianca, 0);
    return soma / objetos.objetos.length;
  }

  async function handleCancelar() {
    await descartarCapturaTemporaria(imageUri);
    navigation.goBack();
  }

  async function handleSalvar() {
    if (!usuarioId) {
      Alert.alert('Sessão expirada', 'Faça login novamente para salvar a imagem.');
      return;
    }
    setSalvando(true);
    try {
      await persistirImagemCapturada({
        usuarioId,
        uriTemporaria: imageUri,
        finalidade: objetos?.objetos.length ? 'reconhecimento-objeto' : 'ajuda-memoria',
        rotulosIA: rotulosDetectados(),
        confiancaMedia: confiancaMedia(),
        privada,
      });
      Alert.alert('Imagem salva', 'A imagem e os resultados foram salvos com sucesso.', [
        { text: 'Ver nas fotos', onPress: () => navigation.replace('ImageGallery') },
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch {
      Alert.alert('Não foi possível salvar', 'Tente novamente em alguns instantes.');
    } finally {
      setSalvando(false);
    }
  }

  async function handleCriarLembrete() {
    if (!usuarioId) {
      Alert.alert('Sessão expirada', 'Faça login novamente para criar lembretes.');
      return;
    }
    // T5.3 — usa o texto OCR (ou a descrição do VLM, se disponível) para gerar
    // o lembrete via IA. Fallback se não houver texto identificado.
    const textoBase = texto?.texto || descricaoOnline || '';
    if (!textoBase.trim()) {
      Alert.alert(
        'Nenhum texto identificado',
        'Não foi possível identificar texto na imagem para criar um lembrete. '
        + 'Acesse a tela de Lembretes para criar um manualmente.',
      );
      return;
    }
    try {
      await gerarLembreteDeTexto(textoBase, usuarioId);
      Alert.alert('Lembrete criado!', 'O lembrete foi criado e agendado com sucesso.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch {
      Alert.alert(
        'Não foi possível criar o lembrete',
        'Verifique sua conexão e tente novamente, ou acesse a tela de Lembretes para criar manualmente.',
      );
    }
  }

  function handlePedirAjuda() {
    // Placeholder — integração completa com mensagens/cuidador é da fase-6.
    Alert.alert(
      'Pedir ajuda',
      'Em breve você poderá enviar esta imagem para um cuidador pedindo ajuda.',
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Image source={{ uri: imageUri }} style={styles.imagem} accessibilityLabel="Foto capturada" />

        {analisando && (
          <View style={styles.bloco}>
            <ActivityIndicator color={colors.primary} size="large" />
            <Text style={styles.textoSecundario}>Analisando imagem...</Text>
          </View>
        )}

        {!analisando && indisponivel && (
          <View style={styles.bloco}>
            <Text style={styles.aviso}>
              O reconhecimento automático não está disponível neste momento. Esse recurso exige uma
              versão de desenvolvimento do aplicativo (não funciona no Expo Go). Você ainda pode
              salvar a imagem manualmente.
            </Text>
          </View>
        )}

        {!analisando && texto?.disponivel && texto.blocos.length > 0 && (
          <View style={styles.bloco}>
            <Text style={styles.tituloSecao}>Texto identificado</Text>
            {texto.blocos.map((bloco, i) => (
              <Text key={i} style={styles.textoCorpo}>
                {bloco}
              </Text>
            ))}
          </View>
        )}

        {!analisando && objetos?.disponivel && objetos.objetos.length > 0 && (
          <View style={styles.bloco}>
            <Text style={styles.tituloSecao}>Objetos identificados</Text>
            {objetos.objetos.map((obj, i) => (
              <Text key={i} style={styles.textoCorpo}>
                {obj.rotulo} ({Math.round(obj.confianca * 100)}% de confiança)
              </Text>
            ))}
          </View>
        )}

        {!analisando && descricaoOnline && (
          <View style={styles.bloco}>
            <Text style={styles.tituloSecao}>Descrição detalhada</Text>
            <Text style={styles.textoCorpo}>{descricaoOnline}</Text>
          </View>
        )}

        {nadaIdentificado && (
          <View style={styles.bloco}>
            <Text style={styles.aviso}>
              Não foi possível identificar texto ou objetos nesta foto. Tente tirar uma nova foto,
              aproximando a câmera ou melhorando a iluminação.
            </Text>
            <TouchableOpacity
              style={styles.botaoSecundario}
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel="Tirar nova foto"
            >
              <Text style={styles.botaoSecundarioTexto}>Tirar nova foto</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.bloco}>
          <View style={styles.linhaPrivacidade}>
            <Text style={styles.linhaPrivacidadeTexto}>Manter esta imagem privada (não enviar ao servidor)</Text>
            <Switch
              value={privada}
              onValueChange={setPrivada}
              accessibilityLabel="Manter imagem privada"
            />
          </View>
        </View>
      </ScrollView>

      <View style={styles.acoes}>
        <TouchableOpacity
          style={[styles.botao, styles.botaoPrimario]}
          onPress={handleSalvar}
          disabled={salvando}
          accessibilityRole="button"
          accessibilityLabel="Salvar imagem"
        >
          {salvando ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.botaoPrimarioTexto}>Salvar</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.botao, styles.botaoSecundario]}
          onPress={handleCriarLembrete}
          accessibilityRole="button"
          accessibilityLabel="Criar lembrete a partir desta imagem"
        >
          <Text style={styles.botaoSecundarioTexto}>Criar lembrete</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.botao, styles.botaoSecundario]}
          onPress={handlePedirAjuda}
          accessibilityRole="button"
          accessibilityLabel="Pedir ajuda com esta imagem"
        >
          <Text style={styles.botaoSecundarioTexto}>Pedir ajuda</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.botaoCancelar}
          onPress={handleCancelar}
          accessibilityRole="button"
          accessibilityLabel="Cancelar e descartar imagem"
        >
          <Text style={styles.botaoCancelarTexto}>Cancelar</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  imagem: {
    width: '100%',
    height: 280,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.neutralLight,
  },
  bloco: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  tituloSecao: { ...typography.subtitle, color: colors.textPrimary },
  textoCorpo: { ...typography.body, color: colors.textPrimary },
  textoSecundario: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
  aviso: { ...typography.body, color: colors.textSecondary },
  linhaPrivacidade: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: touchTarget.minHeight,
  },
  linhaPrivacidadeTexto: {
    ...typography.body,
    color: colors.textPrimary,
    flex: 1,
  },
  acoes: {
    padding: spacing.lg,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  botao: {
    minHeight: touchTarget.minHeight,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoPrimario: { backgroundColor: colors.primary },
  botaoPrimarioTexto: { ...typography.subtitle, color: colors.white },
  botaoSecundario: { backgroundColor: colors.neutralLight, borderWidth: 1, borderColor: colors.border },
  botaoSecundarioTexto: { ...typography.subtitle, color: colors.textPrimary },
  botaoCancelar: {
    minHeight: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoCancelarTexto: { ...typography.body, color: colors.danger },
});
