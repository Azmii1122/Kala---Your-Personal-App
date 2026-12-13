import { db } from '../db';
import {
  getPriorityUrgencyInfo,
  getTodayDateString,
} from './date';

export interface MorningBriefingNotification {
  title: string;
  body: string;
}

/**
 * Reads local IndexedDB (priorities, recurring_schedules, user_name) and builds
 * a concise Morning Briefing (max 3 lines) safe for iOS Lock Screen notifications.
 * ALWAYS returns a non-empty message so iOS Safari never treats a push as silent.
 */
export async function buildMorningBriefingFromIndexedDB(
  now: Date = new Date()
): Promise<MorningBriefingNotification> {
  const todayStr = getTodayDateString(now);
  const todayDow = now.getDay();

  const [priorities, schedules, nameEntry] = await Promise.all([
    db.priorities.toArray(),
    db.recurring_schedules.where('dayOfWeek').equals(todayDow).toArray(),
    db.settings.get('user_name'),
  ]);

  const userName =
    typeof nameEntry?.value === 'string' ? nameEntry.value.trim() : '';
  const title = userName
    ? `Selamat Pagi, ${userName}`
    : 'Morning Briefing Kala';

  const todaySchedules = schedules
    .filter((s) => !s.skippedDates.includes(todayStr))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const sortedPriorities = [...priorities].sort((a, b) => {
    const d = a.dueDate.localeCompare(b.dueDate);
    if (d !== 0) return d;
    return (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99');
  });

  const urgentPriorities = sortedPriorities.filter(
    (p) => getPriorityUrgencyInfo(p.dueDate, p.dueTime, todayStr).isUrgent
  );

  const lines: string[] = [];

  if (urgentPriorities.length === 0 && todaySchedules.length === 0) {
    if (sortedPriorities.length > 0) {
      const next = sortedPriorities[0];
      const info = getPriorityUrgencyInfo(next.dueDate, next.dueTime, todayStr);
      lines.push('Tidak ada deadline mendesak hari ini.');
      lines.push(`Prioritas terdekat: ${next.title} (${info.badgeLabel})`);
    } else {
      lines.push('Tidak ada deadline mendesak atau agenda hari ini.');
    }
  } else {
    const summaryParts: string[] = [];
    if (urgentPriorities.length > 0) {
      summaryParts.push(`${urgentPriorities.length} prioritas mendesak`);
    }
    if (todaySchedules.length > 0) {
      summaryParts.push(`${todaySchedules.length} agenda hari ini`);
    }
    lines.push(`Cek hari ini: ${summaryParts.join(' & ')}.`);

    if (sortedPriorities.length > 0) {
      const top = sortedPriorities[0];
      const info = getPriorityUrgencyInfo(top.dueDate, top.dueTime, todayStr);
      lines.push(`Terdekat: ${top.title} (${info.badgeLabel})`);
    }

    if (todaySchedules.length > 0 && lines.length < 3) {
      const first = todaySchedules[0];
      lines.push(`Agenda awal: ${first.title} (${first.startTime})`);
    }
  }

  return {
    title,
    body: lines.slice(0, 3).join('\n'),
  };
}
