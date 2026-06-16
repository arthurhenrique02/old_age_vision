import axios from 'axios';
import * as SecureStore from 'expo-secure-store';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export const api = axios.create({ baseURL: BASE_URL });

const ACCESS_KEY = 'cc_access_token';
const REFRESH_KEY = 'cc_refresh_token';

export interface TokenPair {
  access_token: string;
  refresh_token: string;
}

export interface UsuarioResponse {
  usuario_id: string;
  nome: string;
  email: string;
  papel: string;
  telefone: string | null;
  ativo: boolean;
  criado_em: string;
}

export async function register(params: {
  nome: string;
  email: string;
  senha: string;
  papel?: string;
  telefone?: string;
}): Promise<UsuarioResponse> {
  const { data } = await api.post<UsuarioResponse>('/auth/register', params);
  return data;
}

export async function login(email: string, senha: string): Promise<TokenPair> {
  const { data } = await api.post<TokenPair>('/auth/login', { email, senha });
  await SecureStore.setItemAsync(ACCESS_KEY, data.access_token);
  await SecureStore.setItemAsync(REFRESH_KEY, data.refresh_token);
  return data;
}

export async function refreshTokens(): Promise<TokenPair | null> {
  const refresh_token = await SecureStore.getItemAsync(REFRESH_KEY);
  if (!refresh_token) return null;
  try {
    const { data } = await api.post<TokenPair>('/auth/refresh', { refresh_token });
    await SecureStore.setItemAsync(ACCESS_KEY, data.access_token);
    await SecureStore.setItemAsync(REFRESH_KEY, data.refresh_token);
    return data;
  } catch {
    return null;
  }
}

export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_KEY);
}

export async function logout(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export async function me(): Promise<UsuarioResponse> {
  const token = await getAccessToken();
  const { data } = await api.get<UsuarioResponse>('/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data;
}

// Interceptor: injeta token em todas as requisições autenticadas
api.interceptors.request.use(async (config) => {
  const token = await getAccessToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Interceptor: tenta refresh em 401
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const tokens = await refreshTokens();
      if (tokens) {
        original.headers.Authorization = `Bearer ${tokens.access_token}`;
        return api(original);
      }
    }
    return Promise.reject(error);
  },
);
