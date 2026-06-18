import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Speech from 'expo-speech';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useAuthStore } from '@/store/authStore';
import {
  enviarMensagemStream,
  respostaLocalDeFallback,
  respostaLocalDeFallbackAsync,
  ChatMessageDTO,
} from '@/services/assistantService';
import { salvarMensagemConversa, listarConversa } from '@/services/conversaRepository';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

const SAUDACAO_INICIAL: ChatMessage = {
  id: '0',
  role: 'assistant',
  content: 'Olá! Sou seu assistente. Como posso ajudar você hoje?',
  timestamp: new Date().toISOString(),
};

export default function ChatScreen() {
  const { isOnline } = useConnectivity();
  const usuarioId = useAuthStore((s) => s.user?.usuario_id);
  const [messages, setMessages] = useState<ChatMessage[]>([SAUDACAO_INICIAL]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [vozAtiva, setVozAtiva] = useState(true);
  const listRef = useRef<FlatList>(null);
  const cancelarRef = useRef<{ cancelar: () => void } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!usuarioId) return;
      listarConversa(usuarioId).then((lista) => {
        if (lista.length === 0) {
          setMessages([SAUDACAO_INICIAL]);
          return;
        }
        setMessages(
          lista.map((m) => ({
            id: m.mensagemId,
            role: m.role,
            content: m.conteudo,
            timestamp: m.criadoEm,
          })),
        );
      });
    }, [usuarioId]),
  );

  function falar(texto: string): void {
    if (!vozAtiva || !texto.trim()) return;
    Speech.speak(texto, { language: 'pt-BR' });
  }

  async function handleSend() {
    const text = input.trim();
    if (!text || loading || !usuarioId) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    const historico: ChatMessageDTO[] = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    salvarMensagemConversa(usuarioId, 'user', text).catch(() => {});

    if (!isOnline) {
      const conteudo = await respostaLocalDeFallbackAsync(text);
      const assistantId = (Date.now() + 1).toString();
      setMessages((prev) => [
        ...prev,
        { id: assistantId, role: 'assistant', content: conteudo, timestamp: new Date().toISOString() },
      ]);
      falar(conteudo);
      salvarMensagemConversa(usuarioId, 'assistant', conteudo).catch(() => {});
      setLoading(false);
      return;
    }

    const assistantId = (Date.now() + 1).toString();
    let acumulado = '';
    setMessages((prev) => [
      ...prev,
      { id: assistantId, role: 'assistant', content: '', timestamp: new Date().toISOString() },
    ]);

    cancelarRef.current = enviarMensagemStream(historico, {
      onToken: (token) => {
        acumulado += token;
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: acumulado } : m)),
        );
      },
      onDone: () => {
        setLoading(false);
        falar(acumulado);
        if (acumulado && usuarioId) {
          salvarMensagemConversa(usuarioId, 'assistant', acumulado).catch(() => {});
        }
      },
      onError: () => {
        const conteudo = acumulado || respostaLocalDeFallback();
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: conteudo } : m)),
        );
        falar(conteudo);
        if (conteudo && usuarioId) {
          salvarMensagemConversa(usuarioId, 'assistant', conteudo).catch(() => {});
        }
        setLoading(false);
      },
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
        keyboardVerticalOffset={90}
      >
        {!isOnline && (
          <View style={styles.offlineBanner} accessibilityLiveRegion="polite">
            <Text style={styles.offlineBannerText}>
              Sem conexão — respostas simplificadas até reconectar.
            </Text>
          </View>
        )}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) => (
            <View
              style={[
                styles.bubble,
                item.role === 'user' ? styles.bubbleUser : styles.bubbleAssistant,
              ]}
            >
              <Text
                style={[
                  styles.bubbleText,
                  item.role === 'user' ? styles.bubbleTextUser : styles.bubbleTextAssistant,
                ]}
              >
                {item.content}
              </Text>
            </View>
          )}
        />

        {loading && (
          <View style={styles.typingRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.typingText}>Assistente está digitando...</Text>
          </View>
        )}

        <View style={styles.inputRow}>
          <TouchableOpacity
            style={styles.vozButton}
            onPress={() => {
              setVozAtiva((v) => !v);
              Speech.stop();
            }}
            accessibilityRole="button"
            accessibilityLabel={vozAtiva ? 'Desativar leitura em voz' : 'Ativar leitura em voz'}
          >
            <Text style={styles.vozIcon}>{vozAtiva ? '🔊' : '🔇'}</Text>
          </TouchableOpacity>

          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder="Digite sua mensagem..."
            placeholderTextColor={colors.textDisabled}
            multiline
            maxLength={1000}
            accessibilityLabel="Campo de mensagem"
          />
          <TouchableOpacity
            style={[styles.sendButton, (!input.trim() || loading) && styles.sendDisabled]}
            onPress={handleSend}
            disabled={!input.trim() || loading}
            accessibilityLabel="Enviar mensagem"
            accessibilityRole="button"
          >
            <Text style={styles.sendIcon}>➤</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  offlineBanner: { backgroundColor: colors.warning, paddingVertical: spacing.xs, alignItems: 'center' },
  offlineBannerText: { ...typography.caption, color: colors.white, fontWeight: '600' },
  list: { padding: spacing.md, gap: spacing.sm },
  bubble: {
    maxWidth: '82%',
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  bubbleUser: { backgroundColor: colors.primary, alignSelf: 'flex-end' },
  bubbleAssistant: { backgroundColor: colors.white, alignSelf: 'flex-start', elevation: 1 },
  bubbleText: { ...typography.body, lineHeight: 22 },
  bubbleTextUser: { color: colors.white },
  bubbleTextAssistant: { color: colors.textPrimary },
  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  typingText: { ...typography.caption, color: colors.textSecondary },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  vozButton: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vozIcon: { fontSize: 22 },
  input: {
    flex: 1,
    ...typography.body,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    minHeight: touchTarget.minHeight,
    maxHeight: 120,
  },
  sendButton: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.full,
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { backgroundColor: colors.neutralMid },
  sendIcon: { color: colors.white, fontSize: 20 },
});
