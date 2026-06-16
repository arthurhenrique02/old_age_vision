import { useEffect } from 'react';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from '@/services/authService';
import { useAuthStore } from '@/store/authStore';

async function getPushToken(): Promise<string | null> {
  if (!Device.isDevice) return null;

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') return null;

  const token = await Notifications.getExpoPushTokenAsync();
  return token.data;
}

export function useDeviceRegistration() {
  const { isAuthenticated } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated) return;

    (async () => {
      try {
        const pushToken = await getPushToken();

        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('default', {
            name: 'default',
            importance: Notifications.AndroidImportance.MAX,
          });
        }

        await api.post('/usuarios/me/dispositivos', {
          tipo: 'smartphone',
          sistema_operacional: Platform.OS,
          modelo: Device.modelName ?? undefined,
          versao_app: '1.0.0',
          expo_push_token: pushToken ?? undefined,
        });
      } catch {
        // falha silenciosa — o app funciona sem push token registrado
      }
    })();
  }, [isAuthenticated]);
}
