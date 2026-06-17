import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Navigation from '@/navigation';
import { initDatabase } from '@/services/database';
import { colors } from '@/theme';
import {
  configurarNotificacoes,
  garantirCanalAndroid,
} from '@/services/notificationService';

// Configura o handler de notificação o mais cedo possível (T5.2).
configurarNotificacoes();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, staleTime: 1000 * 60 * 5 },
    mutations: { retry: 1 },
  },
});

export default function App() {
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    Promise.all([
      initDatabase(),
      garantirCanalAndroid(),
    ])
      .catch(() => {
        // Mesmo se a inicialização do banco local falhar, o app segue —
        // funcionalidades offline ficarão indisponíveis, mas o app é usável online.
      })
      .finally(() => setDbReady(true));
  }, []);

  if (!dbReady) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <Navigation />
    </QueryClientProvider>
  );
}
