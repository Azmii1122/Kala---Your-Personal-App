export const DAYS_FULL_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const DAYS_SHORT_ID = [
  'Min',
  'Sen',
  'Sel',
  'Rab',
  'Kam',
  'Jum',
  'Sab',
] as const;

/** Monday (1) through Sunday (0) ordering for weekly UI and calendar headers */
export const WEEK_ORDER_MON_SUN = [1, 2, 3, 4, 5, 6, 0] as const;

export const MONTHS_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const MONTHS_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Formats a Date object strictly in local device time as YYYY-MM-DD.
 * Uses local calendar fields to avoid UTC timezone shifts.
 */
export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function getTodayDateString(now: Date = new Date()): string {
  return toLocalDateString(now);
}

export function isValidLocalDateString(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidTimeString(value: string): boolean {
  return TIME_RE.test(value);
}

export function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDaysToLocalDate(dateStr: string, days: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + days);
  return toLocalDateString(dt);
}

export function getDayOfWeekFromDateString(dateStr: string): number {
  return parseLocalDate(dateStr).getDay();
}

export function getNextDateForDayOfWeek(
  targetDow: number,
  fromDateStr: string = getTodayDateString()
): string {
  const currentDow = getDayOfWeekFromDateString(fromDateStr);
  const delta = (targetDow - currentDow + 7) % 7;
  return addDaysToLocalDate(fromDateStr, delta);
}

/**
 * Computes exact whole-day difference (target - base) using parsed local calendar components.
 */
export function diffLocalDays(
  targetDateStr: string,
  baseDateStr: string = getTodayDateString()
): number {
  const [ty, tm, td] = targetDateStr.split('-').map(Number);
  const [by, bm, bd] = baseDateStr.split('-').map(Number);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  return Math.round((targetUtc - baseUtc) / 86_400_000);
}

export function isPastLocalDate(
  dateStr: string,
  todayStr: string = getTodayDateString()
): boolean {
  if (!isValidLocalDateString(dateStr)) return false;
  return diffLocalDays(dateStr, todayStr) < 0;
}

export function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

export function getCurrentTimeMinutes(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}

export function formatLocalTimeString(now: Date = new Date()): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function isValidTimeRange(startTime: string, endTime: string): boolean {
  if (!isValidTimeString(startTime) || !isValidTimeString(endTime)) return false;
  return parseTimeToMinutes(endTime) > parseTimeToMinutes(startTime);
}

/** Dynamic Indonesian greeting based on local hour of the day */
export function getTimeGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 4 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export type ScheduleLiveState = 'upcoming' | 'active' | 'past';

export interface ScheduleLiveStatus {
  state: ScheduleLiveState;
  label: string;
}

export function getScheduleLiveStatus(
  startTime: string,
  endTime: string,
  now: Date = new Date()
): ScheduleLiveStatus {
  const nowMin = getCurrentTimeMinutes(now);
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);

  if (nowMin >= endMin) {
    return { state: 'past', label: 'Selesai' };
  }
  if (nowMin >= startMin && nowMin < endMin) {
    return { state: 'active', label: 'Sedang berlangsung' };
  }

  const diff = startMin - nowMin;
  if (diff < 60) {
    return { state: 'upcoming', label: `${diff} menit lagi` };
  }
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  if (mins === 0) {
    return { state: 'upcoming', label: `${hours} jam lagi` };
  }
  return { state: 'upcoming', label: `${hours} jam ${mins} menit lagi` };
}

/** e.g. "Minggu, 13 Des" */
export function formatIndonesianHeaderDate(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  const dayName = DAYS_FULL_ID[dt.getDay()];
  const dayNum = dt.getDate();
  const monthShort = MONTHS_SHORT_ID[dt.getMonth()];
  return `${dayName}, ${dayNum} ${monthShort}`;
}

/** e.g. "13 Desember" */
export function formatIndonesianDayMonth(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  return `${dt.getDate()} ${MONTHS_FULL_ID[dt.getMonth()]}`;
}

/** e.g. "16 Des" */
export function formatIndonesianShortDate(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  return `${dt.getDate()} ${MONTHS_SHORT_ID[dt.getMonth()]}`;
}

/** e.g. "13 Des 2026" */
export function formatIndonesianMediumDate(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  return `${dt.getDate()} ${MONTHS_SHORT_ID[dt.getMonth()]} ${dt.getFullYear()}`;
}

/** e.g. "Desember 2026" */
export function formatMonthYear(year: number, monthIndex: number): string {
  return `${MONTHS_FULL_ID[monthIndex]} ${year}`;
}

export interface PriorityUrgencyInfo {
  diffDays: number;
  urgencyColor: string;
  badgeLabel: string;
  dateTimeDisplay: string;
  isUrgent: boolean;
}

export function getUrgencyColorVar(diffDays: number): string {
  if (diffDays <= 1) return 'var(--kala-urgent)';
  if (diffDays <= 3) return 'var(--kala-warning)';
  if (diffDays <= 7) return 'var(--kala-safe)';
  return 'var(--kala-border)';
}

/**
 * Formats natural Indonesian deadline labels (e.g. "Hari ini", "1 hari lagi", "3 hari lagi", "Lewat 1 hari").
 */
export function getPriorityUrgencyInfo(
  dueDate: string,
  dueTime: string | null,
  todayStr: string = getTodayDateString()
): PriorityUrgencyInfo {
  const diffDays = diffLocalDays(dueDate, todayStr);
  const urgencyColor = getUrgencyColorVar(diffDays);
  const shortDate = formatIndonesianShortDate(dueDate);

  let badgeLabel: string;
  if (diffDays < 0) {
    badgeLabel = `Lewat ${Math.abs(diffDays)} hari`;
  } else if (diffDays === 0) {
    badgeLabel = 'Hari ini';
  } else {
    badgeLabel = `${diffDays} hari lagi`;
  }

  const datePart = dueTime ? `${shortDate}, ${dueTime}` : shortDate;
  const dateTimeDisplay = `${datePart} • ${badgeLabel}`;

  return {
    diffDays,
    urgencyColor,
    badgeLabel,
    dateTimeDisplay,
    isUrgent: diffDays <= 1,
  };
}

export interface CalendarCell {
  dateStr: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  dayOfWeek: number;
}

/**
 * Generates a Mon–Sun monthly calendar grid for a given year and 0-based monthIndex.
 */
export function getMonthCalendarGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;
  const cells: CalendarCell[] = [];

  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - startOffset + 1;
    const dt = new Date(year, monthIndex, dayOffset);
    cells.push({
      dateStr: toLocalDateString(dt),
      dayNumber: dt.getDate(),
      isCurrentMonth: dt.getMonth() === monthIndex && dt.getFullYear() === year,
      dayOfWeek: dt.getDay(),
    });
  }

  return cells;
}
