/**
 * Tela de Perfil e Responsáveis (designSystem.telas).
 * Mostra dados do usuário, lista guardiões vinculados e permite:
 *  - Editar nome/telefone
 *  - Vincular novo guardião
 *  - Sair (logout)
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';
import { useAuthStore } from '@/store/authStore';
import { api } from '@/services/authService';

interface Vinculo {
  vinculo_id: string;
  guardiao_nome: string;
  guardiao_email: string;
  ativo: boolean;
}

export default function ProfileScreen() {
  const navigation = useNavigation();
  const { user, signOut } = useAuthStore();
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [emailGuardiao, setEmailGuardiao] = useState('');
  const [vinculando, setVinculando] = useState(false);

  const carregarVinculos = useCallback(async () => {
    try {
      const { data } = await api.get('/usuarios/me/vinculos');
      setVinculos(data);
    } catch {
      // silencioso — pode estar offline
    }
  }, []);

  useEffect(() => {
    carregarVinculos();
  }, [carregarVinculos]);

  async function handleVincular() {
    if (!emailGuardiao.trim()) {
      Alert.alert('E-mail obrigatório', 'Informe o e-mail do familiar ou cuidador.');
      return;
    }
    setVinculando(true);
    try {
      await api.post('/usuarios/me/vinculos', { guardiao_email: emailGuardiao.trim() });
      setEmailGuardiao('');
      await carregarVinculos();
      Alert.alert('Vínculo criado!', 'O guardião foi vinculado com sucesso.');
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail
        ?? 'Não foi possível vincular. Verifique o e-mail e sua conexão.';
      Alert.alert('Erro', msg);
    } finally {
      setVinculando(false);
    }
  }

  async function handleLogout() {
    Alert.alert('Sair', 'Deseja realmente sair?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sair',
        style: 'destructive',
        onPress: async () => {
          await signOut();
        },
      },
    ]);
  }

  async function handleRemoverVinculo(vinculoId: string) {
    Alert.alert('Remover vínculo?', 'O guardião deixará de monitorar você.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/usuarios/me/vinculos/${vinculoId}`);
            await carregarVinculos();
          } catch {
            Alert.alert('Erro', 'Não foi possível remover o vínculo.');
          }
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Dados do usuário */}
        <View style={styles.card}>
          <Text style={styles.cardTitulo}>Meu Perfil</Text>
          <View style={styles.campo}>
            <Text style={styles.label}>Nome</Text>
            <Text style={styles.valor}>{user?.nome ?? '—'}</Text>
          </View>
          <View style={styles.campo}>
            <Text style={styles.label}>E-mail</Text>
            <Text style={styles.valor}>{user?.email ?? '—'}</Text>
          </View>
          <View style={styles.campo}>
            <Text style={styles.label}>Papel</Text>
            <Text style={styles.valor}>{user?.papel ?? '—'}</Text>
          </View>
        </View>

        {/* Guardiões */}
        <View style={styles.card}>
          <Text style={styles.cardTitulo}>Meus Responsáveis</Text>
          {vinculos.length === 0 ? (
            <Text style={styles.emptyText}>
              Nenhum guardião vinculado ainda.{'\n'}Vincule um familiar ou cuidador abaixo.
            </Text>
          ) : (
            vinculos.map((v) => (
              <View key={v.vinculo_id} style={styles.vinculoRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.vinculoNome}>{v.guardiao_nome}</Text>
                  <Text style={styles.vinculoEmail}>{v.guardiao_email}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => handleRemoverVinculo(v.vinculo_id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remover vínculo com ${v.guardiao_nome}`}
                >
                  <Text style={styles.btnRemover}>Remover</Text>
                </TouchableOpacity>
              </View>
            ))
          )}

          <Text style={[styles.label, { marginTop: spacing.lg }]}>Vincular guardião</Text>
          <TextInput
            style={styles.input}
            value={emailGuardiao}
            onChangeText={setEmailGuardiao}
            placeholder="E-mail do familiar ou cuidador"
            placeholderTextColor={colors.textDisabled}
            keyboardType="email-address"
            autoCapitalize="none"
            accessibilityLabel="E-mail do guardião"
          />
          <TouchableOpacity
            style={[styles.botao, styles.botaoPrimario]}
            onPress={handleVincular}
            disabled={vinculando}
            accessibilityRole="button"
            accessibilityLabel="Vincular guardião"
          >
            {vinculando ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.botaoPrimarioTexto}>Vincular</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Logout */}
        <TouchableOpacity
          style={[styles.botao, styles.botaoLogout]}
          onPress={handleLogout}
          accessibilityRole="button"
          accessibilityLabel="Sair do aplicativo"
        >
          <Text style={styles.botaoLogoutTexto}>Sair</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    elevation: 1,
  },
  cardTitulo: { ...typography.subtitle, color: colors.textPrimary, marginBottom: spacing.xs },
  campo: { gap: 2 },
  label: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
  valor: { ...typography.body, color: colors.textPrimary },
  emptyText: { ...typography.body, color: colors.textSecondary, textAlign: 'center', marginVertical: spacing.md },
  vinculoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  vinculoNome: { ...typography.body, color: colors.textPrimary, fontWeight: '600' },
  vinculoEmail: { ...typography.caption, color: colors.textSecondary },
  btnRemover: { ...typography.caption, color: colors.danger },
  input: {
    ...typography.body,
    backgroundColor: colors.background,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    minHeight: touchTarget.minHeight,
  },
  botao: {
    minHeight: touchTarget.minHeight,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoPrimario: { backgroundColor: colors.primary },
  botaoPrimarioTexto: { ...typography.subtitle, color: colors.white },
  botaoLogout: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  botaoLogoutTexto: { ...typography.subtitle, color: colors.danger },
});
