import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView } from 'react-native';
import { colors, typography, spacing } from '@/theme';

export default function MessagesScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Mensagens</Text>

        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>✉️</Text>
          <Text style={styles.emptyText}>Nenhuma mensagem ainda.</Text>
          <Text style={styles.emptySubtext}>
            Aqui você vê as conversas com seus cuidadores e responsáveis.
          </Text>
        </View>

        {/* TODO (fase-6 T6.4): listar conversas com cuidadores */}
      </ScrollView>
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
});
