import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/navigation';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function HomeScreen() {
  const navigation = useNavigation<Nav>();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.greeting}>Olá! 👋</Text>
        <Text style={styles.subGreeting}>Como posso ajudar hoje?</Text>

        {/* Ação principal — câmera */}
        <TouchableOpacity
          style={styles.primaryCard}
          onPress={() => navigation.navigate('Capture')}
          accessibilityLabel="Abrir câmera para reconhecer objeto ou ler texto"
          accessibilityRole="button"
        >
          <Text style={styles.primaryCardIcon}>📷</Text>
          <Text style={styles.primaryCardTitle}>Tirar Foto</Text>
          <Text style={styles.primaryCardSubtitle}>Reconhecer objeto ou ler texto</Text>
        </TouchableOpacity>

        {/* Botão de ajuda — grande e destacado */}
        <TouchableOpacity
          style={styles.helpButton}
          accessibilityLabel="Preciso de ajuda — notifica cuidador"
          accessibilityRole="button"
        >
          <Text style={styles.helpIcon}>🆘</Text>
          <Text style={styles.helpText}>Preciso de Ajuda</Text>
        </TouchableOpacity>

        {/* Atalhos */}
        <View style={styles.grid}>
          <QuickCard icon="💬" label="Assistente" onPress={() => {}} />
          <QuickCard icon="🔔" label="Lembretes" onPress={() => {}} />
          <QuickCard icon="✉️" label="Mensagens" onPress={() => {}} />
          <QuickCard icon="📋" label="Histórico" onPress={() => {}} />
        </View>

        {/* Próximos lembretes — placeholder para fase-5 */}
        <Text style={styles.sectionTitle}>Próximos lembretes</Text>
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>Nenhum lembrete por enquanto.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function QuickCard({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={styles.quickCard}
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityRole="button"
    >
      <Text style={styles.quickCardIcon}>{icon}</Text>
      <Text style={styles.quickCardLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.lg },
  greeting: { ...typography.title, color: colors.textPrimary },
  subGreeting: { ...typography.body, color: colors.textSecondary, marginTop: -spacing.sm },
  primaryCard: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
    elevation: 3,
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  primaryCardIcon: { fontSize: 48 },
  primaryCardTitle: { ...typography.subtitle, color: colors.white },
  primaryCardSubtitle: { ...typography.caption, color: colors.white, opacity: 0.9 },
  helpButton: {
    backgroundColor: colors.danger,
    borderRadius: borderRadius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touchTarget.minHeight + 16,
    gap: spacing.md,
    elevation: 2,
  },
  helpIcon: { fontSize: 28 },
  helpText: { ...typography.subtitle, color: colors.white },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  quickCard: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
    flex: 1,
    minWidth: '44%',
    elevation: 1,
    minHeight: touchTarget.minHeight + 16,
    justifyContent: 'center',
  },
  quickCardIcon: { fontSize: 32 },
  quickCardLabel: { ...typography.caption, color: colors.textPrimary, fontWeight: '600' },
  sectionTitle: { ...typography.subtitle, color: colors.textPrimary },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    alignItems: 'center',
  },
  emptyText: { ...typography.body, color: colors.textSecondary },
});
