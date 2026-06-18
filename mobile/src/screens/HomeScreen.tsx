/**
 * Tela Inicial do Idoso (T8.4 — fase-8 polish).
 * Minimalista, acessível: saudação personalizada, câmera, lembretes próximos,
 * botão de ajuda grande, atalhos principais e monitoramento de anomalias (T7.1).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Alert,
} from 'react-native';
import { useNavigation, useFocusEffect, CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { RootStackParamList, MainTabParamList } from '@/navigation';

type HomeNav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { useConnectivity } from '@/hooks/useConnectivity';
import { listarLembretesLocais } from '@/services/lembreteRepository';
import { pedirAjuda } from '@/services/mensagemService';
import {
  iniciarMonitoramento,
  pararMonitoramento,
  marcarFalsoPositivo,
  atualizarConectividade,
  EventoRiscoDetectado,
} from '@/services/anomalyService';
import type { Lembrete } from '@/types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export default function HomeScreen() {
  const navigation = useNavigation<HomeNav>();
  const usuario = useAuthStore((s) => s.user);
  const { isOnline } = useConnectivity();
  const [lembretes, setLembretes] = useState<Lembrete[]>([]);
  const [ajudaEnviando, setAjudaEnviando] = useState(false);
  const [ultimoEvento, setUltimoEvento] = useState<EventoRiscoDetectado | null>(null);
  const monitorandoRef = useRef(false);

  // Carrega lembretes próximos ao focar a tela
  useFocusEffect(
    useCallback(() => {
      if (!usuario?.usuario_id) return;
      listarLembretesLocais(usuario.usuario_id).then((lista) => {
        const agora = new Date();
        const proximos = lista
          .filter((l) => new Date(l.dataHora) >= agora)
          .slice(0, 3);
        setLembretes(proximos);
      });
    }, [usuario?.usuario_id]),
  );

  // Inicia monitoramento de anomalias ao autenticar (T7.1)
  useEffect(() => {
    if (!usuario?.usuario_id || monitorandoRef.current) return;
    monitorandoRef.current = true;
    iniciarMonitoramento(usuario.usuario_id, isOnline, (evento) => {
      setUltimoEvento(evento);
      const msg = evento.tipo === 'queda'
        ? '🚨 Possível queda detectada!\nSeus guardiões foram notificados.\nEste foi um erro?'
        : '⚠️ Inatividade prolongada detectada.\nSeus guardiões foram notificados.\nEste foi um erro?';
      Alert.alert(
        evento.tipo === 'queda' ? 'Alerta de Queda' : 'Alerta de Inatividade',
        msg,
        [
          {
            text: 'Sim, foi engano',
            onPress: () => marcarFalsoPositivo(evento.eventoId),
          },
          { text: 'OK' },
        ],
      );
    });
    return () => {
      pararMonitoramento();
      monitorandoRef.current = false;
    };
  }, [usuario?.usuario_id]);

  // Mantém conectividade sincronizada com o detector
  useEffect(() => {
    atualizarConectividade(isOnline);
  }, [isOnline]);

  async function handlePedirAjuda() {
    Alert.alert(
      '🆘 Preciso de Ajuda',
      'Isso enviará um alerta para todos os seus guardiões. Confirmar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Chamar ajuda',
          style: 'destructive',
          onPress: async () => {
            setAjudaEnviando(true);
            try {
              await pedirAjuda(usuario?.usuario_id ?? '', 'Preciso de ajuda!', isOnline);
              Alert.alert(
                isOnline ? 'Ajuda solicitada!' : 'Alerta salvo',
                isOnline
                  ? 'Seus guardiões foram notificados.'
                  : 'Você está offline. O alerta será enviado ao reconectar.',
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

  const primeiroNome = usuario?.nome?.split(' ')[0] ?? 'Olá';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.greeting}>Olá, {primeiroNome}! 👋</Text>
        <Text style={styles.subGreeting}>Como posso ajudar hoje?</Text>

        {/* Botão de ajuda — grande e no topo para acesso rápido */}
        <TouchableOpacity
          style={styles.helpButton}
          onPress={handlePedirAjuda}
          disabled={ajudaEnviando}
          accessibilityLabel="Pedir ajuda — notifica cuidadores"
          accessibilityRole="button"
        >
          <Text style={styles.helpIcon}>🆘</Text>
          <Text style={styles.helpText}>{ajudaEnviando ? 'Enviando...' : 'Preciso de Ajuda'}</Text>
        </TouchableOpacity>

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

        {/* Próximos lembretes */}
        <Text style={styles.sectionTitle}>Próximos lembretes</Text>
        {lembretes.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Nenhum lembrete por enquanto.</Text>
          </View>
        ) : (
          lembretes.map((l) => (
            <View key={l.lembreteId} style={styles.lembreteCard}>
              <Text style={styles.lembreteHora}>
                {format(new Date(l.dataHora), "dd/MM 'às' HH:mm", { locale: ptBR })}
              </Text>
              <Text style={styles.lembreteTitulo}>{l.titulo}</Text>
            </View>
          ))
        )}

        {/* Atalhos */}
        <Text style={styles.sectionTitle}>Acessar</Text>
        <View style={styles.grid}>
          <QuickCard icon="💬" label="Assistente" onPress={() => navigation.navigate('Chat')} />
          <QuickCard icon="🔔" label="Lembretes" onPress={() => navigation.navigate('Reminders')} />
          <QuickCard icon="🖼️" label="Fotos" onPress={() => navigation.navigate('ImageGallery')} />
          <QuickCard icon="✉️" label="Mensagens" onPress={() => navigation.navigate('Messages')} />
          <QuickCard icon="📋" label="Histórico" onPress={() => navigation.navigate('EventHistory')} />
          <QuickCard icon="👤" label="Perfil" onPress={() => navigation.navigate('Profile')} />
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
  scroll: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  greeting: { ...typography.title, color: colors.textPrimary },
  subGreeting: { ...typography.body, color: colors.textSecondary, marginTop: -spacing.sm },
  helpButton: {
    backgroundColor: colors.danger,
    borderRadius: borderRadius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touchTarget.minHeight + 24,
    gap: spacing.md,
    elevation: 3,
    paddingHorizontal: spacing.lg,
  },
  helpIcon: { fontSize: 32 },
  helpText: { ...typography.subtitle, color: colors.white, fontSize: 20, fontWeight: '700' },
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
  sectionTitle: { ...typography.subtitle, color: colors.textPrimary },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    alignItems: 'center',
  },
  emptyText: { ...typography.body, color: colors.textSecondary },
  lembreteCard: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    gap: spacing.xs,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
    elevation: 1,
  },
  lembreteHora: { ...typography.caption, color: colors.primary, fontWeight: '700' },
  lembreteTitulo: { ...typography.body, color: colors.textPrimary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  quickCard: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
    flex: 1,
    minWidth: '28%',
    elevation: 1,
    minHeight: touchTarget.minHeight + 16,
    justifyContent: 'center',
  },
  quickCardIcon: { fontSize: 32 },
  quickCardLabel: { ...typography.caption, color: colors.textPrimary, fontWeight: '600' },
});
