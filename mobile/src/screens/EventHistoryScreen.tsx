/**
 * Tela de Histórico de Eventos/Alertas (T7.4 + designSystem.telas).
 * Lista eventos de risco (queda, inatividade) do SQLite local, com opção
 * de marcar como falso positivo (T7.5 FA1).
 */
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { getDb } from '@/services/database';
import { marcarFalsoPositivo } from '@/services/anomalyService';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface EventoLocal {
  evento_id: string;
  tipo: string;
  confianca: number;
  frames_confirmacao: number;
  detectado_em: string;
  falso_positivo: number;
}

const LABEL_TIPO: Record<string, string> = {
  queda: '🚨 Queda',
  inatividade: '⚠️ Inatividade',
  anomalia: '🔍 Anomalia',
};

export default function EventHistoryScreen() {
  const usuarioId = useAuthStore((s) => s.user?.usuario_id);
  const [eventos, setEventos] = useState<EventoLocal[]>([]);

  async function carregar() {
    if (!usuarioId) return;
    const db = getDb();
    const rows = await db.getAllAsync<EventoLocal>(
      `SELECT * FROM eventos_risco WHERE usuario_id = ? ORDER BY detectado_em DESC LIMIT 100`,
      [usuarioId],
    );
    setEventos(rows);
  }

  useFocusEffect(
    useCallback(() => {
      if (!usuarioId) return;
      let cancelled = false;
      (async () => {
        const db = getDb();
        const rows = await db.getAllAsync<EventoLocal>(
          `SELECT * FROM eventos_risco WHERE usuario_id = ? ORDER BY detectado_em DESC LIMIT 100`,
          [usuarioId],
        );
        if (!cancelled) setEventos(rows);
      })();
      return () => { cancelled = true; };
    }, [usuarioId]),
  );

  function handleFalsoPositivo(evento: EventoLocal) {
    Alert.alert(
      'Marcar como falso positivo?',
      'Isso ajusta a sensibilidade do detector para reduzir alertas semelhantes no futuro.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sim, foi engano',
          onPress: async () => {
            await marcarFalsoPositivo(evento.evento_id);
            await carregar();
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      {eventos.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>📋</Text>
          <Text style={styles.emptyText}>Nenhum evento registrado.</Text>
          <Text style={styles.emptySubtext}>
            Quando o monitoramento detectar algo incomum, o histórico aparecerá aqui.
          </Text>
        </View>
      ) : (
        <FlatList
          data={eventos}
          keyExtractor={(item) => item.evento_id}
          contentContainerStyle={styles.lista}
          renderItem={({ item }) => (
            <View style={[styles.card, item.falso_positivo ? styles.cardFP : null]}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTipo}>{LABEL_TIPO[item.tipo] ?? item.tipo}</Text>
                {item.falso_positivo ? (
                  <Text style={styles.badgeFP}>Falso positivo</Text>
                ) : null}
              </View>
              <Text style={styles.cardData}>
                {format(new Date(item.detectado_em), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
              </Text>
              <Text style={styles.cardConfianca}>
                Confiança: {Math.round(item.confianca * 100)}% · {item.frames_confirmacao} frame(s)
              </Text>
              {!item.falso_positivo && (
                <TouchableOpacity
                  style={styles.btnFP}
                  onPress={() => handleFalsoPositivo(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`Marcar evento ${LABEL_TIPO[item.tipo]} como falso positivo`}
                >
                  <Text style={styles.btnFPTexto}>Marcar como engano</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        />
      )}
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
  emptyIcon: { fontSize: 64 },
  emptyText: { ...typography.subtitle, color: colors.textPrimary, textAlign: 'center' },
  emptySubtext: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
  lista: { padding: spacing.lg, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
    borderLeftWidth: 4,
    borderLeftColor: colors.danger,
    elevation: 1,
  },
  cardFP: { borderLeftColor: colors.neutralMid, opacity: 0.7 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardTipo: { ...typography.subtitle, color: colors.textPrimary },
  badgeFP: { ...typography.caption, color: colors.neutralMid, fontStyle: 'italic' },
  cardData: { ...typography.caption, color: colors.textSecondary },
  cardConfianca: { ...typography.caption, color: colors.textSecondary },
  btnFP: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginTop: spacing.xs,
    borderWidth: 1,
    borderColor: colors.warning,
    borderRadius: borderRadius.sm,
  },
  btnFPTexto: { ...typography.caption, color: colors.warning, fontWeight: '600' },
});
