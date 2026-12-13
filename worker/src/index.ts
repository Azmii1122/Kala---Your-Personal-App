import { sendWebPush, type PushSubscriptionData, type VapidConfig } from './webpush';

export interface Env {
  KALA_KV: KVNamespace;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
  ALLOWED_ORIGIN?: string;
}

/**
 * Minimalist routine shape stored in Cloudflare KV.
 * STRICT PRIVACY RULE: Priorities (tasks, progress, notes) are NEVER sent or stored here.
 */
export interface ThinRoutine {
  id: number;
  title: string;
  dayOfWeek: number; // 0=Sun..6=Sat
  startTime: string; // "HH:mm"
  skippedDates: string[]; // "YYYY-MM-DD"[]
}

export interface DevicePushRecord {
  deviceId: string;
  subscription: PushSubscriptionData;
  timezoneOffset: number; // Default +7 (WIB)
  routines: ThinRoutine[];
  updatedAt: string;
}

const DEVICE_PREFIX = 'device:';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function corsHeaders(env: Env): HeadersInit {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function jsonResponse(
  data: Record<string, unknown>,
  env: Env,
  status: number = 200
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(env),
    },
  });
}

function getVapidConfig(env: Env): VapidConfig {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    throw new Error('VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY belum dikonfigurasi.');
  }
  return {
    publicKey: env.VAPID_PUBLIC_KEY.trim(),
    privateKey: env.VAPID_PRIVATE_KEY.trim(),
    subject: env.VAPID_SUBJECT?.trim() || 'mailto:admin@kala-app.local',
  };
}

function sanitizeSubscription(raw: unknown): PushSubscriptionData | null {
  if (!raw || typeof raw !== 'object') return null;
  const sub = raw as Record<string, unknown>;
  if (typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://')) {
    return null;
  }
  if (!sub.keys || typeof sub.keys !== 'object') return null;
  const keys = sub.keys as Record<string, unknown>;
  if (typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') {
    return null;
  }
  if (keys.p256dh.length < 32 || keys.auth.length < 16) return null;

  return {
    endpoint: sub.endpoint,
    keys: {
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
  };
}

/**
 * Strictly sanitizes incoming routines to ONLY the 5 allowed fields.
 * Drops location, endTime, or any unrelated properties.
 */
function sanitizeThinRoutines(raw: unknown): ThinRoutine[] {
  if (!Array.isArray(raw)) return [];
  const out: ThinRoutine[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === 'number' && Number.isFinite(r.id) ? r.id : out.length + 1;
    const title = typeof r.title === 'string' ? r.title.trim().slice(0, 120) : '';
    const dayOfWeek =
      typeof r.dayOfWeek === 'number' &&
      Number.isInteger(r.dayOfWeek) &&
      r.dayOfWeek >= 0 &&
      r.dayOfWeek <= 6
        ? r.dayOfWeek
        : -1;
    const startTime =
      typeof r.startTime === 'string' && TIME_RE.test(r.startTime) ? r.startTime : '';

    if (!title || dayOfWeek < 0 || !startTime) continue;

    const skippedDates: string[] = [];
    if (Array.isArray(r.skippedDates)) {
      for (const d of r.skippedDates) {
        if (typeof d === 'string' && DATE_RE.test(d) && !skippedDates.includes(d)) {
          skippedDates.push(d);
        }
      }
    }

    out.push({ id, title, dayOfWeek, startTime, skippedDates });
  }
  return out;
}

function sanitizeTimezoneOffset(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= -12 && raw <= 14) {
    return raw;
  }
  return 7; // Default WIB (+7)
}

/**
 * Computes local calendar fields for a given UTC timestamp + timezone offset in hours.
 */
function getLocalClockForOffset(utcMs: number, offsetHours: number) {
  const shifted = new Date(utcMs + offsetHours * 3600 * 1000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const dayOfWeek = shifted.getUTCDay();
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();

  return {
    dateStr: `${year}-${pad2(month)}-${pad2(day)}`,
    dayOfWeek,
    nowMinutes: hours * 60 + minutes,
  };
}

function parseHHmm(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

async function listAllDeviceKeys(kv: KVNamespace): Promise<string[]> {
  const keys: string[] = [];
  let cursor: string | undefined;

  do {
    const page = await kv.list({ prefix: DEVICE_PREFIX, cursor });
    for (const k of page.keys) keys.push(k.name);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  return keys;
}

/**
 * Mechanism 1: Daily Morning Briefing Zero-Data Ping (00:00 UTC = 07:00 WIB)
 */
async function runMorningPingJob(env: Env): Promise<void> {
  const vapid = getVapidConfig(env);
  const keys = await listAllDeviceKeys(env.KALA_KV);

  await Promise.allSettled(
    keys.map(async (key) => {
      const record = await env.KALA_KV.get<DevicePushRecord>(key, 'json');
      if (!record?.subscription) return;

      const res = await sendWebPush(
        record.subscription,
        { type: 'MORNING_PING' },
        vapid,
        3600
      );

      if (res.gone) {
        await env.KALA_KV.delete(key);
      }
    })
  );
}

/**
 * Mechanism 2: 15-Minute Routine Reminder Job (KV-Based Push)
 * Checks exact upcoming 15-minute slot: diff in (0, 15] minutes.
 * If no routine matches, stays completely silent (ZERO push sent).
 */
async function runRoutineReminderJob(env: Env, scheduledTimeMs: number): Promise<void> {
  const vapid = getVapidConfig(env);
  const keys = await listAllDeviceKeys(env.KALA_KV);

  await Promise.allSettled(
    keys.map(async (key) => {
      const record = await env.KALA_KV.get<DevicePushRecord>(key, 'json');
      if (!record?.subscription || !Array.isArray(record.routines) || record.routines.length === 0) {
        return;
      }

      const offset = sanitizeTimezoneOffset(record.timezoneOffset);
      const local = getLocalClockForOffset(scheduledTimeMs, offset);

      const matching = record.routines.filter((routine) => {
        if (routine.dayOfWeek !== local.dayOfWeek) return false;
        if (routine.skippedDates.includes(local.dateStr)) return false;

        const startMin = parseHHmm(routine.startTime);
        const diff = startMin - local.nowMinutes;
        // Exact non-overlapping 15-minute window: (0, 15]
        return diff > 0 && diff <= 15;
      });

      if (matching.length === 0) {
        // Silent: DO NOT send any push when no routine matches!
        return;
      }

      for (const routine of matching) {
        const startMin = parseHHmm(routine.startTime);
        const minutesUntil = startMin - local.nowMinutes;

        const res = await sendWebPush(
          record.subscription,
          {
            type: 'ROUTINE_REMINDER',
            title: routine.title,
            startTime: routine.startTime,
            minutesUntil,
          },
          vapid,
          900
        );

        if (res.gone) {
          await env.KALA_KV.delete(key);
          break;
        }
      }
    })
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env) });
    }

    const url = new URL(request.url);

    // Health check + optional VAPID public key discovery
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return jsonResponse(
        {
          ok: true,
          service: 'kala-push-worker',
          vapidPublicKey: env.VAPID_PUBLIC_KEY || null,
        },
        env
      );
    }

    if (request.method === 'POST' && url.pathname === '/api/push/subscribe') {
      try {
        const body = (await request.json()) as Record<string, unknown>;
        const deviceId =
          typeof body.deviceId === 'string' && body.deviceId.trim().length >= 8
            ? body.deviceId.trim().slice(0, 64)
            : '';
        const subscription = sanitizeSubscription(body.subscription);

        if (!deviceId || !subscription) {
          return jsonResponse(
            { ok: false, error: 'deviceId atau PushSubscription tidak valid.' },
            env,
            400
          );
        }

        const routines = sanitizeThinRoutines(body.routines);
        const timezoneOffset = sanitizeTimezoneOffset(body.timezoneOffset);

        const record: DevicePushRecord = {
          deviceId,
          subscription,
          timezoneOffset,
          routines,
          updatedAt: new Date().toISOString(),
        };

        await env.KALA_KV.put(`${DEVICE_PREFIX}${deviceId}`, JSON.stringify(record));
        return jsonResponse(
          { ok: true, syncedRoutines: routines.length },
          env
        );
      } catch {
        return jsonResponse({ ok: false, error: 'Body JSON tidak valid.' }, env, 400);
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/push/sync-routines') {
      try {
        const body = (await request.json()) as Record<string, unknown>;
        const deviceId =
          typeof body.deviceId === 'string' ? body.deviceId.trim().slice(0, 64) : '';
        if (!deviceId) {
          return jsonResponse({ ok: false, error: 'deviceId wajib diisi.' }, env, 400);
        }

        const key = `${DEVICE_PREFIX}${deviceId}`;
        const existing = await env.KALA_KV.get<DevicePushRecord>(key, 'json');
        const fallbackSubscription = sanitizeSubscription(body.subscription);
        const subscription = existing?.subscription ?? fallbackSubscription;

        if (!subscription) {
          return jsonResponse(
            { ok: false, error: 'Perangkat belum terdaftar untuk notifikasi.' },
            env,
            404
          );
        }

        const routines = sanitizeThinRoutines(body.routines);
        const timezoneOffset =
          body.timezoneOffset !== undefined
            ? sanitizeTimezoneOffset(body.timezoneOffset)
            : existing?.timezoneOffset ?? 7;

        const updated: DevicePushRecord = {
          deviceId,
          subscription,
          timezoneOffset,
          routines,
          updatedAt: new Date().toISOString(),
        };

        await env.KALA_KV.put(key, JSON.stringify(updated));
        return jsonResponse({ ok: true, syncedRoutines: routines.length }, env);
      } catch {
        return jsonResponse({ ok: false, error: 'Body JSON tidak valid.' }, env, 400);
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/push/unsubscribe') {
      try {
        const body = (await request.json()) as Record<string, unknown>;
        const deviceId =
          typeof body.deviceId === 'string' ? body.deviceId.trim().slice(0, 64) : '';
        if (deviceId) {
          await env.KALA_KV.delete(`${DEVICE_PREFIX}${deviceId}`);
        }
        return jsonResponse({ ok: true }, env);
      } catch {
        return jsonResponse({ ok: false, error: 'Body JSON tidak valid.' }, env, 400);
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/push/test') {
      try {
        const body = (await request.json()) as Record<string, unknown>;
        const deviceId =
          typeof body.deviceId === 'string' ? body.deviceId.trim().slice(0, 64) : '';
        const mode = body.mode === 'routine' ? 'routine' : 'morning';

        if (!deviceId) {
          return jsonResponse({ ok: false, error: 'deviceId wajib diisi.' }, env, 400);
        }

        const key = `${DEVICE_PREFIX}${deviceId}`;
        const existing = await env.KALA_KV.get<DevicePushRecord>(key, 'json');
        const fallbackSubscription = sanitizeSubscription(body.subscription);

        // Self-heal if Cloudflare KV has not propagated yet or record was pruned
        let activeRecord: DevicePushRecord | null = existing;
        if (!activeRecord && fallbackSubscription) {
          activeRecord = {
            deviceId,
            subscription: fallbackSubscription,
            timezoneOffset: sanitizeTimezoneOffset(body.timezoneOffset),
            routines: sanitizeThinRoutines(body.routines),
            updatedAt: new Date().toISOString(),
          };
          await env.KALA_KV.put(key, JSON.stringify(activeRecord));
        }

        if (!activeRecord) {
          return jsonResponse(
            {
              ok: false,
              error:
                'Perangkat belum terdaftar di server push. Nonaktifkan lalu aktifkan ulang notifikasi.',
            },
            env,
            404
          );
        }

        const vapid = getVapidConfig(env);
        const payload =
          mode === 'routine'
            ? {
                type: 'ROUTINE_REMINDER',
                title: activeRecord.routines[0]?.title || 'Contoh Jadwal Rutin',
                startTime: activeRecord.routines[0]?.startTime || '13:00',
                minutesUntil: 15,
              }
            : { type: 'MORNING_PING', isTest: true };

        const result = await sendWebPush(activeRecord.subscription, payload, vapid, 300);
        if (result.gone) {
          await env.KALA_KV.delete(key);
          return jsonResponse(
            {
              ok: false,
              error: `Subscription kedaluwarsa (${result.status}). Nonaktifkan lalu aktifkan ulang notifikasi.`,
            },
            env,
            410
          );
        }

        if (!result.ok) {
          return jsonResponse(
            {
              ok: false,
              error: `Push service menolak (${result.status}): ${result.errorText || 'unknown error'}`,
            },
            env,
            502
          );
        }

        return jsonResponse({ ok: true, status: result.status }, env);
      } catch (err) {
        return jsonResponse(
          { ok: false, error: err instanceof Error ? err.message : 'Gagal mengirim test push.' },
          env,
          500
        );
      }
    }

    return jsonResponse({ ok: false, error: 'Endpoint tidak ditemukan.' }, env, 404);
  },

  async scheduled(
    controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext
  ): Promise<void> {
    if (controller.cron === '0 0 * * *') {
      ctx.waitUntil(runMorningPingJob(env));
    } else {
      ctx.waitUntil(runRoutineReminderJob(env, controller.scheduledTime));
    }
  },
};
