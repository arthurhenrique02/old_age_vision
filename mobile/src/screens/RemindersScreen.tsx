/**
 * Tela de Lembretes (T5.5) — lista, cria e exclui lembretes.
 *
 * Fluxo de criação:
 *  1. Usuário toca no FAB (+) → modal de criação aparece.
 *  2. Modal oferece dois modos:
 *     a) Manual — usuário digita título, categoria e data/hora.
 *     b) Por texto/IA (T5.3) — usuário digita texto livre (pode vir de OCR)
 *        e o assistente extrai os campos automaticamente.
 *  3. Ao confirmar, lembrete é persistido offline-first e notificação é
 *     agendada localmente (T5.2).
 *  4. T5.4 — duplicado no mesmo dia exibe aviso; horário padrão é 09:00 do
 *     dia seguinte se não informado.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { listarLembretesLocais, excluirLembreteLocal } from '@/services/lembreteRepository';
import { criarLembrete, gerarLembreteDeTexto, cancelarNotificacaoLembrete } from '@/services/lembreteService';
import type { Lembrete } from '@/types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

type Modo = 'manual' | 'ia';

interface NovoLembrete {
  titulo: string;
  descricao: string;
  categoria: Lembrete['categoria'];
  dataHora: string;   // ISO string
  recorrencia: string;
  textoIA: string;    // campo de texto para extração por IA
}

const CATEGORIAS: Lembrete['categoria'][] = ['medicacao', 'consulta', 'alimentacao', 'geral'];
const LABEL_CATEGORIA: Record<Lembrete['categoria'], string> = {
  medicacao: '💊 Medicação',
  consulta: '🏥 Consulta',
  alimentacao: '🍽️ Alimentação',
  geral: '📌 Geral',
};

function formatarDataHora(iso: string): string {
  try {
    return format(new Date(iso), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  } catch {
    return iso;
  }
}

function amanhaNoveHoras(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}

export default function RemindersScreen() {
  const usuarioId = useAuthStore((s) => s.user?.usuario_id);
  const [lembretes, setLembretes] = useState<Lembrete[]>([]);
  const [modalAberto, setModalAberto] = useState(false);
  const [modo, setModo] = useState<Modo>('manual');
  const [salvando, setSalvando] = useState(false);
  const [novo, setNovo] = useState<NovoLembrete>({
    titulo: '',
    descricao: '',
    categoria: 'geral',
    dataHora: amanhaNoveHoras(),
    recorrencia: '',
    textoIA: '',
  });

  async function carregarLembretes() {
    if (!usuarioId) return;
    const lista = await listarLembretesLocais(usuarioId);
    setLembretes(lista);
  }

  useFocusEffect(
    useCallback(() => {
      if (!usuarioId) return;
      let cancelled = false;
      (async () => {
        const lista = await listarLembretesLocais(usuarioId);
        if (!cancelled) setLembretes(lista);
      })();
      return () => { cancelled = true; };
    }, [usuarioId]),
  );

  function abrirModal() {
    setNovo({
      titulo: '',
      descricao: '',
      categoria: 'geral',
      dataHora: amanhaNoveHoras(),
      recorrencia: '',
      textoIA: '',
    });
    setModo('manual');
    setModalAberto(true);
  }

  async function handleExcluir(lembrete: Lembrete) {
    Alert.alert(
      'Excluir lembrete',
      `Deseja excluir "${lembrete.titulo}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            await excluirLembreteLocal(lembrete.lembreteId);
            await cancelarNotificacaoLembrete(lembrete.lembreteId);
            await carregarLembretes();
          },
        },
      ],
    );
  }

  async function handleSalvarManual() {
    if (!usuarioId) return;
    if (!novo.titulo.trim()) {
      Alert.alert('Título obrigatório', 'Por favor, informe o título do lembrete.');
      return;
    }
    setSalvando(true);
    try {
      await criarLembrete(
        {
          titulo: novo.titulo.trim(),
          descricao: novo.descricao.trim() || undefined,
          categoria: novo.categoria,
          dataHora: novo.dataHora,
          recorrencia: novo.recorrencia.trim() || undefined,
          origem: 'manual',
        },
        usuarioId,
      );
      setModalAberto(false);
      await carregarLembretes();
    } catch {
      Alert.alert('Erro ao salvar', 'Não foi possível salvar o lembrete. Tente novamente.');
    } finally {
      setSalvando(false);
    }
  }

  async function handleSalvarComIA() {
    if (!usuarioId) return;
    if (!novo.textoIA.trim()) {
      Alert.alert('Texto obrigatório', 'Digite o que deseja lembrar para que o assistente possa ajudar.');
      return;
    }
    setSalvando(true);
    try {
      await gerarLembreteDeTexto(novo.textoIA.trim(), usuarioId);
      setModalAberto(false);
      await carregarLembretes();
    } catch {
      Alert.alert(
        'Assistente indisponível',
        'Não foi possível usar o assistente agora. Tente criar o lembrete manualmente.',
        [{ text: 'Criar manualmente', onPress: () => setModo('manual') }, { text: 'Cancelar' }],
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      {lembretes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>🔔</Text>
          <Text style={styles.emptyText}>Nenhum lembrete cadastrado.</Text>
          <Text style={styles.emptySubtext}>
            Toque em + para criar um lembrete e não esquecer suas atividades.
          </Text>
        </View>
      ) : (
        <FlatList
          data={lembretes}
          keyExtractor={(item) => item.lembreteId}
          contentContainerStyle={styles.lista}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardCategoria}>{LABEL_CATEGORIA[item.categoria]}</Text>
                {item.origem === 'ia' && <Text style={styles.badgeIA}>✨ IA</Text>}
              </View>
              <Text style={styles.cardTitulo}>{item.titulo}</Text>
              {item.descricao && <Text style={styles.cardDescricao}>{item.descricao}</Text>}
              <Text style={styles.cardDataHora}>{formatarDataHora(item.dataHora)}</Text>
              <TouchableOpacity
                style={styles.btnExcluir}
                onPress={() => handleExcluir(item)}
                accessibilityRole="button"
                accessibilityLabel={`Excluir lembrete ${item.titulo}`}
              >
                <Text style={styles.btnExcluirTexto}>Excluir</Text>
              </TouchableOpacity>
            </View>
          )}
        />
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={abrirModal}
        accessibilityLabel="Criar novo lembrete"
        accessibilityRole="button"
      >
        <Text style={styles.fabIcon}>+</Text>
      </TouchableOpacity>

      <Modal
        visible={modalAberto}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => !salvando && setModalAberto(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <SafeAreaView style={styles.modal}>
            {/* Seletor de modo */}
            <View style={styles.modoRow}>
              <TouchableOpacity
                style={[styles.modoTab, modo === 'manual' && styles.modoTabAtivo]}
                onPress={() => setModo('manual')}
                accessibilityRole="button"
                accessibilityLabel="Criar manualmente"
              >
                <Text style={[styles.modoTabTexto, modo === 'manual' && styles.modoTabTextoAtivo]}>
                  ✏️ Manual
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modoTab, modo === 'ia' && styles.modoTabAtivo]}
                onPress={() => setModo('ia')}
                accessibilityRole="button"
                accessibilityLabel="Criar com assistente de IA"
              >
                <Text style={[styles.modoTabTexto, modo === 'ia' && styles.modoTabTextoAtivo]}>
                  ✨ Com IA
                </Text>
              </TouchableOpacity>
            </View>

            {modo === 'manual' ? (
              <View style={styles.camposScroll}>
                <Text style={styles.label}>Título *</Text>
                <TextInput
                  style={styles.campo}
                  value={novo.titulo}
                  onChangeText={(t) => setNovo((p) => ({ ...p, titulo: t }))}
                  placeholder="Ex.: Tomar remédio da pressão"
                  placeholderTextColor={colors.textDisabled}
                  accessibilityLabel="Título do lembrete"
                  maxLength={100}
                />

                <Text style={styles.label}>Descrição (opcional)</Text>
                <TextInput
                  style={[styles.campo, { height: 80, textAlignVertical: 'top' }]}
                  value={novo.descricao}
                  onChangeText={(t) => setNovo((p) => ({ ...p, descricao: t }))}
                  placeholder="Detalhes adicionais..."
                  placeholderTextColor={colors.textDisabled}
                  multiline
                  accessibilityLabel="Descrição do lembrete"
                />

                <Text style={styles.label}>Categoria</Text>
                <View style={styles.categoriasRow}>
                  {CATEGORIAS.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.categoriaChip,
                        novo.categoria === cat && styles.categoriaChipAtivo,
                      ]}
                      onPress={() => setNovo((p) => ({ ...p, categoria: cat }))}
                      accessibilityRole="button"
                      accessibilityLabel={LABEL_CATEGORIA[cat]}
                    >
                      <Text
                        style={[
                          styles.categoriaChipTexto,
                          novo.categoria === cat && styles.categoriaChipTextoAtivo,
                        ]}
                      >
                        {LABEL_CATEGORIA[cat]}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Data e hora (ISO — ex.: 2025-06-20T09:00:00)</Text>
                <TextInput
                  style={styles.campo}
                  value={novo.dataHora}
                  onChangeText={(t) => setNovo((p) => ({ ...p, dataHora: t }))}
                  placeholder="2025-06-20T09:00:00"
                  placeholderTextColor={colors.textDisabled}
                  accessibilityLabel="Data e hora do lembrete"
                />
                <Text style={styles.hint}>
                  Se deixar em branco, o assistente agendará para amanhã às 09:00.
                </Text>
              </View>
            ) : (
              <View style={styles.camposScroll}>
                <Text style={styles.label}>Descreva o que quer lembrar</Text>
                <TextInput
                  style={[styles.campo, { height: 120, textAlignVertical: 'top' }]}
                  value={novo.textoIA}
                  onChangeText={(t) => setNovo((p) => ({ ...p, textoIA: t }))}
                  placeholder={'Ex.: Tomar Losartana às 8h da manhã todos os dias\nou cole aqui o texto reconhecido pela câmera.'}
                  placeholderTextColor={colors.textDisabled}
                  multiline
                  accessibilityLabel="Texto para extração de lembrete pelo assistente"
                />
                <Text style={styles.hint}>
                  O assistente vai extrair o título, data, hora e categoria automaticamente.
                  Requer conexão com a internet.
                </Text>
              </View>
            )}

            <View style={styles.modalAcoes}>
              <TouchableOpacity
                style={[styles.botao, styles.botaoPrimario]}
                onPress={modo === 'manual' ? handleSalvarManual : handleSalvarComIA}
                disabled={salvando}
                accessibilityRole="button"
                accessibilityLabel="Salvar lembrete"
              >
                {salvando ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.botaoPrimarioTexto}>Salvar lembrete</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.botaoCancelar}
                onPress={() => !salvando && setModalAberto(false)}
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
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  emptyIcon: { fontSize: 72 },
  emptyText: { ...typography.subtitle, color: colors.textPrimary, textAlign: 'center' },
  emptySubtext: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
  lista: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
    elevation: 1,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardCategoria: { ...typography.caption, color: colors.textSecondary },
  badgeIA: { ...typography.caption, color: colors.primary, fontWeight: '700' },
  cardTitulo: { ...typography.subtitle, color: colors.textPrimary },
  cardDescricao: { ...typography.body, color: colors.textSecondary },
  cardDataHora: { ...typography.caption, color: colors.primary, fontWeight: '600' },
  btnExcluir: {
    alignSelf: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginTop: spacing.xs,
  },
  btnExcluirTexto: { ...typography.caption, color: colors.danger },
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
  fabIcon: { ...typography.title, color: colors.white, lineHeight: 32 },
  modal: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  modoRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modoTab: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modoTabAtivo: { backgroundColor: colors.primary, borderColor: colors.primary },
  modoTabTexto: { ...typography.body, color: colors.textSecondary },
  modoTabTextoAtivo: { color: colors.white, fontWeight: '700' },
  camposScroll: { flex: 1, gap: spacing.sm },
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
  categoriasRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  categoriaChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.surface,
  },
  categoriaChipAtivo: { backgroundColor: colors.primary, borderColor: colors.primary },
  categoriaChipTexto: { ...typography.caption, color: colors.textSecondary },
  categoriaChipTextoAtivo: { color: colors.white, fontWeight: '700' },
  modalAcoes: { gap: spacing.sm },
  botao: {
    minHeight: touchTarget.minHeight,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoPrimario: { backgroundColor: colors.primary },
  botaoPrimarioTexto: { ...typography.subtitle, color: colors.white },
  botaoCancelar: {
    minHeight: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoCancelarTexto: { ...typography.body, color: colors.danger },
});
