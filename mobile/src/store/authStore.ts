import { create } from 'zustand';
import { login, logout, me, register } from '@/services/authService';

export interface AuthUser {
  usuario_id: string;
  nome: string;
  email: string;
  papel: string;
}

interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  signIn: (email: string, senha: string) => Promise<void>;
  signUp: (params: { nome: string; email: string; senha: string; papel?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  loadUser: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  signIn: async (email, senha) => {
    set({ isLoading: true, error: null });
    try {
      await login(email, senha);
      const usuario = await me();
      set({
        user: {
          usuario_id: usuario.usuario_id,
          nome: usuario.nome,
          email: usuario.email,
          papel: usuario.papel,
        },
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (e: unknown) {
      const msg =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        'Erro ao fazer login. Verifique sua conexão.';
      set({ error: msg, isLoading: false });
      throw e;
    }
  },

  signUp: async (params) => {
    set({ isLoading: true, error: null });
    try {
      await register(params);
      await login(params.email, params.senha);
      const usuario = await me();
      set({
        user: {
          usuario_id: usuario.usuario_id,
          nome: usuario.nome,
          email: usuario.email,
          papel: usuario.papel,
        },
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (e: unknown) {
      const msg =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        'Erro ao criar conta.';
      set({ error: msg, isLoading: false });
      throw e;
    }
  },

  signOut: async () => {
    await logout();
    set({ user: null, isAuthenticated: false });
  },

  loadUser: async () => {
    set({ isLoading: true });
    try {
      const usuario = await me();
      set({
        user: {
          usuario_id: usuario.usuario_id,
          nome: usuario.nome,
          email: usuario.email,
          papel: usuario.papel,
        },
        isAuthenticated: true,
        isLoading: false,
      });
    } catch {
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },

  clearError: () => set({ error: null }),
}));
