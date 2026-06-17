/**
 * Serviço de notificações locais (T5.2 — expo-notifications).
 *
 * Responsável por:
 *  - Configurar o handler global no boot do app (chamar uma vez antes de
 *    renderizar qualquer Navigator).
 *  - Agendar notificação local para um lembrete (data/hora específica).
 *  - Cancelar notificação agendada (ao excluir o lembrete).
 *  - Reagendar após sync (chamar após drenarFila bem-sucedida).
 *
 * IMPORTANTE: notificações locais funcionam em qualquer build (incluindo
 * Expo Go), mas push notifications exigem um device físico com token Expo.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Lembrete } from '@/types';

// Armazenamos o identifier retornado pelo expo-notifications em memória
// para poder cancelar depois. Numa versão futura, persistir no SQLite.
const _agendamentos = new Map<string, string>(); // lembreteId → notificationId

/** Chamar uma vez, antes de renderizar o app (ex.: em App.tsx ou _layout.tsx). */
export function configurarNotificacoes(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Cria o canal de notificação Android, se ainda não existir. */
export async function garantirCanalAndroid(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('lembretes', {
    name: 'Lembretes',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
  });
}

/**
 * Agenda uma notificação local no momento exato do lembrete.
 * Se já houver uma agendada para o mesmo lembreteId, cancela antes de reagendar.
 * Retorna o notificationId gerado, ou null se a data for passada.
 */
export async function agendarNotificacaoLembrete(lembrete: Lembrete): Promise<string | null> {
  const dataHora = new Date(lembrete.dataHora);
  if (dataHora <= new Date()) return null;

  await cancelarNotificacaoLembrete(lembrete.lembreteId);

  const notifId = await Notifications.scheduleNotificationAsync({
    content: {
      title: lembrete.titulo,
      body: lembrete.descricao ?? 'Hora do seu lembrete!',
      data: { lembreteId: lembrete.lembreteId },
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: dataHora,
      channelId: 'lembretes',
    },
  });
  _agendamentos.set(lembrete.lembreteId, notifId);
  return notifId;
}

/** Cancela a notificação agendada para um lembrete. */
export async function cancelarNotificacaoLembrete(lembreteId: string): Promise<void> {
  const notifId = _agendamentos.get(lembreteId);
  if (notifId) {
    try {
      await Notifications.cancelScheduledNotificationAsync(notifId);
    } catch {
      // ignore se já foi disparada
    }
    _agendamentos.delete(lembreteId);
  }
}

/** Reagenda todas as notificações pendentes (chamado após um sync bem-sucedido). */
export async function reagendarLembretes(lembretes: Lembrete[]): Promise<void> {
  await Promise.all(lembretes.map((l) => agendarNotificacaoLembrete(l)));
}
