import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  CalendarOff,
  ChevronRight,
  Clock,
  MapPin,
  MoreHorizontal,
  Pencil,
  Repeat,
  ShieldAlert,
  Snowflake,
  Trash2,
  User,
  UserX,
} from 'lucide-react';
import {
  db,
  getScheduleCategory,
  type DailyVibe,
  type PriorityItem,
  type RecurringSchedule,
} from '../db';
import {
  DAYS_FULL_ID,
  formatIndonesianDayMonth,
  getCurrentTimeMinutes,
  getPriorityUrgencyInfo,
  getScheduleLiveStatus,
  getTimeGreeting,
  getTodayDateString,
  parseTimeToMinutes,
} from '../utils/date';
import {
  VIBE_META,
  activateTodayFreeze,
  computeChillStreak,
  getCourseAbsenceStatus,
  getMostCriticalCourse,
  recordDailyActivity,
  setTodayVibe,
} from '../utils/streak';
import { IosInstallBanner } from './IosInstallBanner';
import { PriorityCard } from './PriorityCard';
import {
  CalendarSun3DIcon,
  CourseBookClock3DIcon,
  RoutineSpark3DIcon,
  StreakFlame3DIcon,
  TargetCheck3DIcon,
} from './Icons3D';

const MAX_TODAY_PRIORITIES_PREVIEW = 5;

interface TodayViewProps {
  userName: string;
  onOpenProfile: () => void;
  onOpenAllPriorities: () => void;
  onOpenRutin: () => void;
  onEditSchedule: (schedule: RecurringSchedule) => void;
  onEditPriority: (priority: PriorityItem) => void;
  onNoteDeleted: (deletedNote: PriorityItem) => void;
  onCelebration: (message: string) => void;
  onOpenQuickAdd: () => void;
}

export function TodayView({
  userName,
  onOpenProfile,
  onOpenAllPriorities,
  onOpenRutin,
  onEditSchedule,
  onEditPriority,
  onNoteDeleted,
  onCelebration,
  onOpenQuickAdd,
}: TodayViewProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const hasAutoSnappedRef = useRef(false);

  const todayStr = getTodayDateString(now);
  const todayDow = now.getDay();

  const rawAllSchedules = useLiveQuery(() => db.recurring_schedules.toArray(), []);
  const rawPriorities = useLiveQuery(() => db.priorities.toArray(), []);
  const rawAbsences = useLiveQuery(() => db.course_absences.toArray(), []);
  const rawLogs = useLiveQuery(() => db.activity_logs.toArray(), []);

  const todaySchedules = useMemo(() => {
    if (!rawAllSchedules) return undefined;
    return rawAllSchedules
      .filter((s) => s.dayOfWeek === todayDow && !s.skippedDates.includes(todayStr))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [rawAllSchedules, todayDow, todayStr]);

  const sortedPriorities = useMemo(() => {
    if (!rawPriorities) return undefined;
    return [...rawPriorities].sort((a, b) => {
      const dateCmp = a.dueDate.localeCompare(b.dueDate);
      if (dateCmp !== 0) return dateCmp;
      const timeA = a.dueTime ?? '99:99';
      const timeB = b.dueTime ?? '99:99';
      const timeCmp = timeA.localeCompare(timeB);
      if (timeCmp !== 0) return timeCmp;
      return (a.id ?? 0) - (b.id ?? 0);
    });
  }, [rawPriorities]);

  const streak = useMemo(
    () => computeChillStreak(rawLogs ?? [], todayStr),
    [rawLogs, todayStr]
  );

  const criticalCourse = useMemo(
    () => getMostCriticalCourse(rawAllSchedules ?? [], rawAbsences ?? []),
    [rawAllSchedules, rawAbsences]
  );

  const urgentCount = useMemo(() => {
    if (!sortedPriorities) return 0;
    return sortedPriorities.filter(
      (p) => getPriorityUrgencyInfo(p.dueDate, p.dueTime, todayStr).isUrgent
    ).length;
  }, [sortedPriorities, todayStr]);

  const taskStats = useMemo(() => {
    const tasks = (sortedPriorities ?? []).filter((p) => p.type === 'task');
    const activeTasks = tasks.filter((t) => t.progress < 100).length;
    const avgProgress =
      tasks.length > 0
        ? Math.round(tasks.reduce((acc, t) => acc + t.progress, 0) / tasks.length)
        : 0;
    return { activeTasks, avgProgress, totalTasks: tasks.length };
  }, [sortedPriorities]);

  // Auto-snap carousel to the first schedule whose endTime > current local time
  const snapToRelevantCard = useCallback(
    (referenceDate: Date, behavior: ScrollBehavior = 'smooth') => {
      const carousel = carouselRef.current;
      if (!carousel || !todaySchedules || todaySchedules.length === 0) return;

      const nowMin = getCurrentTimeMinutes(referenceDate);
      const targetIndex = todaySchedules.findIndex(
        (s) => parseTimeToMinutes(s.endTime) > nowMin
      );

      if (targetIndex < 0) return;

      const cardEl = cardRefs.current[targetIndex];
      if (!cardEl) return;

      const targetScrollLeft =
        cardEl.offsetLeft - (carousel.clientWidth - cardEl.offsetWidth) / 2;
      carousel.scrollTo({
        left: Math.max(0, targetScrollLeft),
        behavior,
      });
    },
    [todaySchedules]
  );

  useEffect(() => {
    let intervalId: number | undefined;
    const msToNextMinute = (60 - new Date().getSeconds()) * 1000 + 50;

    const timeoutId = window.setTimeout(() => {
      setNow(new Date());
      intervalId = window.setInterval(() => {
        setNow(new Date());
      }, 60_000);
    }, msToNextMinute);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (todaySchedules && todaySchedules.length > 0 && !hasAutoSnappedRef.current) {
      hasAutoSnappedRef.current = true;
      requestAnimationFrame(() => {
        snapToRelevantCard(new Date(), 'smooth');
      });
    }
  }, [todaySchedules, snapToRelevantCard]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const freshNow = new Date();
        setNow(freshNow);
        requestAnimationFrame(() => {
          snapToRelevantCard(freshNow, 'smooth');
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [snapToRelevantCard]);

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuId]);

  const handleSkipToday = async (schedule: RecurringSchedule) => {
    if (schedule.id === undefined) return;
    const nextSkipped = schedule.skippedDates.includes(todayStr)
      ? schedule.skippedDates
      : [...schedule.skippedDates, todayStr];
    await db.recurring_schedules.update(schedule.id, { skippedDates: nextSkipped });
    setOpenMenuId(null);
  };

  /** Quick action for courses: marks today as absent (counts toward limit) + skips today's card */
  const handleMarkAbsentToday = async (schedule: RecurringSchedule) => {
    if (schedule.id === undefined) return;
    await db.transaction('rw', [db.course_absences, db.recurring_schedules], async () => {
      const existing = await db.course_absences
        .where('scheduleId')
        .equals(schedule.id!)
        .and((a) => a.date === todayStr)
        .first();
      if (!existing) {
        await db.course_absences.add({
          scheduleId: schedule.id!,
          date: todayStr,
          reason: 'alfa',
          countsTowardLimit: true,
          note: 'Dicatat dari Today',
        });
      }
      const nextSkipped = schedule.skippedDates.includes(todayStr)
        ? schedule.skippedDates
        : [...schedule.skippedDates, todayStr];
      await db.recurring_schedules.update(schedule.id!, { skippedDates: nextSkipped });
    });
    setOpenMenuId(null);
    onCelebration(`Ketidakhadiran "${schedule.title}" hari ini dicatat.`);
  };

  const handleDeleteSchedule = async (id?: number) => {
    if (id === undefined) return;
    await db.transaction('rw', [db.recurring_schedules, db.course_absences], async () => {
      await db.recurring_schedules.delete(id);
      await db.course_absences.where('scheduleId').equals(id).delete();
    });
    setOpenMenuId(null);
  };

  const handleProgressChange = async (
    id: number | undefined,
    value: number,
    prevValue: number
  ) => {
    if (id === undefined) return;
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    await db.priorities.update(id, {
      progress: clamped,
      isCompleted: clamped === 100,
    });
    if (clamped > prevValue) {
      await recordDailyActivity(todayStr);
    }
    if (clamped === 100 && prevValue < 100) {
      onCelebration('Keren! 1 tugas beres 100% — streak terjaga.');
    }
  };

  const handleCheckNote = async (note: PriorityItem) => {
    if (note.id === undefined) return;
    await db.priorities.delete(note.id);
    await recordDailyActivity(todayStr);
    onNoteDeleted(note);
  };

  const handleDeletePriority = async (id?: number) => {
    if (id === undefined) return;
    await db.priorities.delete(id);
    setOpenMenuId(null);
  };

  const handlePickVibe = async (vibe: DailyVibe) => {
    await setTodayVibe(vibe, todayStr);
  };

  const handleUseFreeze = async () => {
    await activateTodayFreeze(todayStr);
    onCelebration('Mode Hari Santai aktif! Streak kamu aman hari ini.');
  };

  const greeting = getTimeGreeting(now);
  const cleanName = userName.trim();
  const agendaCount = todaySchedules?.length ?? 0;
  const totalPriorities = sortedPriorities?.length ?? 0;
  const previewPriorities = sortedPriorities?.slice(0, MAX_TODAY_PRIORITIES_PREVIEW);
  const remainingPrioritiesCount = Math.max(
    0,
    totalPriorities - MAX_TODAY_PRIORITIES_PREVIEW
  );

  const activeVibeMeta = streak.todayVibe ? VIBE_META[streak.todayVibe] : null;
  const nowMin = getCurrentTimeMinutes(now);

  return (
    <div className="pb-32 md:pb-12">
      {/* Top Personalized Greeting Header */}
      <header className="safe-top px-4 md:px-6 pb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-0.5 md:hidden">
            <CalendarSun3DIcon size={32} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[24px] md:text-[28px] leading-tight font-extrabold tracking-tight text-[var(--kala-text)] break-words">
              {cleanName ? `${greeting}, ${cleanName}` : greeting}
            </h1>
            <p className="text-xs md:text-sm text-[var(--kala-muted)] mt-1">
              {activeVibeMeta
                ? activeVibeMeta.encouragement
                : cleanName
                  ? 'Tetap tenang dan fokus pada agenda terpenting hari ini.'
                  : 'Atur nama & tema favoritmu di tab Profile.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Buka profil"
          className="md:hidden w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl kala-pill flex items-center justify-center text-sm font-bold text-[var(--kala-accent)] shrink-0 active:scale-95 transition-transform"
        >
          {cleanName ? cleanName[0].toUpperCase() : <User className="w-5 h-5" />}
        </button>
      </header>

      {/* Daily Vibe Micro Check-in (1-tap Mood) */}
      <div className="px-4 md:px-6 mb-4">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="text-[11px] font-semibold text-[var(--kala-muted)] shrink-0">
            Vibe hari ini:
          </span>
          {(['chill', 'focus', 'tired'] as DailyVibe[]).map((vibeKey) => {
            const meta = VIBE_META[vibeKey];
            const isSelected = streak.todayVibe === vibeKey;
            return (
              <button
                key={vibeKey}
                type="button"
                onClick={() => handlePickVibe(vibeKey)}
                className={`min-h-[36px] px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-all active:scale-95 ${
                  isSelected
                    ? 'bg-[var(--kala-surface-alt)] border border-[var(--kala-accent)] text-[var(--kala-accent)]'
                    : 'kala-pill text-[var(--kala-muted)]'
                }`}
              >
                <span aria-hidden="true">{meta.emoji}</span>
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* iOS Safari Install Banner */}
      <IosInstallBanner />

      {/* Main Responsive Layout: 1-col Mobile, 2-col Bento Dashboard on Desktop/iPad */}
      <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:px-6">
        {/* LEFT COLUMN (7 cols on desktop): Schedule Carousel + Bento Quick-Stats */}
        <div className="lg:col-span-7 space-y-6">
          {/* Section 1: Jadwal Hari [Hari] */}
          <section aria-labelledby="jadwal-hari-ini-heading" className="relative">
            <div
              aria-hidden="true"
              className="kala-ambient-glow absolute -inset-x-2 -top-4 -bottom-6 pointer-events-none"
            />

            <div className="px-4 lg:px-0 mb-3 flex items-end justify-between gap-2 relative z-10">
              <div>
                <h2
                  id="jadwal-hari-ini-heading"
                  className="text-[18px] font-bold text-[var(--kala-text)] leading-snug"
                >
                  Jadwal Hari {DAYS_FULL_ID[todayDow]}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--kala-muted)] mt-0.5 tabular-nums">
                  {formatIndonesianDayMonth(todayStr)} • {agendaCount} Agenda
                  {urgentCount > 0 ? ` • ${urgentCount} Mendesak` : ''}
                </p>
              </div>
              {agendaCount > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--kala-surface-alt)] border border-[var(--kala-accent)]/30 text-[11px] font-bold text-[var(--kala-accent)] shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--kala-accent)]" />
                  Live
                </span>
              )}
            </div>

            {todaySchedules === undefined ? (
              <div className="px-4 lg:px-0">
                <div className="h-[164px] kala-card rounded-[22px]" />
              </div>
            ) : todaySchedules.length === 0 ? (
              <div className="px-4 lg:px-0 relative z-10">
                <div className="kala-card rounded-[22px] p-5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[var(--kala-text)]">
                      Tidak ada kuliah atau rutinitas hari {DAYS_FULL_ID[todayDow]}
                    </p>
                    <p className="text-xs text-[var(--kala-muted)] mt-1">
                      Tambahkan Mata Kuliah atau Rutinitas lewat tombol +.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenQuickAdd}
                    className="min-h-[44px] px-4 rounded-xl kala-pill text-xs font-bold text-[var(--kala-accent)] shrink-0 active:scale-95"
                  >
                    + Tambah
                  </button>
                </div>
              </div>
            ) : (
              <div
                ref={carouselRef}
                className="overflow-x-auto flex gap-3 snap-x snap-mandatory no-scrollbar px-4 lg:px-0 pb-2 scroll-px-4 relative z-10"
              >
                {todaySchedules.map((schedule, index) => {
                  const live = getScheduleLiveStatus(
                    schedule.startTime,
                    schedule.endTime,
                    now
                  );
                  const category = getScheduleCategory(schedule);
                  const isCourse = category === 'course';
                  const absenceStatus = isCourse
                    ? getCourseAbsenceStatus(schedule, rawAbsences ?? [])
                    : null;

                  const menuKey = `sched-${schedule.id}`;
                  const isMenuOpen = openMenuId === menuKey;

                  // Live progress bar percentage for active schedule
                  const startMin = parseTimeToMinutes(schedule.startTime);
                  const endMin = parseTimeToMinutes(schedule.endTime);
                  const livePct =
                    live.state === 'active'
                      ? Math.min(
                          100,
                          Math.max(
                            6,
                            Math.round(((nowMin - startMin) / Math.max(1, endMin - startMin)) * 100)
                          )
                        )
                      : live.state === 'past'
                        ? 100
                        : 0;

                  const isHero = live.state === 'active' || (live.state === 'upcoming' && index === todaySchedules.findIndex((s) => parseTimeToMinutes(s.endTime) > nowMin));

                  return (
                    <div
                      key={schedule.id}
                      ref={(el) => {
                        cardRefs.current[index] = el;
                      }}
                      className={`shrink-0 w-[85%] sm:w-[72%] lg:w-[78%] snap-center ${
                        isHero ? 'kala-card-hero' : 'kala-card'
                      } rounded-[22px] p-4 relative transition-opacity ${
                        live.state === 'past' ? 'opacity-60' : ''
                      }`}
                    >
                      {/* Top Row: Live Status + Category Badge + 3D Icon + Menu */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tabular-nums ${
                              live.state === 'active'
                                ? 'bg-[var(--kala-accent)] text-[var(--kala-accent-fg)]'
                                : live.state === 'upcoming'
                                  ? 'bg-[var(--kala-surface-alt)] text-[var(--kala-accent)] border border-[var(--kala-accent)]/35'
                                  : 'kala-recessed text-[var(--kala-muted)] border border-[var(--kala-border)]'
                            }`}
                          >
                            {live.state !== 'past' && (
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{
                                  backgroundColor:
                                    live.state === 'active'
                                      ? 'var(--kala-accent-fg)'
                                      : 'var(--kala-accent)',
                                }}
                              />
                            )}
                            {live.label}
                          </span>

                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full kala-recessed border border-[var(--kala-border)] text-[11px] font-semibold text-[var(--kala-muted)]">
                            {isCourse ? (
                              <>
                                <BookOpen className="w-3 h-3 text-[var(--kala-accent)]" />
                                <span>Matkul</span>
                              </>
                            ) : (
                              <>
                                <Repeat className="w-3 h-3 text-[var(--kala-accent)]" />
                                <span>Rutin</span>
                              </>
                            )}
                          </span>
                        </div>

                        <div className="flex items-start gap-1 shrink-0">
                          {isHero && (
                            <div className="-mt-1">
                              {isCourse ? (
                                <CourseBookClock3DIcon size={44} />
                              ) : (
                                <RoutineSpark3DIcon size={44} />
                              )}
                            </div>
                          )}

                          <div className="relative">
                            <button
                              type="button"
                              aria-label={`Menu untuk ${schedule.title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(isMenuOpen ? null : menuKey);
                              }}
                              className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[var(--kala-muted)] active:text-[var(--kala-text)]"
                            >
                              <MoreHorizontal className="w-5 h-5" />
                            </button>

                            {isMenuOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-9 z-30 w-56 kala-card rounded-2xl overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() => handleSkipToday(schedule)}
                                  className="w-full min-h-[44px] px-3.5 text-left text-sm text-[var(--kala-text)] flex items-center gap-2.5 active:bg-[var(--kala-surface-alt)] border-b border-[var(--kala-border)]"
                                >
                                  <CalendarOff
                                    className="w-4 h-4 shrink-0"
                                    style={{ color: 'var(--kala-warning)' }}
                                  />
                                  <span>
                                    {isCourse ? 'Kelas libur hari ini' : 'Liburkan hari ini'}
                                  </span>
                                </button>

                                {isCourse && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkAbsentToday(schedule)}
                                    className="w-full min-h-[44px] px-3.5 text-left text-sm flex items-center gap-2.5 active:bg-[var(--kala-surface-alt)] border-b border-[var(--kala-border)]"
                                    style={{ color: 'var(--kala-urgent)' }}
                                  >
                                    <UserX className="w-4 h-4 shrink-0" />
                                    <span>Catat Tidak Hadir</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onEditSchedule(schedule);
                                  }}
                                  className="w-full min-h-[44px] px-3.5 text-left text-sm text-[var(--kala-text)] flex items-center gap-2.5 active:bg-[var(--kala-surface-alt)] border-b border-[var(--kala-border)]"
                                >
                                  <Pencil className="w-4 h-4 text-[var(--kala-accent)] shrink-0" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSchedule(schedule.id)}
                                  className="w-full min-h-[44px] px-3.5 text-left text-sm flex items-center gap-2.5 active:bg-[var(--kala-surface-alt)]"
                                  style={{ color: 'var(--kala-urgent)' }}
                                >
                                  <Trash2 className="w-4 h-4 shrink-0" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Middle: Title, Large Time, Location & Course Quota */}
                      <h3 className="text-[20px] font-bold text-[var(--kala-text)] leading-snug mt-2 pr-2">
                        {schedule.title}
                      </h3>

                      <div className="flex items-center gap-1.5 mt-1 text-[19px] font-bold text-[var(--kala-accent)] tabular-nums">
                        <Clock className="w-4 h-4 shrink-0 opacity-80" />
                        <span>
                          {schedule.startTime} — {schedule.endTime}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-[var(--kala-muted)]">
                        {schedule.location && (
                          <span className="flex items-center gap-1 truncate">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{schedule.location}</span>
                          </span>
                        )}
                        {absenceStatus && (
                          <span
                            className="font-semibold tabular-nums"
                            style={{
                              color:
                                absenceStatus.level === 'danger'
                                  ? 'var(--kala-urgent)'
                                  : absenceStatus.level === 'warning'
                                    ? 'var(--kala-warning)'
                                    : 'var(--kala-safe)',
                            }}
                          >
                            Absen {absenceStatus.used}/{absenceStatus.max} ({absenceStatus.label})
                          </span>
                        )}
                      </div>

                      {/* Live Tactile Progress Bar along bottom edge */}
                      {live.state === 'active' && (
                        <div className="mt-3 pt-1">
                          <div className="w-full h-2 rounded-full kala-recessed overflow-hidden">
                            <div
                              className="h-full rounded-full kala-progress-fill"
                              style={{ width: `${livePct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Bento Quick-Stats Strip (Chill Streak + Active Tasks + Course Absence Alert) */}
          <section
            aria-label="Ringkasan Produktivitas & Mood"
            className="px-4 lg:px-0 grid grid-cols-2 sm:grid-cols-3 gap-3"
          >
            {/* Chill Streak Card */}
            <div className="kala-card rounded-[18px] p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <StreakFlame3DIcon size={32} />
                <div className="min-w-0">
                  <p className="text-[15px] font-bold text-[var(--kala-text)] tabular-nums leading-tight">
                    {streak.currentStreak} Hari
                  </p>
                  <p className="text-[11px] text-[var(--kala-muted)] truncate">
                    {streak.todayFrozen
                      ? 'Mode Santai aktif'
                      : streak.todayActive
                        ? 'Streak terjaga'
                        : 'Chill Streak'}
                  </p>
                </div>
              </div>

              {!streak.todayActive && !streak.todayFrozen && !streak.freezeUsedThisWeek && (
                <button
                  type="button"
                  onClick={handleUseFreeze}
                  className="min-h-[34px] px-2.5 rounded-xl kala-recessed border border-[var(--kala-border)] text-[11px] font-semibold text-[var(--kala-accent)] flex items-center justify-center gap-1 active:scale-95"
                >
                  <Snowflake className="w-3 h-3" />
                  <span>Hari Santai (1×/mg)</span>
                </button>
              )}
            </div>

            {/* Active Tasks & Avg Progress Card */}
            <button
              type="button"
              onClick={onOpenAllPriorities}
              className="kala-card rounded-[18px] p-3.5 flex items-center gap-2.5 text-left active:scale-[0.98] transition-transform"
            >
              <TargetCheck3DIcon size={32} />
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-[var(--kala-text)] tabular-nums leading-tight">
                  {taskStats.activeTasks} Tugas
                </p>
                <p className="text-[11px] text-[var(--kala-muted)] tabular-nums truncate">
                  {taskStats.totalTasks > 0
                    ? `Rata-rata ${taskStats.avgProgress}%`
                    : 'Semua beres'}
                </p>
              </div>
            </button>

            {/* Course Absence Guard Card (spans 2 cols on mobile if present, 1 col on sm+) */}
            <button
              type="button"
              onClick={onOpenRutin}
              className="col-span-2 sm:col-span-1 kala-card rounded-[18px] p-3.5 flex items-center justify-between sm:justify-start gap-2.5 text-left active:scale-[0.98] transition-transform"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-[9px] shrink-0 flex items-center justify-center border"
                  style={{
                    backgroundColor: 'var(--kala-recessed)',
                    borderColor:
                      criticalCourse?.status.level === 'danger'
                        ? 'var(--kala-urgent)'
                        : criticalCourse?.status.level === 'warning'
                          ? 'var(--kala-warning)'
                          : 'var(--kala-border)',
                    color:
                      criticalCourse?.status.level === 'danger'
                        ? 'var(--kala-urgent)'
                        : criticalCourse?.status.level === 'warning'
                          ? 'var(--kala-warning)'
                          : 'var(--kala-accent)',
                  }}
                >
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-[var(--kala-text)] truncate leading-tight">
                    {criticalCourse
                      ? `Absen ${criticalCourse.status.used}/${criticalCourse.status.max}`
                      : 'Tracker Absen'}
                  </p>
                  <p className="text-[11px] text-[var(--kala-muted)] truncate">
                    {criticalCourse
                      ? criticalCourse.schedule.title
                      : 'Tambah Matkul dulu'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--kala-muted)] sm:hidden shrink-0" />
            </button>
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols on desktop): Prioritas Terdekat */}
        <section
          aria-labelledby="prioritas-heading"
          className="px-4 lg:px-0 mt-6 lg:mt-0 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <h2
                id="prioritas-heading"
                className="text-[18px] font-bold text-[var(--kala-text)]"
              >
                Prioritas Terdekat
              </h2>
              {totalPriorities > 0 && (
                <span className="px-2 py-0.5 rounded-full kala-pill text-xs font-semibold text-[var(--kala-muted)] tabular-nums">
                  {totalPriorities}
                </span>
              )}
            </div>

            {totalPriorities > 0 && (
              <button
                type="button"
                onClick={onOpenAllPriorities}
                className="min-h-[44px] -mr-2 px-2.5 rounded-xl flex items-center gap-1 text-xs font-bold text-[var(--kala-accent)] active:bg-[var(--kala-surface)]"
              >
                <span>Lihat semua</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {previewPriorities === undefined ? (
            <div className="space-y-3">
              <div className="h-[104px] kala-card rounded-[18px]" />
            </div>
          ) : previewPriorities.length === 0 ? (
            <div className="kala-card rounded-[18px] p-5 text-center">
              <p className="text-sm font-bold text-[var(--kala-text)]">
                Belum ada tugas atau catatan prioritas
              </p>
              <p className="text-xs text-[var(--kala-muted)] mt-1">
                Tekan tombol + untuk menambah deadline tugas atau catatan harian.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {previewPriorities.map((item) => {
                const menuKey = `prio-${item.id}`;
                return (
                  <PriorityCard
                    key={item.id}
                    item={item}
                    todayStr={todayStr}
                    isMenuOpen={openMenuId === menuKey}
                    onToggleMenu={() =>
                      setOpenMenuId(openMenuId === menuKey ? null : menuKey)
                    }
                    onEdit={(target) => {
                      setOpenMenuId(null);
                      onEditPriority(target);
                    }}
                    onDelete={handleDeletePriority}
                    onProgressChange={handleProgressChange}
                    onCheckNote={handleCheckNote}
                  />
                );
              })}

              {remainingPrioritiesCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenAllPriorities}
                  className="w-full min-h-[48px] px-4 rounded-2xl kala-card text-sm font-bold text-[var(--kala-accent)] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
                >
                  <span>
                    Lihat semua prioritas (+{remainingPrioritiesCount} lainnya)
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
