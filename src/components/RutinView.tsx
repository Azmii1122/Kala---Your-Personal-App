import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarOff, Clock, MapPin, Pencil, Trash2, X } from 'lucide-react';
import { db, type RecurringSchedule } from '../db';
import {
  DAYS_FULL_ID,
  DAYS_SHORT_ID,
  WEEK_ORDER_MON_SUN,
  formatIndonesianMediumDate,
  getDayOfWeekFromDateString,
  getNextDateForDayOfWeek,
  getTodayDateString,
  isPastLocalDate,
  isValidLocalDateString,
} from '../utils/date';

interface RutinViewProps {
  onEditSchedule: (schedule: RecurringSchedule) => void;
  onAddScheduleForDay: (dayOfWeek: number) => void;
}

export function RutinView({
  onEditSchedule,
  onAddScheduleForDay,
}: RutinViewProps) {
  const todayStr = getTodayDateString();
  const [selectedDay, setSelectedDay] = useState<number>(() => new Date().getDay());
  const [skipPanelId, setSkipPanelId] = useState<number | null>(null);
  const [skipDateInput, setSkipDateInput] = useState<string>(() => todayStr);
  const [skipError, setSkipError] = useState<string | null>(null);

  const allSchedules = useLiveQuery(() => db.recurring_schedules.toArray(), []);

  const daysWithSchedules = useMemo(() => {
    const set = new Set<number>();
    if (!allSchedules) return set;
    for (const s of allSchedules) {
      set.add(s.dayOfWeek);
    }
    return set;
  }, [allSchedules]);

  const daySchedules = useMemo(() => {
    if (!allSchedules) return undefined;
    return allSchedules
      .filter((s) => s.dayOfWeek === selectedDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [allSchedules, selectedDay]);

  const handleAddSkipDate = async (schedule: RecurringSchedule) => {
    if (schedule.id === undefined) return;
    if (!isValidLocalDateString(skipDateInput)) {
      setSkipError('Pilih tanggal yang valid terlebih dahulu.');
      return;
    }

    if (isPastLocalDate(skipDateInput, todayStr)) {
      setSkipError('Tanggal yang sudah lewat tidak boleh dipilih.');
      return;
    }

    const pickedDow = getDayOfWeekFromDateString(skipDateInput);
    if (pickedDow !== schedule.dayOfWeek) {
      setSkipError(
        `Tanggal tersebut jatuh pada hari ${DAYS_FULL_ID[pickedDow]}, bukan ${DAYS_FULL_ID[schedule.dayOfWeek]}.`
      );
      return;
    }

    if (schedule.skippedDates.includes(skipDateInput)) {
      setSkipError('Tanggal ini sudah masuk daftar libur.');
      return;
    }

    const updated = [...schedule.skippedDates, skipDateInput].sort();
    await db.recurring_schedules.update(schedule.id, { skippedDates: updated });
    setSkipError(null);
  };

  const handleUnskipDate = async (schedule: RecurringSchedule, dateStr: string) => {
    if (schedule.id === undefined) return;
    const updated = schedule.skippedDates.filter((d) => d !== dateStr);
    await db.recurring_schedules.update(schedule.id, { skippedDates: updated });
  };

  const handleDelete = async (id?: number) => {
    if (id === undefined) return;
    await db.recurring_schedules.delete(id);
    if (skipPanelId === id) setSkipPanelId(null);
  };

  return (
    <div className="pb-28">
      {/* Header */}
      <header className="safe-top px-4 pb-4">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight text-[var(--kala-text)]">
          Jadwal Rutin
        </h1>
        <p className="text-sm text-[var(--kala-muted)] mt-1 tabular-nums">
          {DAYS_FULL_ID[selectedDay]} • {daySchedules?.length ?? 0} Jadwal
        </p>
      </header>

      {/* Horizontal 7-Day Pill Selector (Sen - Min) */}
      <div className="px-4 mb-5">
        <div className="grid grid-cols-7 gap-1.5">
          {WEEK_ORDER_MON_SUN.map((dow) => {
            const isSelected = selectedDay === dow;
            const hasSchedules = daysWithSchedules.has(dow);

            return (
              <button
                key={dow}
                type="button"
                onClick={() => {
                  setSelectedDay(dow);
                  setSkipPanelId(null);
                  setSkipError(null);
                }}
                className={`min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-1.5 border transition-colors ${
                  isSelected
                    ? 'bg-[var(--kala-accent)] border-[var(--kala-accent)] text-[var(--kala-accent-fg)]'
                    : 'bg-[var(--kala-surface)] border-[var(--kala-border)] text-[var(--kala-muted)] active:text-[var(--kala-text)]'
                }`}
              >
                <span className={`text-xs ${isSelected ? 'font-bold' : 'font-medium'}`}>
                  {DAYS_SHORT_ID[dow]}
                </span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    hasSchedules
                      ? isSelected
                        ? 'bg-[var(--kala-accent-fg)]'
                        : 'bg-[var(--kala-accent)]'
                      : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Chronological Schedule List */}
      <section className="px-4">
        {daySchedules === undefined ? (
          <div className="h-28 bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl" />
        ) : daySchedules.length === 0 ? (
          <div className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-6 text-center">
            <p className="text-sm font-semibold text-[var(--kala-text)]">
              Belum ada jadwal rutin hari {DAYS_FULL_ID[selectedDay]}
            </p>
            <p className="text-xs text-[var(--kala-muted)] mt-1">
              Tambahkan kelas, rapat, atau rutinitas mingguan di sini.
            </p>
            <button
              type="button"
              onClick={() => onAddScheduleForDay(selectedDay)}
              className="mt-4 min-h-[44px] px-5 rounded-full bg-[var(--kala-accent)] text-[var(--kala-accent-fg)] text-sm font-semibold active:opacity-85"
            >
              + Tambah Jadwal {DAYS_FULL_ID[selectedDay]}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {daySchedules.map((schedule) => {
              const isSkipOpen = skipPanelId === schedule.id;
              const sortedSkipped = [...schedule.skippedDates].sort();

              return (
                <div
                  key={schedule.id}
                  className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-medium text-[var(--kala-accent)] tabular-nums">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {schedule.startTime} - {schedule.endTime}
                        </span>
                      </div>
                      <h3 className="text-[17px] font-bold text-[var(--kala-text)] mt-1 leading-snug break-words">
                        {schedule.title}
                      </h3>
                      {schedule.location && (
                        <div className="flex items-center gap-1.5 mt-1 text-sm text-[var(--kala-muted)]">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{schedule.location}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center shrink-0 -mr-1.5 -mt-1.5">
                      <button
                        type="button"
                        aria-label={`Edit ${schedule.title}`}
                        onClick={() => onEditSchedule(schedule)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--kala-muted)] active:text-[var(--kala-accent)]"
                      >
                        <Pencil className="w-[18px] h-[18px]" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus ${schedule.title}`}
                        onClick={() => handleDelete(schedule.id)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--kala-muted)]"
                      >
                        <Trash2 className="w-[18px] h-[18px]" />
                      </button>
                    </div>
                  </div>

                  {/* Active Skipped Dates Chips */}
                  {sortedSkipped.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-[var(--kala-border)]">
                      <p className="text-[11px] font-medium text-[var(--kala-muted)] mb-2">
                        Tanggal diliburkan:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {sortedSkipped.map((dateStr) => (
                          <button
                            key={dateStr}
                            type="button"
                            onClick={() => handleUnskipDate(schedule, dateStr)}
                            className="min-h-[36px] pl-2.5 pr-2 rounded-lg bg-[var(--kala-bg)] border border-[var(--kala-border)] text-xs text-[var(--kala-text)] flex items-center gap-1.5"
                            title="Ketuk untuk membatalkan skip"
                          >
                            <span className="tabular-nums">
                              {formatIndonesianMediumDate(dateStr)}
                            </span>
                            <X className="w-3.5 h-3.5 text-[var(--kala-muted)]" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Skip Date Toggle & Inline Picker */}
                  <div className="mt-3 pt-2 border-t border-[var(--kala-border)]">
                    <button
                      type="button"
                      onClick={() => {
                        setSkipPanelId(isSkipOpen ? null : schedule.id ?? null);
                        setSkipError(null);
                        setSkipDateInput(getNextDateForDayOfWeek(schedule.dayOfWeek));
                      }}
                      className="min-h-[44px] w-full flex items-center justify-between text-xs font-medium text-[var(--kala-muted)] active:text-[var(--kala-text)]"
                    >
                      <span className="flex items-center gap-2">
                        <CalendarOff
                          className="w-4 h-4"
                          style={{ color: 'var(--kala-warning)' }}
                        />
                        <span>Skip tanggal tertentu</span>
                      </span>
                      <span className="text-[var(--kala-accent)]">
                        {isSkipOpen ? 'Tutup' : 'Atur'}
                      </span>
                    </button>

                    {isSkipOpen && (
                      <div className="mt-2 pb-1 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            min={todayStr}
                            value={skipDateInput}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSkipDateInput(val);
                              if (isPastLocalDate(val, todayStr)) {
                                setSkipError('Tanggal yang sudah lewat tidak boleh dipilih.');
                              } else {
                                setSkipError(null);
                              }
                            }}
                            className="flex-1 min-h-[44px] bg-[var(--kala-bg)] border border-[var(--kala-border)] rounded-xl px-3 text-base text-[var(--kala-text)] tabular-nums focus:outline-none focus:border-[var(--kala-accent)]"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddSkipDate(schedule)}
                            className="min-h-[44px] px-4 rounded-xl bg-[var(--kala-accent)] text-[var(--kala-accent-fg)] text-sm font-semibold shrink-0 active:opacity-85"
                          >
                            Skip
                          </button>
                        </div>
                        {skipError && (
                          <p className="text-xs" style={{ color: 'var(--kala-urgent)' }}>
                            {skipError}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
