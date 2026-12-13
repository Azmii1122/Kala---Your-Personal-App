import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Repeat } from 'lucide-react';
import { db, type PriorityItem, type RecurringSchedule } from '../db';
import {
  DAYS_SHORT_ID,
  WEEK_ORDER_MON_SUN,
  formatIndonesianHeaderDate,
  formatMonthYear,
  getDayOfWeekFromDateString,
  getMonthCalendarGrid,
  getPriorityUrgencyInfo,
  getTodayDateString,
  parseLocalDate,
} from '../utils/date';

interface CalendarViewProps {
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  onEditSchedule: (schedule: RecurringSchedule) => void;
  onEditPriority: (priority: PriorityItem) => void;
}

function getHeatmapBackground(density: number): string {
  if (density <= 0) return 'transparent';
  if (density <= 2) return 'rgba(var(--kala-accent-rgb), 0.20)';
  if (density <= 4) return 'rgba(var(--kala-accent-rgb), 0.45)';
  return 'rgba(var(--kala-accent-rgb), 0.78)';
}

export function CalendarView({
  selectedDate,
  onSelectDate,
  onEditSchedule,
  onEditPriority,
}: CalendarViewProps) {
  const todayStr = getTodayDateString();
  const initialDate = parseLocalDate(selectedDate);
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth());

  const allSchedules = useLiveQuery(() => db.recurring_schedules.toArray(), []);
  const allPriorities = useLiveQuery(() => db.priorities.toArray(), []);

  const cells = useMemo(
    () => getMonthCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const schedulesByDow = useMemo(() => {
    const map = new Map<number, RecurringSchedule[]>();
    if (!allSchedules) return map;
    for (const s of allSchedules) {
      const list = map.get(s.dayOfWeek) ?? [];
      list.push(s);
      map.set(s.dayOfWeek, list);
    }
    return map;
  }, [allSchedules]);

  const prioritiesByDate = useMemo(() => {
    const map = new Map<string, PriorityItem[]>();
    if (!allPriorities) return map;
    for (const p of allPriorities) {
      const list = map.get(p.dueDate) ?? [];
      list.push(p);
      map.set(p.dueDate, list);
    }
    return map;
  }, [allPriorities]);

  const selectedDaySchedules = useMemo(() => {
    const dow = getDayOfWeekFromDateString(selectedDate);
    const list = schedulesByDow.get(dow) ?? [];
    return list
      .filter((s) => !s.skippedDates.includes(selectedDate))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [schedulesByDow, selectedDate]);

  const selectedDayPriorities = useMemo(() => {
    const list = prioritiesByDate.get(selectedDate) ?? [];
    return [...list].sort((a, b) => {
      const timeA = a.dueTime ?? '99:99';
      const timeB = b.dueTime ?? '99:99';
      return timeA.localeCompare(timeB);
    });
  }, [prioritiesByDate, selectedDate]);

  const totalSelectedItems =
    selectedDaySchedules.length + selectedDayPriorities.length;

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="pb-28">
      {/* Month / Year Header */}
      <header className="safe-top px-4 pb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={handlePrevMonth}
          aria-label="Bulan sebelumnya"
          className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-xl text-[var(--kala-muted)] active:text-[var(--kala-text)] active:bg-[var(--kala-surface)]"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <h1 className="text-[24px] font-bold tracking-tight text-[var(--kala-text)]">
          {formatMonthYear(viewYear, viewMonth)}
        </h1>

        <button
          type="button"
          onClick={handleNextMonth}
          aria-label="Bulan berikutnya"
          className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-[var(--kala-muted)] active:text-[var(--kala-text)] active:bg-[var(--kala-surface)]"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </header>

      {/* Monthly Density Heatmap Card */}
      <section className="px-4 mb-6" aria-label="Kalender Kepadatan Bulanan">
        <div className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-3">
          {/* Weekday labels (Mon - Sun) */}
          <div className="grid grid-cols-7 gap-1 mb-2">
            {WEEK_ORDER_MON_SUN.map((dow) => (
              <div
                key={dow}
                className="text-center text-xs font-medium text-[var(--kala-muted)] py-1"
              >
                {DAYS_SHORT_ID[dow]}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell) => {
              const activeRecurringCount = (
                schedulesByDow.get(cell.dayOfWeek) ?? []
              ).filter((s) => !s.skippedDates.includes(cell.dateStr)).length;

              const cellPriorities = prioritiesByDate.get(cell.dateStr) ?? [];
              const density = cell.isCurrentMonth
                ? activeRecurringCount + cellPriorities.length
                : 0;

              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === todayStr;

              let dotColor: string | null = null;
              if (cell.isCurrentMonth && cellPriorities.length > 0) {
                const urgency = getPriorityUrgencyInfo(cell.dateStr, null, todayStr);
                dotColor = urgency.isUrgent
                  ? 'var(--kala-urgent)'
                  : 'var(--kala-warning)';
              }

              const highDensityText = cell.isCurrentMonth && density >= 5;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => {
                    onSelectDate(cell.dateStr);
                    if (!cell.isCurrentMonth) {
                      const d = parseLocalDate(cell.dateStr);
                      setViewYear(d.getFullYear());
                      setViewMonth(d.getMonth());
                    }
                  }}
                  aria-label={`Tanggal ${cell.dateStr}, ${density} item`}
                  aria-pressed={isSelected}
                  style={{
                    backgroundColor: getHeatmapBackground(density),
                    border: isSelected
                      ? '1.5px solid var(--kala-text)'
                      : isToday
                        ? '1px solid var(--kala-accent)'
                        : '1px solid transparent',
                  }}
                  className="min-h-[44px] rounded-xl flex flex-col items-center justify-center relative transition-colors"
                >
                  <span
                    className={`text-sm tabular-nums leading-none ${
                      !cell.isCurrentMonth
                        ? 'text-[var(--kala-muted)] opacity-55 font-normal'
                        : highDensityText
                          ? 'text-[var(--kala-accent-fg)] font-bold'
                          : 'text-[var(--kala-text)] font-semibold'
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  <span
                    className="w-1.5 h-1.5 rounded-full mt-1"
                    style={{ backgroundColor: dotColor ?? 'transparent' }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Selected Date Combined Agenda List */}
      <section className="px-4" aria-labelledby="selected-date-heading">
        <h2
          id="selected-date-heading"
          className="text-[18px] font-bold text-[var(--kala-text)] mb-3 tabular-nums"
        >
          {formatIndonesianHeaderDate(selectedDate)} — {totalSelectedItems} Item
        </h2>

        {totalSelectedItems === 0 ? (
          <div className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-5 text-center">
            <p className="text-sm font-semibold text-[var(--kala-text)]">
              Tidak ada agenda pada tanggal ini
            </p>
            <p className="text-xs text-[var(--kala-muted)] mt-1">
              Ketuk tanggal lain atau tekan tombol + di tengah untuk menambahkan item baru.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Recurring Schedules */}
            {selectedDaySchedules.map((schedule) => (
              <button
                key={`cal-sched-${schedule.id}`}
                type="button"
                onClick={() => onEditSchedule(schedule)}
                className="w-full text-left bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 active:border-[var(--kala-accent)]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--kala-muted)]">
                    <span>Jadwal Rutin</span>
                    <Repeat className="w-3.5 h-3.5 text-[var(--kala-accent)]" />
                  </div>
                  <p className="text-[16px] font-semibold text-[var(--kala-text)] mt-1 truncate">
                    {schedule.title}
                  </p>
                  {schedule.location && (
                    <p className="text-xs text-[var(--kala-muted)] mt-0.5 truncate">
                      {schedule.location}
                    </p>
                  )}
                </div>
                <span className="text-sm text-[var(--kala-muted)] tabular-nums shrink-0">
                  {schedule.startTime} - {schedule.endTime}
                </span>
              </button>
            ))}

            {/* Priorities */}
            {selectedDayPriorities.map((item) => {
              const urgency = getPriorityUrgencyInfo(
                item.dueDate,
                item.dueTime,
                todayStr
              );

              return (
                <button
                  key={`cal-prio-${item.id}`}
                  type="button"
                  onClick={() => onEditPriority(item)}
                  className="w-full text-left bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl pl-5 pr-4 py-3.5 relative flex items-center justify-between gap-3 active:border-[var(--kala-accent)]"
                >
                  <div
                    className="w-[3px] absolute left-0 top-0 bottom-0 rounded-l-2xl"
                    style={{ backgroundColor: urgency.urgencyColor }}
                  />

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[var(--kala-muted)]">
                      <span>Prioritas</span>
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--kala-bg)] border border-[var(--kala-border)] text-[11px] font-medium text-[var(--kala-text)] tabular-nums">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: urgency.urgencyColor }}
                        />
                        {urgency.badgeLabel}
                      </span>
                    </div>
                    <p className="text-[16px] font-semibold text-[var(--kala-text)] mt-1 truncate">
                      {item.title}
                    </p>
                    {item.dueTime && (
                      <p className="text-xs text-[var(--kala-muted)] mt-0.5 tabular-nums">
                        Batas waktu {item.dueTime}
                      </p>
                    )}
                  </div>

                  <span className="text-sm font-medium text-[var(--kala-accent)] tabular-nums shrink-0">
                    {item.type === 'task' ? `${item.progress}%` : 'Catatan'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
