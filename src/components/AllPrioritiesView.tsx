import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Search, X } from 'lucide-react';
import { db, type PriorityItem } from '../db';
import { getPriorityUrgencyInfo, getTodayDateString } from '../utils/date';
import { PriorityCard } from './PriorityCard';

type PriorityFilter = 'all' | 'urgent' | 'task' | 'note';

interface AllPrioritiesViewProps {
  onBack: () => void;
  onEditPriority: (priority: PriorityItem) => void;
  onNoteDeleted: (deletedNote: PriorityItem) => void;
}

export function AllPrioritiesView({
  onBack,
  onEditPriority,
  onNoteDeleted,
}: AllPrioritiesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<PriorityFilter>('all');
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  const todayStr = getTodayDateString();
  const rawPriorities = useLiveQuery(() => db.priorities.toArray(), []);

  useEffect(() => {
    if (openMenuId === null) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuId]);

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

  const filteredPriorities = useMemo(() => {
    if (!sortedPriorities) return undefined;
    const q = searchQuery.trim().toLowerCase();

    return sortedPriorities.filter((item) => {
      if (q && !item.title.toLowerCase().includes(q)) return false;
      if (filter === 'task') return item.type === 'task';
      if (filter === 'note') return item.type === 'note';
      if (filter === 'urgent') {
        return getPriorityUrgencyInfo(item.dueDate, item.dueTime, todayStr).isUrgent;
      }
      return true;
    });
  }, [sortedPriorities, searchQuery, filter, todayStr]);

  const grouped = useMemo(() => {
    if (!filteredPriorities) return null;
    const urgent: PriorityItem[] = [];
    const thisWeek: PriorityItem[] = [];
    const upcoming: PriorityItem[] = [];

    for (const item of filteredPriorities) {
      const { diffDays } = getPriorityUrgencyInfo(item.dueDate, item.dueTime, todayStr);
      if (diffDays <= 1) {
        urgent.push(item);
      } else if (diffDays <= 7) {
        thisWeek.push(item);
      } else {
        upcoming.push(item);
      }
    }

    return [
      { key: 'urgent', title: 'Mendesak (≤ 1 hari)', items: urgent },
      { key: 'week', title: 'Minggu Ini (2–7 hari)', items: thisWeek },
      { key: 'later', title: 'Mendatang (> 7 hari)', items: upcoming },
    ].filter((g) => g.items.length > 0);
  }, [filteredPriorities, todayStr]);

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

  const filterChips: { id: PriorityFilter; label: string }[] = [
    { id: 'all', label: 'Semua' },
    { id: 'urgent', label: 'Mendesak' },
    { id: 'task', label: 'Tugas' },
    { id: 'note', label: 'Catatan' },
  ];

  return (
    <div className="pb-28">
      {/* Header */}
      <header className="safe-top px-4 pb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali ke Today"
          className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-xl text-[var(--kala-muted)] active:text-[var(--kala-text)] active:bg-[var(--kala-surface)]"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] leading-tight font-bold text-[var(--kala-text)]">
            Semua Prioritas
          </h1>
          <p className="text-xs text-[var(--kala-muted)] tabular-nums mt-0.5">
            {filteredPriorities?.length ?? 0} dari {sortedPriorities?.length ?? 0} item
          </p>
        </div>
      </header>

      {/* Search Bar */}
      <div className="px-4 mb-3">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[var(--kala-muted)] absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari tugas atau catatan..."
            className="w-full min-h-[48px] bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl pl-10 pr-11 text-base text-[var(--kala-text)] placeholder:text-[var(--kala-muted)] focus:outline-none focus:border-[var(--kala-accent)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="min-w-[44px] min-h-[44px] absolute right-0.5 flex items-center justify-center text-[var(--kala-muted)] active:text-[var(--kala-text)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Pills */}
      <div className="px-4 mb-5">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold shrink-0 transition-colors ${
                  active
                    ? 'bg-[var(--kala-accent)] border-[var(--kala-accent)] text-[var(--kala-accent-fg)]'
                    : 'bg-[var(--kala-surface)] border-[var(--kala-border)] text-[var(--kala-muted)] active:text-[var(--kala-text)]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Priority List */}
      <div className="px-4 space-y-6">
        {grouped === null ? (
          <div className="h-28 bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl" />
        ) : grouped.length === 0 ? (
          <div className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-6 text-center">
            <p className="text-sm font-semibold text-[var(--kala-text)]">
              Tidak ada prioritas yang cocok
            </p>
            <p className="text-xs text-[var(--kala-muted)] mt-1">
              Coba ubah kata kunci pencarian atau pilih filter lainnya.
            </p>
          </div>
        ) : (
          grouped.map((group) => (
            <section key={group.key} className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--kala-muted)]">
                  {group.title}
                </h2>
                <span className="text-xs text-[var(--kala-muted)] tabular-nums">
                  {group.items.length}
                </span>
              </div>

              <div className="space-y-3">
                {group.items.map((item) => (
                  <PriorityCard
                    key={item.id}
                    item={item}
                    todayStr={todayStr}
                    isMenuOpen={openMenuId === item.id}
                    onToggleMenu={() =>
                      setOpenMenuId(openMenuId === item.id ? null : item.id ?? null)
                    }
                    onEdit={(target) => {
                      setOpenMenuId(null);
                      onEditPriority(target);
                    }}
                    onDelete={handleDeletePriority}
                    onProgressChange={handleProgressChange}
                    onCheckNote={handleCheckNote}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
