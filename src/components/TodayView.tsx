import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarOff,
  ChevronRight,
  Clock,
  MapPin,
  MoreHorizontal,
  Pencil,
  Trash2,
  User,
} from 'lucide-react';
import { db, type PriorityItem, type RecurringSchedule } from '../db';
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
import { IosInstallBanner } from './IosInstallBanner';
import { PriorityCard } from './PriorityCard';

const MAX_TODAY_PRIORITIES_PREVIEW = 5;

interface TodayViewProps {
  userName: string;
  onOpenProfile: () => void;
  onOpenAllPriorities: () => void;
  onEditSchedule: (schedule: RecurringSchedule) => void;
  onEditPriority: (priority: PriorityItem) => void;
  onNoteDeleted: (deletedNote: PriorityItem) => void;
  onOpenQuickAdd: () => void;
}

export function TodayView({
  userName,
  onOpenProfile,
  onOpenAllPriorities,
  onEditSchedule,
  onEditPriority,
  onNoteDeleted,
  onOpenQuickAdd,
}: TodayViewProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const hasAutoSnappedRef = useRef(false);

  const todayStr = getTodayDateString(now);
  const todayDow = now.getDay();

  // Query all recurring schedules for today's dayOfWeek
  const rawTodaySchedules = useLiveQuery(
    () => db.recurring_schedules.where('dayOfWeek').equals(todayDow).toArray(),
    [todayDow]
  );

  // Query all priorities
  const rawPriorities = useLiveQuery(() => db.priorities.toArray(), []);

  const todaySchedules = useMemo(() => {
    if (!rawTodaySchedules) return undefined;
    return rawTodaySchedules
      .filter((s) => !s.skippedDates.includes(todayStr))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [rawTodaySchedules, todayStr]);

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

  const urgentCount = useMemo(() => {
    if (!sortedPriorities) return 0;
    return sortedPriorities.filter(
      (p) => getPriorityUrgencyInfo(p.dueDate, p.dueTime, todayStr).isUrgent
    ).length;
  }, [sortedPriorities, todayStr]);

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

  // Tick every minute (aligned to minute boundary) for live greeting & status badges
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

  // Auto-snap on initial mount once data arrives
  useEffect(() => {
    if (todaySchedules && todaySchedules.length > 0 && !hasAutoSnappedRef.current) {
      hasAutoSnappedRef.current = true;
      requestAnimationFrame(() => {
        snapToRelevantCard(new Date(), 'smooth');
      });
    }
  }, [todaySchedules, snapToRelevantCard]);

  // Auto-snap & refresh time on visibilitychange (when app resumes)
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

  // Close open 3-dot menus on outside click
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

  const handleDeleteSchedule = async (id?: number) => {
    if (id === undefined) return;
    await db.recurring_schedules.delete(id);
    setOpenMenuId(null);
  };

  const handleProgressChange = async (id: number | undefined, value: number) => {
    if (id === undefined) return;
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    await db.priorities.update(id, {
      progress: clamped,
      isCompleted: clamped === 100,
    });
  };

  const handleCheckNote = async (note: PriorityItem) => {
    if (note.id === undefined) return;
    await db.priorities.delete(note.id);
    onNoteDeleted(note);
  };

  const handleDeletePriority = async (id?: number) => {
    if (id === undefined) return;
    await db.priorities.delete(id);
    setOpenMenuId(null);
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

  return (
    <div className="pb-28">
      {/* Top Personalized Greeting Header */}
      <header className="safe-top px-4 pb-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight font-bold tracking-tight text-[var(--kala-text)] break-words">
            {cleanName ? `${greeting}, ${cleanName}` : greeting}
          </h1>
          <p className="text-xs text-[var(--kala-muted)] mt-1">
            {cleanName
              ? 'Tetap tenang dan fokus pada agenda hari ini.'
              : 'Atur nama & tema favoritmu di tab Profile.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Buka profil"
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl bg-[var(--kala-surface)] border border-[var(--kala-border)] flex items-center justify-center text-sm font-bold text-[var(--kala-accent)] shrink-0 active:border-[var(--kala-accent)] transition-colors"
        >
          {cleanName ? cleanName[0].toUpperCase() : <User className="w-5 h-5" />}
        </button>
      </header>

      {/* iOS Safari Install Banner */}
      <IosInstallBanner />

      {/* Section 1: Jadwal Hari [Hari] + Tanggal Bulan + Total Agenda */}
      <section aria-labelledby="jadwal-hari-ini-heading" className="mb-6">
        <div className="px-4 mb-3">
          <h2
            id="jadwal-hari-ini-heading"
            className="text-[18px] font-bold text-[var(--kala-text)] leading-snug"
          >
            Jadwal Hari {DAYS_FULL_ID[todayDow]}
          </h2>
          <p className="text-sm text-[var(--kala-muted)] mt-0.5 tabular-nums">
            {formatIndonesianDayMonth(todayStr)} • {agendaCount} Agenda
            {urgentCount > 0 ? ` • ${urgentCount} Mendesak` : ''}
          </p>
        </div>

        {todaySchedules === undefined ? (
          <div className="px-4">
            <div className="h-[148px] bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl" />
          </div>
        ) : todaySchedules.length === 0 ? (
          <div className="px-4">
            <div className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[var(--kala-text)]">
                  Tidak ada jadwal rutin hari {DAYS_FULL_ID[todayDow]}
                </p>
                <p className="text-xs text-[var(--kala-muted)] mt-1">
                  Tambahkan jadwal mingguan lewat tombol + di tengah bawah.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="min-h-[44px] px-3.5 rounded-xl bg-[var(--kala-bg)] border border-[var(--kala-border)] text-xs font-semibold text-[var(--kala-accent)] shrink-0 active:border-[var(--kala-accent)]"
              >
                + Tambah
              </button>
            </div>
          </div>
        ) : (
          <div
            ref={carouselRef}
            className="overflow-x-auto flex gap-3 snap-x snap-mandatory no-scrollbar px-4 scroll-px-4"
          >
            {todaySchedules.map((schedule, index) => {
              const live = getScheduleLiveStatus(schedule.startTime, schedule.endTime, now);
              const menuKey = `sched-${schedule.id}`;
              const isMenuOpen = openMenuId === menuKey;

              return (
                <div
                  key={schedule.id}
                  ref={(el) => {
                    cardRefs.current[index] = el;
                  }}
                  className={`shrink-0 w-[85%] snap-center bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-4 relative transition-opacity ${
                    live.state === 'past' ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium tabular-nums ${
                        live.state === 'active'
                          ? 'bg-[var(--kala-accent)] text-[var(--kala-accent-fg)] font-semibold'
                          : live.state === 'upcoming'
                            ? 'bg-[var(--kala-surface-alt)] text-[var(--kala-accent)] border border-[var(--kala-border)]'
                            : 'bg-[var(--kala-bg)] text-[var(--kala-muted)] border border-[var(--kala-border)]'
                      }`}
                    >
                      {live.label}
                    </span>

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
                          className="absolute right-0 top-9 z-20 w-48 bg-[var(--kala-bg)] border border-[var(--kala-border)] rounded-xl overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => handleSkipToday(schedule)}
                            className="w-full min-h-[44px] px-3.5 text-left text-sm text-[var(--kala-text)] flex items-center gap-2.5 active:bg-[var(--kala-surface)] border-b border-[var(--kala-border)]"
                          >
                            <CalendarOff
                              className="w-4 h-4"
                              style={{ color: 'var(--kala-warning)' }}
                            />
                            <span>Liburkan hari ini</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onEditSchedule(schedule);
                            }}
                            className="w-full min-h-[44px] px-3.5 text-left text-sm text-[var(--kala-text)] flex items-center gap-2.5 active:bg-[var(--kala-surface)] border-b border-[var(--kala-border)]"
                          >
                            <Pencil className="w-4 h-4 text-[var(--kala-accent)]" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSchedule(schedule.id)}
                            className="w-full min-h-[44px] px-3.5 text-left text-sm flex items-center gap-2.5 active:bg-[var(--kala-surface)]"
                            style={{ color: 'var(--kala-urgent)' }}
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <h3 className="text-[19px] font-bold text-[var(--kala-text)] leading-snug mt-2 pr-2">
                    {schedule.title}
                  </h3>

                  <div className="flex items-center gap-1.5 mt-1.5 text-[15px] font-medium text-[var(--kala-text)] tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[var(--kala-muted)] shrink-0" />
                    <span>
                      {schedule.startTime} - {schedule.endTime}
                    </span>
                  </div>

                  {schedule.location && (
                    <div className="flex items-center gap-1.5 mt-1 text-sm text-[var(--kala-muted)]">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{schedule.location}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Prioritas (Focused Top 5 Preview + Dedicated "Semua Prioritas" Page) */}
      <section aria-labelledby="prioritas-heading" className="px-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <h2
              id="prioritas-heading"
              className="text-[18px] font-bold text-[var(--kala-text)]"
            >
              Prioritas
            </h2>
            {totalPriorities > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--kala-surface)] border border-[var(--kala-border)] text-xs font-medium text-[var(--kala-muted)] tabular-nums">
                {totalPriorities}
              </span>
            )}
          </div>

          {totalPriorities > 0 && (
            <button
              type="button"
              onClick={onOpenAllPriorities}
              className="min-h-[44px] -mr-2 px-2.5 rounded-xl flex items-center gap-1 text-xs font-semibold text-[var(--kala-accent)] active:bg-[var(--kala-surface)]"
            >
              <span>Lihat semua</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {previewPriorities === undefined ? (
          <div className="space-y-3">
            <div className="h-[104px] bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl" />
          </div>
        ) : previewPriorities.length === 0 ? (
          <div className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-5 text-center">
            <p className="text-sm font-semibold text-[var(--kala-text)]">
              Belum ada tugas atau catatan prioritas
            </p>
            <p className="text-xs text-[var(--kala-muted)] mt-1">
              Tekan tombol + di tengah untuk menambah deadline tugas atau catatan harian.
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
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[var(--kala-surface)] border border-[var(--kala-border)] text-sm font-semibold text-[var(--kala-accent)] flex items-center justify-center gap-1.5 active:border-[var(--kala-accent)]"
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
  );
}
