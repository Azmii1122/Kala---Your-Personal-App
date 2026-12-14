import { db, type RecurringSchedule } from '../db';
import { buildMorningBriefingFromIndexedDB } from './briefing';

export const SETTING_PUSH_DEVICE_ID = 'push_device_id';
export const SETTING_PUSH_ENABLED = 'push_enabled';
export const SETTING_PUSH_WORKER_URL = 'push_worker_url';
export const SETTING_PUSH_VAPID_KEY = 'push_vapid_public_key';
export const SETTING_PUSH_LAST_SYNC_COUNT = 'push_last_sync_count';

export interface ThinRoutinePayload {
  id: number;
  title: string;
  dayOfWeek: number;
  startTime: string;
  skippedDates: string[];
}

export interface PushSettingsSnapshot {
  enabled: boolean;
  workerUrl: string;
  vapidPublicKey: string;
  lastSyncedCount: number | null;
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isNotificationApiSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationApiSupported()) return 'unsupported';
  return Notification.permission;
}

export function getLocalTimezoneOffsetHours(): number {
  // JS getTimezoneOffset() returns minutes behind UTC (e.g. -420 for WIB/+7)
  const offsetHours = -new Date().getTimezoneOffset() / 60;
  return Number.isFinite(offsetHours) ? offsetHours : 7;
}

function normalizeWorkerUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Strictly extracts ONLY the 5 minimalist fields from recurring_schedules.
 * NEVER touches or sends priorities (tasks, progress, notes).
 */
export function extractThinRoutines(
  schedules: RecurringSchedule[]
): ThinRoutinePayload[] {
  return schedules
    .filter((s): s is RecurringSchedule & { id: number } => typeof s.id === 'number')
    .map((s) => ({
      id: s.id,
      title: s.title,
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      skippedDates: [...s.skippedDates],
    }));
}

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await db.settings.get(SETTING_PUSH_DEVICE_ID);
  if (typeof existing?.value === 'string' && existing.value.length >= 8) {
    return existing.value;
  }
  const newId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `kala-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await db.settings.put({ key: SETTING_PUSH_DEVICE_ID, value: newId });
  return newId;
}

export async function loadPushSettings(): Promise<PushSettingsSnapshot> {
  const [enabledEntry, urlEntry, vapidEntry, syncCountEntry] = await Promise.all([
    db.settings.get(SETTING_PUSH_ENABLED),
    db.settings.get(SETTING_PUSH_WORKER_URL),
    db.settings.get(SETTING_PUSH_VAPID_KEY),
    db.settings.get(SETTING_PUSH_LAST_SYNC_COUNT),
  ]);

  const envUrl = (import.meta.env.VITE_PUSH_WORKER_URL as string | undefined) || '';
  const envVapid = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) || '';

  return {
    enabled: enabledEntry?.value === true,
    workerUrl:
      typeof urlEntry?.value === 'string' && urlEntry.value.trim()
        ? urlEntry.value.trim()
        : envUrl.trim(),
    vapidPublicKey:
      typeof vapidEntry?.value === 'string' && vapidEntry.value.trim()
        ? vapidEntry.value.trim()
        : envVapid.trim(),
    lastSyncedCount:
      typeof syncCountEntry?.value === 'number' ? syncCountEntry.value : null,
  };
}

export async function savePushServerConfig(
  workerUrl: string,
  vapidPublicKey: string
): Promise<void> {
  await Promise.all([
    db.settings.put({
      key: SETTING_PUSH_WORKER_URL,
      value: normalizeWorkerUrl(workerUrl),
    }),
    db.settings.put({
      key: SETTING_PUSH_VAPID_KEY,
      value: vapidPublicKey.trim(),
    }),
  ]);
}

async function resolveVapidKey(
  cleanWorkerUrl: string,
  providedVapidKey: string
): Promise<string> {
  if (providedVapidKey.trim().length > 20) {
    return providedVapidKey.trim();
  }
  const healthRes = await fetch(`${cleanWorkerUrl}/api/health`);
  if (!healthRes.ok) {
    throw new Error('Gagal menghubungi Cloudflare Worker (/api/health).');
  }
  const data = (await healthRes.json()) as { vapidPublicKey?: string | null };
  if (!data.vapidPublicKey) {
    throw new Error('VAPID Public Key belum diisi dan tidak ditemukan di server Worker.');
  }
  return data.vapidPublicKey;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

async function getCurrentBrowserSubscriptionJson(): Promise<{
  endpoint: string;
  keys: { p256dh: string; auth: string };
} | null> {
  if (!isWebPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return null;
    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return null;
    }
    return {
      endpoint: subJson.endpoint,
      keys: {
        p256dh: subJson.keys.p256dh,
        auth: subJson.keys.auth,
      },
    };
  } catch {
    return null;
  }
}

async function subscribeWithRetry(
  registration: ServiceWorkerRegistration,
  applicationServerKey: Uint8Array<ArrayBuffer>
): Promise<PushSubscription> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        if (existing.options?.applicationServerKey) {
          const existingKeyBytes = new Uint8Array(existing.options.applicationServerKey);
          if (uint8ArraysEqual(existingKeyBytes, applicationServerKey)) {
            return existing;
          }
          await existing.unsubscribe().catch(() => {});
        } else {
          return existing;
        }
      }

      return await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const isPushServiceErr =
        msg.includes('push service error') || msg.includes('registration failed');
      if (attempt === 0 && isPushServiceErr) {
        // Brief cooldown for Chrome/FCM registration teardown
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        continue;
      }
      break;
    }
  }

  const rawMsg = lastError instanceof Error ? lastError.message : '';
  if (rawMsg.toLowerCase().includes('push service error')) {
    throw new Error(
      'Layanan push browser (FCM/Apple) sedang menolak pendaftaran ulang terlalu cepat atau terblokir jaringan. Tutup & buka ulang aplikasi (atau tunggu ~30 detik, pastikan VPN/AdBlock tidak memblokir FCM) lalu coba lagi.'
    );
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Gagal mendaftarkan layanan push di browser.');
}

/**
 * MUST be invoked directly inside a user tap/click handler (iOS Safari requirement).
 */
export async function enablePushNotifications(
  workerUrlInput: string,
  vapidKeyInput: string
): Promise<{ syncedRoutines: number; vapidPublicKey: string }> {
  if (!isWebPushSupported()) {
    throw new Error(
      'Web Push belum tersedia di browser ini. Di iPhone, pastikan Kala sudah di-install lewat Share > Add to Home Screen (iOS 16.4+).'
    );
  }

  const cleanWorkerUrl = normalizeWorkerUrl(workerUrlInput);
  if (!cleanWorkerUrl.startsWith('https://') && !cleanWorkerUrl.startsWith('http://localhost')) {
    throw new Error('Masukkan URL Cloudflare Worker (https://...) terlebih dahulu.');
  }

  // Direct user-gesture permission prompt required by iOS Safari
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Izin notifikasi ditolak. Aktifkan kembali di Settings > Notifications > Kala.'
        : 'Izin notifikasi belum diberikan.'
    );
  }

  const vapidPublicKey = await resolveVapidKey(cleanWorkerUrl, vapidKeyInput);
  await savePushServerConfig(cleanWorkerUrl, vapidPublicKey);

  const expectedKeyBytes = urlBase64ToUint8Array(vapidPublicKey);
  const registration = await navigator.serviceWorker.ready;
  const subscription = await subscribeWithRetry(registration, expectedKeyBytes);

  const subJson = subscription.toJSON();
  if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
    throw new Error('PushSubscription dari browser tidak lengkap.');
  }

  const deviceId = await getOrCreateDeviceId();
  const schedules = await db.recurring_schedules.toArray();
  const thinRoutines = extractThinRoutines(schedules);

  const res = await fetch(`${cleanWorkerUrl}/api/push/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deviceId,
      subscription: {
        endpoint: subJson.endpoint,
        keys: {
          p256dh: subJson.keys.p256dh,
          auth: subJson.keys.auth,
        },
      },
      timezoneOffset: getLocalTimezoneOffsetHours(),
      routines: thinRoutines,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    syncedRoutines?: number;
  };
  if (!res.ok || !payload.ok) {
    throw new Error(payload.error || `Gagal mendaftarkan perangkat (${res.status}).`);
  }

  const syncedRoutines = payload.syncedRoutines ?? thinRoutines.length;
  await Promise.all([
    db.settings.put({ key: SETTING_PUSH_ENABLED, value: true }),
    db.settings.put({ key: SETTING_PUSH_LAST_SYNC_COUNT, value: syncedRoutines }),
  ]);

  return { syncedRoutines, vapidPublicKey };
}

/**
 * Syncs ONLY minimalist recurring routines (never priorities) to Cloudflare KV.
 */
export async function syncThinRoutinesToWorker(): Promise<number | null> {
  const settings = await loadPushSettings();
  if (!settings.enabled || !settings.workerUrl) return null;

  const deviceId = await getOrCreateDeviceId();
  const [schedules, subscription] = await Promise.all([
    db.recurring_schedules.toArray(),
    getCurrentBrowserSubscriptionJson(),
  ]);
  const thinRoutines = extractThinRoutines(schedules);

  const res = await fetch(`${normalizeWorkerUrl(settings.workerUrl)}/api/push/sync-routines`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deviceId,
      subscription,
      timezoneOffset: getLocalTimezoneOffsetHours(),
      routines: thinRoutines,
    }),
  });

  if (!res.ok) {
    const errData = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error || `Gagal sinkronisasi rutinitas (${res.status}).`);
  }

  const data = (await res.json()) as { syncedRoutines?: number };
  const synced = data.syncedRoutines ?? thinRoutines.length;
  await db.settings.put({ key: SETTING_PUSH_LAST_SYNC_COUNT, value: synced });
  return synced;
}

export async function disablePushNotifications(): Promise<void> {
  const settings = await loadPushSettings();
  const deviceId = await getOrCreateDeviceId();

  // Keep browser PushSubscription intact and only remove server record from Cloudflare KV.
  // This stops 100% of server pushes while avoiding Android Chrome / FCM
  // "Registration failed - push service error" when toggling OFF -> ON rapidly.
  if (settings.workerUrl) {
    try {
      await fetch(`${normalizeWorkerUrl(settings.workerUrl)}/api/push/unsubscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId }),
      });
    } catch {
      // Ignore network error when offline
    }
  }

  await db.settings.put({ key: SETTING_PUSH_ENABLED, value: false });
}

/**
 * Sends a local preview of the Morning Briefing directly via Service Worker
 * reading IndexedDB — works immediately without needing a deployed Worker.
 */
export async function sendLocalBriefingPreview(): Promise<void> {
  if (!isNotificationApiSupported()) {
    throw new Error(
      'Browser ini belum mendukung Notification API. Di iPhone, buka Kala dari Home Screen.'
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Izin notifikasi diperlukan untuk menampilkan pratinjau.');
  }

  const briefing = await buildMorningBriefingFromIndexedDB(new Date());

  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification(briefing.title, {
      body: briefing.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'kala-morning-preview',
      data: { url: '/' },
    });
    return;
  }

  new Notification(briefing.title, { body: briefing.body });
}

/**
 * Triggers a real end-to-end Web Push from Cloudflare Worker to this device.
 * Sends current browser PushSubscription so KV eventual consistency never causes 404.
 */
export async function sendRemoteTestPush(
  mode: 'morning' | 'routine' = 'morning'
): Promise<void> {
  const settings = await loadPushSettings();
  if (!settings.enabled || !settings.workerUrl) {
    throw new Error('Aktifkan notifikasi dengan URL Cloudflare Worker terlebih dahulu.');
  }
  const [deviceId, schedules, subscription] = await Promise.all([
    getOrCreateDeviceId(),
    db.recurring_schedules.toArray(),
    getCurrentBrowserSubscriptionJson(),
  ]);

  const res = await fetch(`${normalizeWorkerUrl(settings.workerUrl)}/api/push/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deviceId,
      mode,
      subscription,
      timezoneOffset: getLocalTimezoneOffsetHours(),
      routines: extractThinRoutines(schedules),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Gagal mengirim test push (${res.status}).`);
  }
}
