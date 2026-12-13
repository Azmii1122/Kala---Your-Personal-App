/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { buildMorningBriefingFromIndexedDB } from './utils/briefing';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<string | { url: string; revision: string | null }>;
};

self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

interface MorningPingPayload {
  type: 'MORNING_PING';
  isTest?: boolean;
}

interface RoutineReminderPayload {
  type: 'ROUTINE_REMINDER';
  title?: string;
  startTime?: string;
  minutesUntil?: number;
}

type KalaPushPayload = MorningPingPayload | RoutineReminderPayload | Record<string, unknown>;

function parsePushPayload(event: PushEvent): KalaPushPayload {
  if (!event.data) return { type: 'MORNING_PING' };
  try {
    return event.data.json() as KalaPushPayload;
  } catch {
    return { type: 'MORNING_PING' };
  }
}

async function handleIncomingPush(event: PushEvent): Promise<void> {
  const payload = parsePushPayload(event);

  try {
    if (payload.type === 'ROUTINE_REMINDER') {
      const routineTitle =
        typeof payload.title === 'string' && payload.title.trim()
          ? payload.title.trim()
          : 'Jadwal Rutin';
      const startTime =
        typeof payload.startTime === 'string' ? payload.startTime : '';
      const mins =
        typeof payload.minutesUntil === 'number' && payload.minutesUntil > 0
          ? payload.minutesUntil
          : 15;

      const body = startTime
        ? `${mins} menit lagi: ${routineTitle} (${startTime})`
        : `${mins} menit lagi: ${routineTitle}`;

      await self.registration.showNotification('Pengingat Rutinitas', {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: `kala-routine-${startTime}-${routineTitle}`,
        data: { url: '/' },
      });
      return;
    }

    // Mechanism 1: Zero-Data Morning Ping -> Read local IndexedDB & ALWAYS show notification
    const isTest = 'isTest' in payload && payload.isTest === true;
    const briefing = await buildMorningBriefingFromIndexedDB(new Date());
    await self.registration.showNotification(briefing.title, {
      body: briefing.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: isTest ? 'kala-morning-test' : 'kala-morning-briefing',
      data: { url: '/' },
    });
  } catch {
    // Fallback notification: REQUIRED so iOS Safari never counts this as a silent push
    await self.registration.showNotification('Kala — Cek Jadwal Hari Ini', {
      body: 'Buka Kala untuk melihat agenda dan prioritas terdekatmu hari ini.',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'kala-fallback',
      data: { url: '/' },
    });
  }
}

self.addEventListener('push', (event: PushEvent) => {
  event.waitUntil(handleIncomingPush(event));
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/') || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if ('focus' in client) {
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
