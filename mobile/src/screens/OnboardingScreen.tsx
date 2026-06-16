import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuthStore } from '@/store/authStore';
import { colors, typography, spacing, borderRadius, touchTarget } from '@/theme';
import { RootStackParamList } from '@/navigation';

type Props = { navigation: NativeStackNavigationProp<RootStackParamList, 'Onboarding'> };

type Papel = 'idoso' | 'familiar' | 'cuidador';

const PAPEIS: { value: Papel; label: string }[] = [
  { value: 'idoso', label: 'Sou o usuário principal (idoso)' },
  { value: 'familiar', label: 'Sou familiar / responsável' },
  { value: 'cuidador', label: 'Sou cuidador profissional' },
];

export default function OnboardingScreen({ navigation }: Props) {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [papel, setPapel] = useState<Papel>('idoso');

  const { signUp, isLoading, error, clearError } = useAuthStore();

  async function handleCadastro() {
    if (!nome.trim() || !email.trim() || !senha) {
      Alert.alert('Campos obrigatórios', 'Preencha nome, e-mail e senha.');
      return;
    }
    if (senha !== confirmarSenha) {
      Alert.alert('Senhas não conferem', 'As senhas digitadas são diferentes.');
      return;
    }
    clearError();
    try {
      await signUp({ nome: nome.trim(), email: email.trim().toLowerCase(), senha, papel });
    } catch {
      // erro exibido via store.error
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.titulo} accessibilityRole="header">
          Criar conta
        </Text>
        <Text style={styles.subtitulo}>Preencha seus dados para começar</Text>

        {error ? (
          <View style={styles.errorBox} accessibilityLiveRegion="polite">
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Text style={styles.label}>Nome completo</Text>
        <TextInput
          style={styles.input}
          value={nome}
          onChangeText={setNome}
          placeholder="Seu nome"
          autoCapitalize="words"
          accessibilityLabel="Nome completo"
          returnKeyType="next"
        />

        <Text style={styles.label}>E-mail</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="seu@email.com"
          keyboardType="email-address"
          autoCapitalize="none"
          accessibilityLabel="E-mail"
          returnKeyType="next"
        />

        <Text style={styles.label}>Senha (mín. 8 caracteres)</Text>
        <TextInput
          style={styles.input}
          value={senha}
          onChangeText={setSenha}
          secureTextEntry
          placeholder="••••••••"
          accessibilityLabel="Senha"
          returnKeyType="next"
        />

        <Text style={styles.label}>Confirmar senha</Text>
        <TextInput
          style={styles.input}
          value={confirmarSenha}
          onChangeText={setConfirmarSenha}
          secureTextEntry
          placeholder="••••••••"
          accessibilityLabel="Confirmar senha"
          returnKeyType="done"
          onSubmitEditing={handleCadastro}
        />

        <Text style={styles.label}>Qual é o seu papel?</Text>
        <View style={styles.papelContainer}>
          {PAPEIS.map((p) => (
            <TouchableOpacity
              key={p.value}
              style={[styles.papelBtn, papel === p.value && styles.papelBtnAtivo]}
              onPress={() => setPapel(p.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: papel === p.value }}
              accessibilityLabel={p.label}
            >
              <Text style={[styles.papelText, papel === p.value && styles.papelTextAtivo]}>
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.botao, isLoading && styles.botaoDesabilitado]}
          onPress={handleCadastro}
          disabled={isLoading}
          accessibilityRole="button"
          accessibilityLabel="Criar conta"
          accessibilityState={{ disabled: isLoading }}
        >
          {isLoading ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.botaoTexto}>Criar conta</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.linkBtn}
          onPress={() => navigation.navigate('Login')}
          accessibilityRole="link"
          accessibilityLabel="Já tenho conta, ir para login"
        >
          <Text style={styles.linkText}>Já tenho conta — Entrar</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, paddingTop: spacing.xl * 2 },
  titulo: {
    fontSize: typography.title.fontSize,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  subtitulo: {
    ...typography.body,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  errorBox: {
    backgroundColor: '#FDECEA',
    borderRadius: borderRadius.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorText: { ...typography.body, color: colors.danger },
  label: {
    ...typography.body,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
    marginTop: spacing.md,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.body.fontSize,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    minHeight: touchTarget.minHeight,
  },
  papelContainer: { gap: spacing.sm, marginTop: spacing.xs },
  papelBtn: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    minHeight: touchTarget.minHeight,
    justifyContent: 'center',
  },
  papelBtnAtivo: { borderColor: colors.primary, backgroundColor: '#E8F0FE' },
  papelText: { ...typography.body, color: colors.textSecondary },
  papelTextAtivo: { color: colors.primary, fontWeight: '600' },
  botao: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    alignItems: 'center',
    minHeight: touchTarget.minHeight,
    justifyContent: 'center',
    marginTop: spacing.xl,
  },
  botaoDesabilitado: { opacity: 0.6 },
  botaoTexto: { ...typography.subtitle, color: colors.white },
  linkBtn: {
    alignItems: 'center',
    marginTop: spacing.lg,
    minHeight: touchTarget.minHeight,
    justifyContent: 'center',
  },
  linkText: { ...typography.body, color: colors.primary },
});
