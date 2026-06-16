/**
 * Detecção de conectividade (T2.3): observa o estado de rede via netinfo e
 * dispara a drenagem da fila de outbox sempre que o app transita de
 * offline → online. Também expõe `isOnline` para a UI mostrar indicadores.
 */
import { useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { drenarFila, contarPendentes } from '@/services/outboxService';

interface ConnectivityState {
  isOnline: boolean;
  isSyncing: boolean;
  pendentes: number;
  sincronizarAgora: () => Promise<void>;
}

export function useConnectivity(): ConnectivityState {
  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendentes, setPendentes] = useState(0);
  const eraOffline = useRef(false);

  async function sincronizarAgora(): Promise<void> {
    setIsSyncing(true);
    try {
      await drenarFila();
    } finally {
      setPendentes(await contarPendentes());
      setIsSyncing(false);
    }
  }

  useEffect(() => {
    contarPendentes().then(setPendentes);

    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      setIsOnline(online);

      if (online && eraOffline.current) {
        // Reconectou — drena a fila acumulada offline.
        sincronizarAgora();
      }
      eraOffline.current = !online;
    });

    return () => unsubscribe();
  }, []);

  return { isOnline, isSyncing, pendentes, sincronizarAgora };
}
