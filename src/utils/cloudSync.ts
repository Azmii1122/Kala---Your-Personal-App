import type { User } from '@supabase/supabase-js';
import {
  db,
  getScheduleCategory,
  type AbsenceReason,
  type ActivityLog,
  type CourseAbsence,
  type DailyVibe,
  type PriorityItem,
  type RecurringSchedule,
} from '../db';
import { supabase } from '../lib/supabase';
import { DEFAULT_THEME_ID, getThemeById, type ThemeId } from './themes';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudUserInfo {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
}

export function extractCloudUserInfo(user: User): CloudUserInfo {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    user.email?.split('@')[0] ||
    '';
  const avatarUrl =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    null;

  return {
    id: user.id,
    email: user.email || '',
    fullName,
    avatarUrl,
  };
}

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi pada aplikasi ini.');
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw new Error(error.message);
  }
}

export const SETTING_LAST_AUTH_USER_ID = 'last_auth_user_id';

export async function clearLocalUserCache(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.recurring_schedules,
      db.priorities,
      db.course_absences,
      db.activity_logs,
      db.settings,
    ],
    async () => {
      await db.recurring_schedules.clear();
      await db.priorities.clear();
      await db.course_absences.clear();
      await db.activity_logs.clear();
      await db.settings.delete('user_name');
      await db.settings.delete(SETTING_LAST_AUTH_USER_ID);
    }
  );
}

export async function signOutCloud(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
  // Clear local cache on sign-out so switching accounts on a shared device never leaks data
  await clearLocalUserCache();
}

interface CloudProfileRow {
  user_id: string;
  display_name: string;
  theme_id: string;
}

interface CloudScheduleRow {
  local_id: number;
  title: string;
  category: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  location: string | null;
  lecturer: string | null;
  sks: number | null;
  max_absences: number | null;
  skipped_dates: string[];
}

interface CloudPriorityRow {
  local_id: number;
  title: string;
  type: string;
  due_date: string;
  due_time: string | null;
  progress: number;
  is_completed: boolean;
}

interface CloudAbsenceRow {
  schedule_local_id: number;
  date: string;
  reason: string;
  counts_toward_limit: boolean;
  note: string | null;
}

interface CloudActivityRow {
  date: string;
  completed_count: number;
  vibe: string | null;
  is_freeze_day: boolean;
}

/**
 * Pulls all user data from Supabase and hydrates local IndexedDB atomically.
 * Returns { hadCloudData, profileName, profileThemeId }.
 */
export async function pullCloudToLocal(
  userInfo: CloudUserInfo
): Promise<{
  hadCloudData: boolean;
  profileName: string;
  profileThemeId: ThemeId;
}> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const [profileRes, schedulesRes, prioritiesRes, absencesRes, logsRes] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('user_id, display_name, theme_id')
        .eq('user_id', userInfo.id)
        .maybeSingle<CloudProfileRow>(),
      supabase
        .from('recurring_schedules')
        .select(
          'local_id, title, category, day_of_week, start_time, end_time, location, lecturer, sks, max_absences, skipped_dates'
        )
        .eq('user_id', userInfo.id)
        .returns<CloudScheduleRow[]>(),
      supabase
        .from('priorities')
        .select('local_id, title, type, due_date, due_time, progress, is_completed')
        .eq('user_id', userInfo.id)
        .returns<CloudPriorityRow[]>(),
      supabase
        .from('course_absences')
        .select('schedule_local_id, date, reason, counts_toward_limit, note')
        .eq('user_id', userInfo.id)
        .returns<CloudAbsenceRow[]>(),
      supabase
        .from('activity_logs')
        .select('date, completed_count, vibe, is_freeze_day')
        .eq('user_id', userInfo.id)
        .returns<CloudActivityRow[]>(),
    ]);

  if (profileRes.error) throw new Error(profileRes.error.message);
  if (schedulesRes.error) throw new Error(schedulesRes.error.message);
  if (prioritiesRes.error) throw new Error(prioritiesRes.error.message);
  if (absencesRes.error) throw new Error(absencesRes.error.message);
  if (logsRes.error) throw new Error(logsRes.error.message);

  const cloudSchedules = schedulesRes.data ?? [];
  const cloudPriorities = prioritiesRes.data ?? [];
  const cloudAbsences = absencesRes.data ?? [];
  const cloudLogs = logsRes.data ?? [];
  const cloudProfile = profileRes.data;

  const hadCloudData =
    Boolean(cloudProfile) ||
    cloudSchedules.length > 0 ||
    cloudPriorities.length > 0 ||
    cloudAbsences.length > 0 ||
    cloudLogs.length > 0;

  const resolvedName =
    cloudProfile?.display_name?.trim() || userInfo.fullName || '';
  const resolvedThemeId = cloudProfile?.theme_id
    ? getThemeById(cloudProfile.theme_id).id
    : DEFAULT_THEME_ID;

  if (!hadCloudData) {
    return {
      hadCloudData: false,
      profileName: resolvedName,
      profileThemeId: resolvedThemeId,
    };
  }

  const localSchedules: RecurringSchedule[] = cloudSchedules.map((row) => ({
    id: row.local_id,
    title: row.title,
    category: row.category === 'course' ? 'course' : 'routine',
    dayOfWeek: row.day_of_week,
    startTime: row.start_time,
    endTime: row.end_time,
    location: row.location ?? undefined,
    lecturer: row.lecturer ?? undefined,
    sks: row.sks ?? undefined,
    maxAbsences: row.max_absences ?? undefined,
    skippedDates: Array.isArray(row.skipped_dates) ? row.skipped_dates : [],
  }));

  const localPriorities: PriorityItem[] = cloudPriorities.map((row) => ({
    id: row.local_id,
    title: row.title,
    type: row.type === 'note' ? 'note' : 'task',
    dueDate: row.due_date,
    dueTime: row.due_time,
    progress: row.progress,
    isCompleted: row.is_completed,
  }));

  const localAbsences: Omit<CourseAbsence, 'id'>[] = cloudAbsences.map((row) => ({
    scheduleId: row.schedule_local_id,
    date: row.date,
    reason:
      row.reason === 'izin' || row.reason === 'sakit'
        ? (row.reason as AbsenceReason)
        : 'alfa',
    countsTowardLimit: row.counts_toward_limit,
    note: row.note ?? undefined,
  }));

  const localLogs: ActivityLog[] = cloudLogs.map((row) => ({
    date: row.date,
    completedCount: row.completed_count,
    vibe:
      row.vibe === 'chill' || row.vibe === 'focus' || row.vibe === 'tired'
        ? (row.vibe as DailyVibe)
        : undefined,
    isFreezeDay: row.is_freeze_day,
  }));

  await db.transaction(
    'rw',
    [
      db.recurring_schedules,
      db.priorities,
      db.course_absences,
      db.activity_logs,
      db.settings,
    ],
    async () => {
      await db.recurring_schedules.clear();
      await db.priorities.clear();
      await db.course_absences.clear();
      await db.activity_logs.clear();

      if (localSchedules.length > 0) {
        await db.recurring_schedules.bulkPut(localSchedules);
      }
      if (localPriorities.length > 0) {
        await db.priorities.bulkPut(localPriorities);
      }
      if (localAbsences.length > 0) {
        await db.course_absences.bulkAdd(localAbsences);
      }
      if (localLogs.length > 0) {
        await db.activity_logs.bulkPut(localLogs);
      }

      if (resolvedName) {
        await db.settings.put({ key: 'user_name', value: resolvedName });
      }
      await db.settings.put({ key: 'theme_id', value: resolvedThemeId });
    }
  );

  return {
    hadCloudData: true,
    profileName: resolvedName,
    profileThemeId: resolvedThemeId,
  };
}

/**
 * Pushes current local IndexedDB state to Supabase for the authenticated user.
 * Uses (user_id, local_id) upsert + stale-row cleanup for atomic-feeling idempotency.
 */
export async function pushLocalToCloud(
  userInfo: CloudUserInfo
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }

  const [schedules, priorities, absences, logs, nameEntry, themeEntry] =
    await Promise.all([
      db.recurring_schedules.toArray(),
      db.priorities.toArray(),
      db.course_absences.toArray(),
      db.activity_logs.toArray(),
      db.settings.get('user_name'),
      db.settings.get('theme_id'),
    ]);

  const displayName =
    typeof nameEntry?.value === 'string' && nameEntry.value.trim()
      ? nameEntry.value.trim()
      : userInfo.fullName;
  const themeId = getThemeById(themeEntry?.value).id;
  const nowIso = new Date().toISOString();

  // 1. Upsert Profile
  const profileRes = await supabase.from('profiles').upsert(
    {
      user_id: userInfo.id,
      display_name: displayName,
      theme_id: themeId,
      updated_at: nowIso,
    },
    { onConflict: 'user_id' }
  );
  if (profileRes.error) throw new Error(profileRes.error.message);

  // 2. Sync Recurring Schedules
  const validSchedules = schedules.filter(
    (s): s is RecurringSchedule & { id: number } => typeof s.id === 'number'
  );
  const activeScheduleLocalIds = new Set(validSchedules.map((s) => s.id));

  if (validSchedules.length > 0) {
    const scheduleRows = validSchedules.map((s) => ({
      user_id: userInfo.id,
      local_id: s.id,
      title: s.title,
      category: getScheduleCategory(s),
      day_of_week: s.dayOfWeek,
      start_time: s.startTime,
      end_time: s.endTime,
      location: s.location ?? null,
      lecturer: s.lecturer ?? null,
      sks: s.sks ?? null,
      max_absences: s.maxAbsences ?? null,
      skipped_dates: s.skippedDates,
      updated_at: nowIso,
    }));

    const upRes = await supabase
      .from('recurring_schedules')
      .upsert(scheduleRows, { onConflict: 'user_id,local_id' });
    if (upRes.error) throw new Error(upRes.error.message);
  }

  // Delete cloud schedules removed locally
  const existingCloudScheds = await supabase
    .from('recurring_schedules')
    .select('local_id')
    .eq('user_id', userInfo.id);
  if (existingCloudScheds.error) throw new Error(existingCloudScheds.error.message);
  const staleSchedIds = (existingCloudScheds.data ?? [])
    .map((r) => r.local_id as number)
    .filter((id) => !activeScheduleLocalIds.has(id));
  if (staleSchedIds.length > 0) {
    const delRes = await supabase
      .from('recurring_schedules')
      .delete()
      .eq('user_id', userInfo.id)
      .in('local_id', staleSchedIds);
    if (delRes.error) throw new Error(delRes.error.message);
  }

  // 3. Sync Priorities
  const validPriorities = priorities.filter(
    (p): p is PriorityItem & { id: number } => typeof p.id === 'number'
  );
  const activePriorityLocalIds = new Set(validPriorities.map((p) => p.id));

  if (validPriorities.length > 0) {
    const priorityRows = validPriorities.map((p) => ({
      user_id: userInfo.id,
      local_id: p.id,
      title: p.title,
      type: p.type,
      due_date: p.dueDate,
      due_time: p.dueTime,
      progress: p.progress,
      is_completed: p.isCompleted,
      updated_at: nowIso,
    }));

    const upRes = await supabase
      .from('priorities')
      .upsert(priorityRows, { onConflict: 'user_id,local_id' });
    if (upRes.error) throw new Error(upRes.error.message);
  }

  const existingCloudPrios = await supabase
    .from('priorities')
    .select('local_id')
    .eq('user_id', userInfo.id);
  if (existingCloudPrios.error) throw new Error(existingCloudPrios.error.message);
  const stalePrioIds = (existingCloudPrios.data ?? [])
    .map((r) => r.local_id as number)
    .filter((id) => !activePriorityLocalIds.has(id));
  if (stalePrioIds.length > 0) {
    const delRes = await supabase
      .from('priorities')
      .delete()
      .eq('user_id', userInfo.id)
      .in('local_id', stalePrioIds);
    if (delRes.error) throw new Error(delRes.error.message);
  }

  // 4. Sync Course Absences (only for existing schedules)
  const validAbsences = absences.filter((a) =>
    activeScheduleLocalIds.has(a.scheduleId)
  );
  const activeAbsenceKeys = new Set(
    validAbsences.map((a) => `${a.scheduleId}::${a.date}`)
  );

  if (validAbsences.length > 0) {
    const absenceRows = validAbsences.map((a) => ({
      user_id: userInfo.id,
      schedule_local_id: a.scheduleId,
      date: a.date,
      reason: a.reason,
      counts_toward_limit: a.countsTowardLimit,
      note: a.note ?? null,
    }));

    const upRes = await supabase
      .from('course_absences')
      .upsert(absenceRows, { onConflict: 'user_id,schedule_local_id,date' });
    if (upRes.error) throw new Error(upRes.error.message);
  }

  const existingCloudAbsences = await supabase
    .from('course_absences')
    .select('id, schedule_local_id, date')
    .eq('user_id', userInfo.id);
  if (existingCloudAbsences.error) throw new Error(existingCloudAbsences.error.message);
  const staleAbsenceRowIds = (existingCloudAbsences.data ?? [])
    .filter(
      (r) => !activeAbsenceKeys.has(`${r.schedule_local_id as number}::${r.date as string}`)
    )
    .map((r) => r.id as number);
  if (staleAbsenceRowIds.length > 0) {
    const delRes = await supabase
      .from('course_absences')
      .delete()
      .eq('user_id', userInfo.id)
      .in('id', staleAbsenceRowIds);
    if (delRes.error) throw new Error(delRes.error.message);
  }

  // 5. Sync Activity Logs (Chill Streak & Daily Vibe)
  if (logs.length > 0) {
    const logRows = logs.map((l) => ({
      user_id: userInfo.id,
      date: l.date,
      completed_count: l.completedCount,
      vibe: l.vibe ?? null,
      is_freeze_day: l.isFreezeDay === true,
      updated_at: nowIso,
    }));

    const upRes = await supabase
      .from('activity_logs')
      .upsert(logRows, { onConflict: 'user_id,date' });
    if (upRes.error) throw new Error(upRes.error.message);
  }
}
