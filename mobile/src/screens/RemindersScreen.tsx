import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity } from 'react-native';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';

export default function RemindersScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Meus Lembretes</Text>

        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>🔔</Text>
          <Text style={styles.emptyText}>Nenhum lembrete cadastrado.</Text>
          <Text style={styles.emptySubtext}>
            Crie um lembrete para não esquecer suas atividades.
          </Text>
        </View>

        {/* TODO (fase-5 T5.5): listar lembretes do store local */}
      </ScrollView>

      {/* FAB — criar lembrete */}
      <TouchableOpacity
        style={styles.fab}
        accessibilityLabel="Criar novo lembrete"
        accessibilityRole="button"
      >
        <Text style={styles.fabIcon}>+</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, flex: 1 },
  title: { ...typography.title, color: colors.textPrimary, marginBottom: spacing.lg },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingTop: spacing.xxl },
  emptyIcon: { fontSize: 64 },
  emptyText: { ...typography.subtitle, color: colors.textPrimary, textAlign: 'center' },
  emptySubtext: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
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
    minHeight: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
  },
  fabIcon: { ...typography.title, color: colors.white, lineHeight: 32 },
});
