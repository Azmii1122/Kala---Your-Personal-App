import {
  db,
  type ActivityLog,
  type CourseAbsence,
  type DailyVibe,
  type RecurringSchedule,
  getScheduleCategory,
} from '../db';
import { addDaysToLocalDate, getTodayDateString } from './date';

export interface ChillStreakSummary {
  currentStreak: number;
  todayActive: boolean;
  todayFrozen: boolean;
  freezeUsedThisWeek: boolean;
  todayVibe?: DailyVibe;
}

export const VIBE_META: Record<
  DailyVibe,
  { label: string; emoji: string; encouragement: string }
> = {
  chill: {
    label: 'Santai',
    emoji: '🌿',
    encouragement: 'Ritme tenang tetap bikin progres jalan terus.',
  },
  focus: {
    label: 'Fokus',
    emoji: '⚡',
    encouragement: 'Energi bagus! Bereskan prioritas utama dulu.',
  },
  tired: {
    label: 'Lelah',
    emoji: '🌙',
    encouragement: 'Pelan-pelan aja, cukup selesaikan 1 hal terpenting hari ini.',
  },
};

/**
 * Records a productive micro-action for today (updating task progress, completing task, or checking note).
 */
export async function recordDailyActivity(dateStr: string = getTodayDateString()): Promise<void> {
  const existing = await db.activity_logs.get(dateStr);
  await db.activity_logs.put({
    date: dateStr,
    completedCount: (existing?.completedCount ?? 0) + 1,
    vibe: existing?.vibe,
    isFreezeDay: existing?.isFreezeDay,
  });
}

export async function setTodayVibe(
  vibe: DailyVibe,
  dateStr: string = getTodayDateString()
): Promise<void> {
  const existing = await db.activity_logs.get(dateStr);
  await db.activity_logs.put({
    date: dateStr,
    completedCount: existing?.completedCount ?? 0,
    vibe,
    isFreezeDay: existing?.isFreezeDay,
  });
}

/**
 * Activates a "Rest Day / Freeze" for today so the user's streak stays safe without stress.
 */
export async function activateTodayFreeze(
  dateStr: string = getTodayDateString()
): Promise<void> {
  const existing = await db.activity_logs.get(dateStr);
  await db.activity_logs.put({
    date: dateStr,
    completedCount: existing?.completedCount ?? 0,
    vibe: existing?.vibe ?? 'chill',
    isFreezeDay: true,
  });
}

/**
 * Computes the user's Chill Streak from local activity_logs.
 * Counts consecutive days where completedCount > 0 OR isFreezeDay === true.
 */
export function computeChillStreak(
  logs: ActivityLog[],
  todayStr: string = getTodayDateString()
): ChillStreakSummary {
  const map = new Map<string, ActivityLog>();
  for (const log of logs) {
    map.set(log.date, log);
  }

  const todayLog = map.get(todayStr);
  const todayActive = (todayLog?.completedCount ?? 0) > 0;
  const todayFrozen = todayLog?.isFreezeDay === true;

  // Check if freeze was already used in the last 7 days (rolling 7-day window)
  let freezeUsedThisWeek = false;
  for (let i = 0; i < 7; i++) {
    const d = addDaysToLocalDate(todayStr, -i);
    if (map.get(d)?.isFreezeDay) {
      freezeUsedThisWeek = true;
      break;
    }
  }

  // Count consecutive days starting from today (or yesterday if today hasn't had activity yet)
  let streak = 0;
  const startOffset = todayActive || todayFrozen ? 0 : -1;

  for (let i = startOffset; i >= -365; i--) {
    const d = addDaysToLocalDate(todayStr, i);
    const entry = map.get(d);
    if (entry && (entry.completedCount > 0 || entry.isFreezeDay)) {
      streak++;
    } else {
      break;
    }
  }

  return {
    currentStreak: streak,
    todayActive,
    todayFrozen,
    freezeUsedThisWeek,
    todayVibe: todayLog?.vibe,
  };
}

export interface CourseAbsenceStatus {
  used: number;
  max: number;
  remaining: number;
  totalRecorded: number;
  level: 'safe' | 'warning' | 'danger';
  label: string;
}

export function getCourseAbsenceStatus(
  schedule: RecurringSchedule,
  allAbsences: CourseAbsence[]
): CourseAbsenceStatus {
  const max = Math.max(1, schedule.maxAbsences ?? 3);
  const mine = allAbsences.filter((a) => a.scheduleId === schedule.id);
  const used = mine.filter((a) => a.countsTowardLimit).length;
  const remaining = Math.max(0, max - used);

  let level: 'safe' | 'warning' | 'danger';
  let label: string;

  if (used >= max) {
    level = 'danger';
    label = 'Batas tercapai';
  } else if (remaining === 1) {
    level = 'warning';
    label = 'Sisa 1 jatah';
  } else {
    level = 'safe';
    label = `Sisa ${remaining} jatah`;
  }

  return {
    used,
    max,
    remaining,
    totalRecorded: mine.length,
    level,
    label,
  };
}

export function getMostCriticalCourse(
  schedules: RecurringSchedule[],
  absences: CourseAbsence[]
): { schedule: RecurringSchedule; status: CourseAbsenceStatus } | null {
  const courses = schedules.filter((s) => getScheduleCategory(s) === 'course');
  if (courses.length === 0) return null;

  const ranked = courses
    .map((schedule) => ({
      schedule,
      status: getCourseAbsenceStatus(schedule, absences),
    }))
    .sort((a, b) => {
      if (a.status.remaining !== b.status.remaining) {
        return a.status.remaining - b.status.remaining;
      }
      return b.status.used - a.status.used;
    });

  return ranked[0] ?? null;
}
