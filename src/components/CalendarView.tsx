import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, ChevronLeft, ChevronRight, Repeat } from 'lucide-react';
import {
  db,
  getScheduleCategory,
  type PriorityItem,
  type RecurringSchedule,
} from '../db';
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
    <div className="pb-32 md:pb-12">
      {/* Month / Year Header */}
      <header className="safe-top px-4 md:px-6 pb-4 flex items-center justify-between max-w-[640px] lg:max-w-none">
        <button
          type="button"
          onClick={handlePrevMonth}
          aria-label="Bulan sebelumnya"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl kala-pill text-[var(--kala-muted)] active:text-[var(--kala-text)]"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <h1 className="text-[24px] font-extrabold tracking-tight text-[var(--kala-text)]">
          {formatMonthYear(viewYear, viewMonth)}
        </h1>

        <button
          type="button"
          onClick={handleNextMonth}
          aria-label="Bulan berikutnya"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-2xl kala-pill text-[var(--kala-muted)] active:text-[var(--kala-text)]"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </header>

      {/* Responsive Grid: Stacked on Mobile, Side-by-Side on Desktop/iPad */}
      <div className="px-4 md:px-6 lg:grid lg:grid-cols-12 lg:gap-6 items-start">
        {/* Monthly Density Heatmap Card */}
        <section
          className="mb-6 lg:mb-0 lg:col-span-7"
          aria-label="Kalender Kepadatan Bulanan"
        >
          <div className="kala-card rounded-[22px] p-3.5">
            <div className="grid grid-cols-7 gap-1 mb-2">
              {WEEK_ORDER_MON_SUN.map((dow) => (
                <div
                  key={dow}
                  className="text-center text-xs font-semibold text-[var(--kala-muted)] py-1"
                >
                  {DAYS_SHORT_ID[dow]}
                </div>
              ))}
            </div>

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
                    className="min-h-[46px] md:min-h-[54px] rounded-xl flex flex-col items-center justify-center relative transition-colors"
                  >
                    <span
                      className={`text-sm tabular-nums leading-none ${
                        !cell.isCurrentMonth
                          ? 'text-[var(--kala-muted)] opacity-50 font-normal'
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
        <section
          className="lg:col-span-5"
          aria-labelledby="selected-date-heading"
        >
          <h2
            id="selected-date-heading"
            className="text-[18px] font-bold text-[var(--kala-text)] mb-3 tabular-nums"
          >
            {formatIndonesianHeaderDate(selectedDate)} — {totalSelectedItems} Item
          </h2>

          {totalSelectedItems === 0 ? (
            <div className="kala-card rounded-[20px] p-5 text-center">
              <p className="text-sm font-bold text-[var(--kala-text)]">
                Tidak ada agenda pada tanggal ini
              </p>
              <p className="text-xs text-[var(--kala-muted)] mt-1">
                Ketuk tanggal lain atau tekan tombol + untuk menambahkan item baru.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedDaySchedules.map((schedule) => {
                const isCourse = getScheduleCategory(schedule) === 'course';
                return (
                  <button
                    key={`cal-sched-${schedule.id}`}
                    type="button"
                    onClick={() => onEditSchedule(schedule)}
                    className="w-full text-left kala-card rounded-[18px] px-4 py-3.5 flex items-center justify-between gap-3 active:scale-[0.99] transition-transform"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs text-[var(--kala-muted)]">
                        {isCourse ? (
                          <>
                            <BookOpen className="w-3.5 h-3.5 text-[var(--kala-accent)]" />
                            <span>Mata Kuliah</span>
                          </>
                        ) : (
                          <>
                            <Repeat className="w-3.5 h-3.5 text-[var(--kala-accent)]" />
                            <span>Rutinitas</span>
                          </>
                        )}
                      </div>
                      <p className="text-[15px] font-bold text-[var(--kala-text)] mt-1 truncate">
                        {schedule.title}
                      </p>
                      {schedule.location && (
                        <p className="text-xs text-[var(--kala-muted)] mt-0.5 truncate">
                          {schedule.location}
                        </p>
                      )}
                    </div>
                    <span className="text-xs font-bold text-[var(--kala-accent)] tabular-nums shrink-0">
                      {schedule.startTime} — {schedule.endTime}
                    </span>
                  </button>
                );
              })}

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
                    className="w-full text-left kala-card rounded-[18px] pl-5 pr-4 py-3.5 relative flex items-center justify-between gap-3 active:scale-[0.99] transition-transform"
                  >
                    <div
                      className="w-1 absolute left-0 top-3 bottom-3 rounded-r-full"
                      style={{ backgroundColor: urgency.urgencyColor }}
                    />

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[var(--kala-muted)]">
                        <span>Prioritas</span>
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full kala-recessed border border-[var(--kala-border)] text-[11px] font-semibold text-[var(--kala-text)] tabular-nums">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: urgency.urgencyColor }}
                          />
                          {urgency.badgeLabel}
                        </span>
                      </div>
                      <p className="text-[15px] font-bold text-[var(--kala-text)] mt-1 truncate">
                        {item.title}
                      </p>
                      {item.dueTime && (
                        <p className="text-xs text-[var(--kala-muted)] mt-0.5 tabular-nums">
                          Batas waktu {item.dueTime}
                        </p>
                      )}
                    </div>

                    <span className="text-xs font-bold text-[var(--kala-accent)] tabular-nums shrink-0">
                      {item.type === 'task' ? `${item.progress}%` : 'Catatan'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
