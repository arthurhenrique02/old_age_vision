/**
 * Tela de Mensagens (T6.4) — conversas com guardiões/cuidadores.
 *
 * T6.5 — Botão grande "Preciso de ajuda" envia alerta para todos os guardiões
 * via POST /mensagens/ajuda (ou enfileira no outbox se offline).
 *
 * TTS — mensagens recebidas são lidas em voz quando `vozAtiva = true`,
 * consistente com o ChatScreen.
 *
 * T6.3 — envio offline: mensagem vai para o SQLite + outbox e chega ao servidor
 * ao reconectar (drenarFila no useConnectivity).
 */
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as Speech from 'expo-speech';
import { useFocusEffect } from '@react-navigation/native';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { useConnectivity } from '@/hooks/useConnectivity';
import {
  listarMensagens,
  enviarMensagem,
  pedirAjuda,
  MensagemDTO,
} from '@/services/mensagemService';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

function horario(iso: string): string {
  try {
    return format(new Date(iso), "dd/MM 'às' HH:mm", { locale: ptBR });
  } catch {
    return '';
  }
}

export default function MessagesScreen() {
  const usuarioId = useAuthStore((s) => s.user?.usuario_id);
  const { isOnline } = useConnectivity();
  const [mensagens, setMensagens] = useState<MensagemDTO[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [ajudaEnviando, setAjudaEnviando] = useState(false);
  const [vozAtiva, setVozAtiva] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [destinatarioId, setDestinatarioId] = useState('');
  const [conteudo, setConteudo] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!isOnline) return;
      let cancelled = false;
      setCarregando(true);
      (async () => {
        try {
          const lista = await listarMensagens();
          if (cancelled) return;
          setMensagens(lista);
          const novas = lista.filter((m) => !m.lida && m.destinatario_id === usuarioId).slice(0, 2);
          if (vozAtiva) {
            for (const msg of novas) {
              Speech.speak(msg.conteudo, { language: 'pt-BR' });
            }
          }
        } catch {
          // falha silenciosa — lista já carregada continua visível
        } finally {
          if (!cancelled) setCarregando(false);
        }
      })();
      return () => { cancelled = true; };
    }, [isOnline, usuarioId, vozAtiva]),
  );

  async function handleEnviar() {
    if (!usuarioId || !conteudo.trim() || !destinatarioId.trim()) return;
    setEnviando(true);
    try {
      const msg = await enviarMensagem({
        usuarioId,
        destinatarioId: destinatarioId.trim(),
        conteudo: conteudo.trim(),
        isOnline,
      });
      setMensagens((prev) => [msg, ...prev]);
      setConteudo('');
      setModalAberto(false);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Erro ao enviar mensagem.';
      Alert.alert('Erro', msg);
    } finally {
      setEnviando(false);
    }
  }

  async function handlePedirAjuda() {
    Alert.alert(
      '🚨 Pedir Ajuda',
      'Isso enviará um alerta para TODOS os seus guardiões cadastrados. Deseja continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Pedir ajuda agora',
          style: 'destructive',
          onPress: async () => {
            setAjudaEnviando(true);
            try {
              await pedirAjuda(usuarioId ?? '', 'Preciso de ajuda!', isOnline);
              Alert.alert(
                isOnline ? 'Alerta enviado!' : 'Alerta salvo',
                isOnline
                  ? 'Seus guardiões foram notificados.'
                  : 'Você está offline. O alerta será enviado quando reconectar.',
              );
            } catch (e: unknown) {
              const msg = e instanceof Error ? e.message : 'Não foi possível enviar o alerta.';
              Alert.alert('Erro', msg);
            } finally {
              setAjudaEnviando(false);
            }
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Botão de ajuda em destaque (T6.5) */}
      <TouchableOpacity
        style={styles.ajudaButton}
        onPress={handlePedirAjuda}
        disabled={ajudaEnviando}
        accessibilityRole="button"
        accessibilityLabel="Pedir ajuda urgente"
      >
        {ajudaEnviando ? (
          <ActivityIndicator color={colors.white} />
        ) : (
          <>
            <Text style={styles.ajudaIcon}>🚨</Text>
            <Text style={styles.ajudaTexto}>Preciso de ajuda!</Text>
          </>
        )}
      </TouchableOpacity>

      {/* Controle de voz + ação de nova mensagem */}
      <View style={styles.barra}>
        <Text style={styles.titulo}>Mensagens</Text>
        <TouchableOpacity
          onPress={() => { setVozAtiva((v) => !v); Speech.stop(); }}
          accessibilityRole="button"
          accessibilityLabel={vozAtiva ? 'Desativar leitura em voz' : 'Ativar leitura em voz'}
        >
          <Text style={{ fontSize: 22 }}>{vozAtiva ? '🔊' : '🔇'}</Text>
        </TouchableOpacity>
      </View>

      {!isOnline && (
        <View style={styles.offlineBanner} accessibilityLiveRegion="polite">
          <Text style={styles.offlineBannerText}>Offline — mensagens serão enviadas ao reconectar.</Text>
        </View>
      )}

      {carregando ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
      ) : mensagens.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>✉️</Text>
          <Text style={styles.emptyText}>Nenhuma mensagem ainda.</Text>
          <Text style={styles.emptySubtext}>
            Aqui você verá as conversas com seus cuidadores e responsáveis.
          </Text>
        </View>
      ) : (
        <FlatList
          data={mensagens}
          keyExtractor={(item) => item.mensagem_id}
          contentContainerStyle={styles.lista}
          renderItem={({ item }) => {
            const minha = item.remetente_id === usuarioId;
            return (
              <View style={[styles.card, minha ? styles.cardMinha : styles.cardDeles]}>
                <Text style={[styles.cardTexto, !minha && styles.cardTextoRecebido]}>
                  {item.conteudo}
                </Text>
                <Text style={styles.cardHorario}>
                  {horario(item.enviada_em)} {!item.lida && !minha ? '· Nova' : ''}
                </Text>
              </View>
            );
          }}
        />
      )}

      {/* FAB — nova mensagem */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => { setDestinatarioId(''); setConteudo(''); setModalAberto(true); }}
        accessibilityLabel="Enviar nova mensagem"
        accessibilityRole="button"
      >
        <Text style={styles.fabIcon}>✉️</Text>
      </TouchableOpacity>

      {/* Modal de envio */}
      <Modal
        visible={modalAberto}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => !enviando && setModalAberto(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <SafeAreaView style={styles.modal}>
            <Text style={styles.modalTitulo}>Nova mensagem</Text>

            <Text style={styles.label}>ID do destinatário</Text>
            <TextInput
              style={styles.campo}
              value={destinatarioId}
              onChangeText={setDestinatarioId}
              placeholder="UUID do guardião"
              placeholderTextColor={colors.textDisabled}
              autoCapitalize="none"
              accessibilityLabel="ID do destinatário"
            />
            <Text style={styles.hint}>
              Em breve você poderá escolher o guardião por nome. Por enquanto, informe o ID.
            </Text>

            <Text style={[styles.label, { marginTop: spacing.md }]}>Mensagem</Text>
            <TextInput
              style={[styles.campo, { height: 100, textAlignVertical: 'top' }]}
              value={conteudo}
              onChangeText={setConteudo}
              placeholder="Digite sua mensagem..."
              placeholderTextColor={colors.textDisabled}
              multiline
              maxLength={1000}
              accessibilityLabel="Conteúdo da mensagem"
            />

            <View style={styles.modalAcoes}>
              <TouchableOpacity
                style={[styles.botao, styles.botaoPrimario]}
                onPress={handleEnviar}
                disabled={enviando || !conteudo.trim() || !destinatarioId.trim()}
                accessibilityRole="button"
                accessibilityLabel="Enviar mensagem"
              >
                {enviando ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.botaoPrimarioTexto}>Enviar</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.botaoCancelar}
                onPress={() => !enviando && setModalAberto(false)}
                accessibilityRole="button"
                accessibilityLabel="Cancelar"
              >
                <Text style={styles.botaoCancelarTexto}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  ajudaButton: {
    backgroundColor: colors.danger,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    borderRadius: borderRadius.lg,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    elevation: 3,
  },
  ajudaIcon: { fontSize: 28 },
  ajudaTexto: { ...typography.subtitle, color: colors.white, fontWeight: '700', fontSize: 20 },
  barra: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
  },
  titulo: { ...typography.title, color: colors.textPrimary },
  offlineBanner: { backgroundColor: colors.warning, padding: spacing.xs, alignItems: 'center' },
  offlineBannerText: { ...typography.caption, color: colors.white, fontWeight: '600' },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  emptyIcon: { fontSize: 64 },
  emptyText: { ...typography.subtitle, color: colors.textPrimary, textAlign: 'center' },
  emptySubtext: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
  lista: { padding: spacing.lg, gap: spacing.md },
  card: {
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: spacing.xs,
    maxWidth: '85%',
  },
  cardMinha: {
    backgroundColor: colors.primary,
    alignSelf: 'flex-end',
  },
  cardDeles: {
    backgroundColor: colors.surface,
    alignSelf: 'flex-start',
    elevation: 1,
  },
  cardTexto: { ...typography.body, color: colors.white },
  cardTextoRecebido: { color: colors.textPrimary },
  cardHorario: { ...typography.caption, color: colors.white, opacity: 0.8 },
  fab: {
    position: 'absolute',
    bottom: spacing.xl,
    right: spacing.xl,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.full,
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  fabIcon: { fontSize: 28 },
  modal: { flex: 1, backgroundColor: colors.background, padding: spacing.lg, gap: spacing.sm },
  modalTitulo: { ...typography.title, color: colors.textPrimary, marginBottom: spacing.sm },
  label: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  campo: {
    ...typography.body,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    minHeight: touchTarget.minHeight,
  },
  hint: { ...typography.caption, color: colors.textDisabled },
  modalAcoes: { marginTop: spacing.lg, gap: spacing.sm },
  botao: { minHeight: touchTarget.minHeight, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
  botaoPrimario: { backgroundColor: colors.primary },
  botaoPrimarioTexto: { ...typography.subtitle, color: colors.white },
  botaoCancelar: { minHeight: touchTarget.minHeight, alignItems: 'center', justifyContent: 'center' },
  botaoCancelarTexto: { ...typography.body, color: colors.danger },
});
