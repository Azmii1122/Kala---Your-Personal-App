import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  CalendarOff,
  Clock,
  GraduationCap,
  MapPin,
  Pencil,
  Repeat,
  ShieldAlert,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import {
  db,
  getScheduleCategory,
  type AbsenceReason,
  type RecurringSchedule,
  type ScheduleCategory,
} from '../db';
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
import { getCourseAbsenceStatus } from '../utils/streak';

type CategoryFilter = 'all' | ScheduleCategory;

interface RutinViewProps {
  onEditSchedule: (schedule: RecurringSchedule) => void;
  onAddScheduleForDay: (dayOfWeek: number, category: ScheduleCategory) => void;
}

const REASON_LABELS: Record<AbsenceReason, string> = {
  alfa: 'Alfa',
  izin: 'Izin',
  sakit: 'Sakit',
};

export function RutinView({
  onEditSchedule,
  onAddScheduleForDay,
}: RutinViewProps) {
  const todayStr = getTodayDateString();
  const [selectedDay, setSelectedDay] = useState<number>(() => new Date().getDay());
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  // Skip date panel state
  const [skipPanelId, setSkipPanelId] = useState<number | null>(null);
  const [skipDateInput, setSkipDateInput] = useState<string>(() => todayStr);
  const [skipError, setSkipError] = useState<string | null>(null);

  // Course absence panel state
  const [absencePanelId, setAbsencePanelId] = useState<number | null>(null);
  const [absenceDate, setAbsenceDate] = useState<string>(() => todayStr);
  const [absenceReason, setAbsenceReason] = useState<AbsenceReason>('izin');
  const [countsTowardLimit, setCountsTowardLimit] = useState<boolean>(true);
  const [absenceNote, setAbsenceNote] = useState<string>('');
  const [absenceError, setAbsenceError] = useState<string | null>(null);

  const allSchedules = useLiveQuery(() => db.recurring_schedules.toArray(), []);
  const allAbsences = useLiveQuery(() => db.course_absences.toArray(), []);

  const filteredByCategory = useMemo(() => {
    if (!allSchedules) return undefined;
    if (categoryFilter === 'all') return allSchedules;
    return allSchedules.filter((s) => getScheduleCategory(s) === categoryFilter);
  }, [allSchedules, categoryFilter]);

  const daysWithSchedules = useMemo(() => {
    const set = new Set<number>();
    if (!filteredByCategory) return set;
    for (const s of filteredByCategory) {
      set.add(s.dayOfWeek);
    }
    return set;
  }, [filteredByCategory]);

  const daySchedules = useMemo(() => {
    if (!filteredByCategory) return undefined;
    return filteredByCategory
      .filter((s) => s.dayOfWeek === selectedDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [filteredByCategory, selectedDay]);

  const coursesSummary = useMemo(() => {
    const courses = (allSchedules ?? []).filter(
      (s) => getScheduleCategory(s) === 'course'
    );
    const totalSks = courses.reduce((sum, c) => sum + (c.sks ?? 0), 0);
    const warningOrDanger = courses.filter((c) => {
      const st = getCourseAbsenceStatus(c, allAbsences ?? []);
      return st.level === 'warning' || st.level === 'danger';
    }).length;
    return { count: courses.length, totalSks, warningOrDanger };
  }, [allSchedules, allAbsences]);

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

  const handleRecordAbsence = async (schedule: RecurringSchedule) => {
    if (schedule.id === undefined) return;
    if (!isValidLocalDateString(absenceDate)) {
      setAbsenceError('Pilih tanggal ketidakhadiran yang valid.');
      return;
    }

    const existing = (allAbsences ?? []).find(
      (a) => a.scheduleId === schedule.id && a.date === absenceDate
    );
    if (existing) {
      setAbsenceError('Ketidakhadiran pada tanggal ini sudah tercatat.');
      return;
    }

    await db.course_absences.add({
      scheduleId: schedule.id,
      date: absenceDate,
      reason: absenceReason,
      countsTowardLimit,
      note: absenceNote.trim() ? absenceNote.trim() : undefined,
    });

    setAbsenceNote('');
    setAbsenceError(null);
  };

  const handleDeleteAbsence = async (absenceId?: number) => {
    if (absenceId === undefined) return;
    await db.course_absences.delete(absenceId);
  };

  const handleDeleteSchedule = async (id?: number) => {
    if (id === undefined) return;
    await db.transaction('rw', [db.recurring_schedules, db.course_absences], async () => {
      await db.recurring_schedules.delete(id);
      await db.course_absences.where('scheduleId').equals(id).delete();
    });
    if (skipPanelId === id) setSkipPanelId(null);
    if (absencePanelId === id) setAbsencePanelId(null);
  };

  return (
    <div className="pb-32 md:pb-12">
      {/* Header */}
      <header className="safe-top px-4 md:px-6 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] md:text-[28px] leading-tight font-extrabold tracking-tight text-[var(--kala-text)]">
            Kuliah &amp; Rutinitas
          </h1>
          <p className="text-sm text-[var(--kala-muted)] mt-1 tabular-nums">
            {DAYS_FULL_ID[selectedDay]} • {daySchedules?.length ?? 0} Jadwal
            {coursesSummary.count > 0
              ? ` • ${coursesSummary.count} Matkul${
                  coursesSummary.totalSks > 0 ? ` (${coursesSummary.totalSks} SKS)` : ''
                }`
              : ''}
          </p>
        </div>

        {/* Category Filter Pills */}
        <div className="kala-recessed border border-[var(--kala-border)] rounded-2xl p-1 inline-grid grid-cols-3 gap-1 self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'course', label: 'Matkul' },
              { id: 'routine', label: 'Rutinitas' },
            ] as { id: CategoryFilter; label: string }[]
          ).map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[var(--kala-surface-alt)] text-[var(--kala-accent)] border border-[var(--kala-accent)]/35'
                    : 'text-[var(--kala-muted)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Horizontal 7-Day Pill Selector (Sen - Min) */}
      <div className="px-4 md:px-6 mb-5">
        <div className="grid grid-cols-7 gap-1.5 max-w-[640px]">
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
                  setAbsencePanelId(null);
                  setSkipError(null);
                  setAbsenceError(null);
                }}
                className={`min-h-[54px] rounded-2xl flex flex-col items-center justify-center gap-1.5 border transition-all active:scale-95 ${
                  isSelected
                    ? 'kala-fab border-transparent font-bold'
                    : 'kala-card text-[var(--kala-muted)] active:text-[var(--kala-text)]'
                }`}
              >
                <span className={`text-xs ${isSelected ? 'font-extrabold' : 'font-semibold'}`}>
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

      {/* Chronological Schedule Grid (1-col mobile, 2-col desktop) */}
      <section className="px-4 md:px-6">
        {daySchedules === undefined ? (
          <div className="h-28 kala-card rounded-[20px]" />
        ) : daySchedules.length === 0 ? (
          <div className="kala-card rounded-[22px] p-6 text-center max-w-[540px]">
            <p className="text-sm font-bold text-[var(--kala-text)]">
              Belum ada{' '}
              {categoryFilter === 'course'
                ? 'mata kuliah'
                : categoryFilter === 'routine'
                  ? 'rutinitas tambahan'
                  : 'jadwal'}{' '}
              hari {DAYS_FULL_ID[selectedDay]}
            </p>
            <p className="text-xs text-[var(--kala-muted)] mt-1">
              Pisahkan jadwal kuliah (lengkap dengan batas absen) dan rutinitas tambahanmu di sini.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onAddScheduleForDay(selectedDay, 'course')}
                className="min-h-[44px] px-4 rounded-full kala-fab text-xs font-bold active:scale-95"
              >
                + Mata Kuliah
              </button>
              <button
                type="button"
                onClick={() => onAddScheduleForDay(selectedDay, 'routine')}
                className="min-h-[44px] px-4 rounded-full kala-pill text-xs font-bold text-[var(--kala-text)] active:scale-95"
              >
                + Rutinitas
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            {daySchedules.map((schedule) => {
              const category = getScheduleCategory(schedule);
              const isCourse = category === 'course';
              const isSkipOpen = skipPanelId === schedule.id;
              const isAbsenceOpen = absencePanelId === schedule.id;
              const sortedSkipped = [...schedule.skippedDates].sort();

              const scheduleAbsences = (allAbsences ?? [])
                .filter((a) => a.scheduleId === schedule.id)
                .sort((a, b) => b.date.localeCompare(a.date));

              const absenceStatus = isCourse
                ? getCourseAbsenceStatus(schedule, allAbsences ?? [])
                : null;

              const quotaColor =
                absenceStatus?.level === 'danger'
                  ? 'var(--kala-urgent)'
                  : absenceStatus?.level === 'warning'
                    ? 'var(--kala-warning)'
                    : 'var(--kala-safe)';

              return (
                <div
                  key={schedule.id}
                  className="kala-card rounded-[20px] p-4 h-full min-h-[212px] flex flex-col gap-3"
                >
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full kala-recessed border border-[var(--kala-border)] text-[11px] font-bold text-[var(--kala-accent)]">
                          {isCourse ? (
                            <>
                              <BookOpen className="w-3 h-3" />
                              <span>Mata Kuliah</span>
                            </>
                          ) : (
                            <>
                              <Repeat className="w-3 h-3" />
                              <span>Rutinitas</span>
                            </>
                          )}
                        </span>

                        {isCourse && schedule.sks && (
                          <span className="text-[11px] font-semibold text-[var(--kala-muted)] tabular-nums">
                            {schedule.sks} SKS
                          </span>
                        )}

                        <span className="flex items-center gap-1 text-xs font-bold text-[var(--kala-text)] tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-[var(--kala-accent)]" />
                          {schedule.startTime} — {schedule.endTime}
                        </span>
                      </div>

                      <h3 className="text-[17px] font-bold text-[var(--kala-text)] mt-2 leading-snug break-words">
                        {schedule.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[var(--kala-muted)]">
                        {schedule.location && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span>{schedule.location}</span>
                          </span>
                        )}
                        {isCourse && schedule.lecturer && (
                          <span className="flex items-center gap-1">
                            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                            <span>{schedule.lecturer}</span>
                          </span>
                        )}
                      </div>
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
                        onClick={() => handleDeleteSchedule(schedule.id)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--kala-muted)]"
                      >
                        <Trash2 className="w-[18px] h-[18px]" />
                      </button>
                    </div>
                  </div>

                  {/* Course Absence Quota Tracker */}
                  {isCourse && absenceStatus && (
                    <div className="kala-recessed border border-[var(--kala-border)] rounded-2xl p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-1.5 font-semibold text-[var(--kala-text)]">
                          <ShieldAlert className="w-3.5 h-3.5" style={{ color: quotaColor }} />
                          <span>Jatah Tidak Hadir</span>
                        </span>
                        <span
                          className="font-bold tabular-nums"
                          style={{ color: quotaColor }}
                        >
                          {absenceStatus.used}/{absenceStatus.max} • {absenceStatus.label}
                        </span>
                      </div>

                      {/* Segmented Quota Bar */}
                      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(absenceStatus.max, 10)}, minmax(0, 1fr))` }}>
                        {Array.from({ length: Math.min(absenceStatus.max, 10) }).map((_, i) => {
                          const filled = i < absenceStatus.used;
                          return (
                            <div
                              key={i}
                              className="h-2 rounded-full transition-colors"
                              style={{
                                backgroundColor: filled ? quotaColor : 'var(--kala-border)',
                              }}
                            />
                          );
                        })}
                      </div>

                      {/* Recorded Absence Chips */}
                      {scheduleAbsences.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {scheduleAbsences.map((abs) => (
                            <button
                              key={abs.id}
                              type="button"
                              onClick={() => handleDeleteAbsence(abs.id)}
                              title="Ketuk untuk menghapus catatan absen"
                              className="min-h-[32px] pl-2.5 pr-2 rounded-lg bg-[var(--kala-surface)] border border-[var(--kala-border)] text-[11px] text-[var(--kala-text)] flex items-center gap-1.5"
                            >
                              <span className="font-semibold text-[var(--kala-accent)]">
                                {REASON_LABELS[abs.reason]}
                              </span>
                              <span className="tabular-nums text-[var(--kala-muted)]">
                                {formatIndonesianMediumDate(abs.date)}
                              </span>
                              {!abs.countsTowardLimit && (
                                <span className="text-[10px] text-[var(--kala-muted)]">
                                  (tidak potong)
                                </span>
                              )}
                              <X className="w-3 h-3 text-[var(--kala-muted)]" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Active Skipped Dates Chips */}
                  {sortedSkipped.length > 0 && (
                    <div className="pt-1 border-t border-[var(--kala-border)]">
                      <p className="text-[11px] font-medium text-[var(--kala-muted)] mb-2">
                        Tanggal libur / ditiadakan:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {sortedSkipped.map((dateStr) => (
                          <button
                            key={dateStr}
                            type="button"
                            onClick={() => handleUnskipDate(schedule, dateStr)}
                            className="min-h-[34px] pl-2.5 pr-2 rounded-lg kala-recessed border border-[var(--kala-border)] text-xs text-[var(--kala-text)] flex items-center gap-1.5"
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

                  {/* Bottom Action Row: anchored cleanly at card bottom for consistent height */}
                  <div className="mt-auto pt-3 border-t border-[var(--kala-border)] flex flex-wrap items-center gap-2">
                    {isCourse && (
                      <button
                        type="button"
                        onClick={() => {
                          setAbsencePanelId(isAbsenceOpen ? null : schedule.id ?? null);
                          setSkipPanelId(null);
                          setAbsenceError(null);
                          setAbsenceDate(todayStr);
                        }}
                        className="flex-1 min-h-[42px] px-3 rounded-xl kala-recessed border border-[var(--kala-border)] text-xs font-semibold flex items-center justify-center gap-1.5 active:border-[var(--kala-urgent)]"
                        style={{ color: 'var(--kala-urgent)' }}
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>{isAbsenceOpen ? 'Tutup Absen' : 'Catat Absen'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSkipPanelId(isSkipOpen ? null : schedule.id ?? null);
                        setAbsencePanelId(null);
                        setSkipError(null);
                        setSkipDateInput(getNextDateForDayOfWeek(schedule.dayOfWeek));
                      }}
                      className="flex-1 min-h-[42px] px-3 rounded-xl kala-recessed border border-[var(--kala-border)] text-xs font-semibold text-[var(--kala-muted)] flex items-center justify-center gap-1.5 active:text-[var(--kala-text)]"
                    >
                      <CalendarOff
                        className="w-3.5 h-3.5"
                        style={{ color: 'var(--kala-warning)' }}
                      />
                      <span>{isSkipOpen ? 'Tutup Libur' : 'Skip Tanggal'}</span>
                    </button>
                  </div>

                  {/* Inline Record Absence Panel */}
                  {isCourse && isAbsenceOpen && (
                    <div className="pt-2 border-t border-[var(--kala-border)] space-y-2.5">
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['alfa', 'izin', 'sakit'] as AbsenceReason[]).map((reason) => {
                          const active = absenceReason === reason;
                          return (
                            <button
                              key={reason}
                              type="button"
                              onClick={() => {
                                setAbsenceReason(reason);
                                // Smart default: sakit can optionally not count, alfa/izin default true
                                setCountsTowardLimit(reason !== 'sakit');
                              }}
                              className={`min-h-[40px] rounded-xl border text-xs font-bold ${
                                active
                                  ? 'bg-[var(--kala-surface-alt)] border-[var(--kala-accent)] text-[var(--kala-accent)]'
                                  : 'kala-recessed border-[var(--kala-border)] text-[var(--kala-muted)]'
                              }`}
                            >
                              {REASON_LABELS[reason]}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          value={absenceDate}
                          onChange={(e) => {
                            setAbsenceDate(e.target.value);
                            setAbsenceError(null);
                          }}
                          className="flex-1 min-h-[44px] kala-recessed border border-[var(--kala-border)] rounded-xl px-3 text-base text-[var(--kala-text)] tabular-nums focus:outline-none focus:border-[var(--kala-accent)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleRecordAbsence(schedule)}
                          className="min-h-[44px] px-4 rounded-xl kala-fab text-xs font-bold shrink-0"
                        >
                          Simpan
                        </button>
                      </div>

                      <input
                        type="text"
                        value={absenceNote}
                        onChange={(e) => setAbsenceNote(e.target.value)}
                        placeholder="Catatan singkat (opsional, mis. surat dokter)"
                        className="w-full min-h-[44px] kala-recessed border border-[var(--kala-border)] rounded-xl px-3 text-base text-[var(--kala-text)] placeholder:text-[var(--kala-muted)] focus:outline-none focus:border-[var(--kala-accent)]"
                      />

                      <label className="flex items-center gap-2.5 text-xs text-[var(--kala-text)] cursor-pointer select-none py-1">
                        <input
                          type="checkbox"
                          checked={countsTowardLimit}
                          onChange={(e) => setCountsTowardLimit(e.target.checked)}
                          className="w-4 h-4 rounded accent-[var(--kala-accent)]"
                        />
                        <span>Kurangi jatah batas absen mata kuliah ini</span>
                      </label>

                      {absenceError && (
                        <p className="text-xs" style={{ color: 'var(--kala-urgent)' }}>
                          {absenceError}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Inline Skip Date Panel */}
                  {isSkipOpen && (
                    <div className="pt-2 border-t border-[var(--kala-border)] space-y-2">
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
                          className="flex-1 min-h-[44px] kala-recessed border border-[var(--kala-border)] rounded-xl px-3 text-base text-[var(--kala-text)] tabular-nums focus:outline-none focus:border-[var(--kala-accent)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddSkipDate(schedule)}
                          className="min-h-[44px] px-4 rounded-xl kala-fab text-xs font-bold shrink-0"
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
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
