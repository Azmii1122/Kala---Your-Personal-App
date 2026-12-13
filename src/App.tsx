import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type PriorityItem, type RecurringSchedule } from './db';
import { getTodayDateString } from './utils/date';
import {
  DEFAULT_THEME_ID,
  applyThemeToDocument,
  getThemeById,
  type ThemeId,
} from './utils/themes';
import {
  SETTING_PUSH_ENABLED,
  extractThinRoutines,
  syncThinRoutinesToWorker,
} from './utils/notifications';
import { BottomNav, type ActiveTab } from './components/BottomNav';
import { TodayView } from './components/TodayView';
import { AllPrioritiesView } from './components/AllPrioritiesView';
import { RutinView } from './components/RutinView';
import { CalendarView } from './components/CalendarView';
import { ProfileView } from './components/ProfileView';
import { QuickAddSheet, type QuickAddMode } from './components/QuickAddSheet';
import { UndoToast } from './components/UndoToast';

const SETTING_USER_NAME = 'user_name';
const SETTING_THEME_ID = 'theme_id';
const LS_THEME_CACHE = 'kala_theme_cache';

interface SheetConfig {
  open: boolean;
  initialMode: QuickAddMode;
  initialDueDate?: string;
  initialDayOfWeek?: number;
  editingPriority: PriorityItem | null;
  editingSchedule: RecurringSchedule | null;
}

function readCachedThemeId(): ThemeId {
  try {
    const cached = window.localStorage.getItem(LS_THEME_CACHE);
    return getThemeById(cached).id;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [showAllPriorities, setShowAllPriorities] = useState(false);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(() =>
    getTodayDateString()
  );

  const [userName, setUserName] = useState('');
  const [themeId, setThemeId] = useState<ThemeId>(() => readCachedThemeId());
  const [pushEnabled, setPushEnabled] = useState(false);

  const [sheet, setSheet] = useState<SheetConfig>({
    open: false,
    initialMode: 'priority',
    editingPriority: null,
    editingSchedule: null,
  });

  // Watch ONLY recurring_schedules (never priorities!) for debounced auto-sync to Cloudflare KV
  const watchedSchedules = useLiveQuery(() => db.recurring_schedules.toArray(), []);
  const lastSyncedSignatureRef = useRef<string | null>(null);

  // Apply theme CSS custom properties immediately on mount & whenever themeId changes
  useEffect(() => {
    applyThemeToDocument(getThemeById(themeId));
  }, [themeId]);

  // Hydrate user profile preferences from IndexedDB settings table
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      db.settings.get(SETTING_USER_NAME),
      db.settings.get(SETTING_THEME_ID),
      db.settings.get(SETTING_PUSH_ENABLED),
    ])
      .then(([nameEntry, themeEntry, pushEntry]) => {
        if (cancelled) return;
        if (typeof nameEntry?.value === 'string') {
          setUserName(nameEntry.value);
        }
        if (themeEntry?.value !== undefined) {
          const resolved = getThemeById(themeEntry.value).id;
          setThemeId(resolved);
          try {
            window.localStorage.setItem(LS_THEME_CACHE, resolved);
          } catch {
            // Ignore localStorage failures in restricted environments
          }
        }
        setPushEnabled(pushEntry?.value === true);
      })
      .catch(() => {
        // Fallback to defaults
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Automatically sync minimalist thin routines to Cloudflare KV whenever recurring_schedules changes
  useEffect(() => {
    if (!pushEnabled || watchedSchedules === undefined) return;

    const thinSignature = JSON.stringify(extractThinRoutines(watchedSchedules));
    if (lastSyncedSignatureRef.current === null) {
      lastSyncedSignatureRef.current = thinSignature;
      return;
    }
    if (lastSyncedSignatureRef.current === thinSignature) return;

    const timer = window.setTimeout(() => {
      lastSyncedSignatureRef.current = thinSignature;
      syncThinRoutinesToWorker().catch(() => {
        // Silent background retry next change; user remains offline-safe
      });
    }, 600);

    return () => window.clearTimeout(timer);
  }, [pushEnabled, watchedSchedules]);

  const handleSaveUserName = useCallback(async (nextName: string) => {
    setUserName(nextName);
    await db.settings.put({ key: SETTING_USER_NAME, value: nextName });
  }, []);

  const handleSelectTheme = useCallback(async (nextThemeId: ThemeId) => {
    setThemeId(nextThemeId);
    try {
      window.localStorage.setItem(LS_THEME_CACHE, nextThemeId);
    } catch {
      // Ignore
    }
    await db.settings.put({ key: SETTING_THEME_ID, value: nextThemeId });
  }, []);

  // 3-second Undo Toast for auto-deleted Daily Notes
  const [deletedNote, setDeletedNote] = useState<PriorityItem | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearUndoTimer();
  }, [clearUndoTimer]);

  const handleNoteDeleted = useCallback(
    (note: PriorityItem) => {
      clearUndoTimer();
      setDeletedNote(note);
      undoTimerRef.current = window.setTimeout(() => {
        setDeletedNote(null);
        undoTimerRef.current = null;
      }, 3000);
    },
    [clearUndoTimer]
  );

  const handleUndoDeleteNote = useCallback(async () => {
    if (!deletedNote) return;
    clearUndoTimer();
    const { id: _oldId, ...noteData } = deletedNote;
    setDeletedNote(null);
    await db.priorities.add(noteData);
  }, [deletedNote, clearUndoTimer]);

  const handleSelectTab = (tab: ActiveTab) => {
    setShowAllPriorities(false);
    setActiveTab(tab);
  };

  const openQuickAdd = () => {
    setSheet({
      open: true,
      initialMode: activeTab === 'rutin' ? 'schedule' : 'priority',
      initialDueDate:
        activeTab === 'calendar' ? selectedCalendarDate : getTodayDateString(),
      initialDayOfWeek: new Date().getDay(),
      editingPriority: null,
      editingSchedule: null,
    });
  };

  const openAddScheduleForDay = (dayOfWeek: number) => {
    setSheet({
      open: true,
      initialMode: 'schedule',
      initialDayOfWeek: dayOfWeek,
      editingPriority: null,
      editingSchedule: null,
    });
  };

  const openEditSchedule = (schedule: RecurringSchedule) => {
    setSheet({
      open: true,
      initialMode: 'schedule',
      editingPriority: null,
      editingSchedule: schedule,
    });
  };

  const openEditPriority = (priority: PriorityItem) => {
    setSheet({
      open: true,
      initialMode: 'priority',
      editingPriority: priority,
      editingSchedule: null,
    });
  };

  const closeSheet = () => {
    setSheet((prev) => ({ ...prev, open: false }));
  };

  return (
    <div className="min-h-dvh bg-[var(--kala-bg)] text-[var(--kala-text)]">
      <main className="max-w-[430px] mx-auto min-h-dvh relative">
        {activeTab === 'today' && !showAllPriorities && (
          <TodayView
            userName={userName}
            onOpenProfile={() => handleSelectTab('profile')}
            onOpenAllPriorities={() => setShowAllPriorities(true)}
            onEditSchedule={openEditSchedule}
            onEditPriority={openEditPriority}
            onNoteDeleted={handleNoteDeleted}
            onOpenQuickAdd={openQuickAdd}
          />
        )}

        {activeTab === 'today' && showAllPriorities && (
          <AllPrioritiesView
            onBack={() => setShowAllPriorities(false)}
            onEditPriority={openEditPriority}
            onNoteDeleted={handleNoteDeleted}
          />
        )}

        {activeTab === 'rutin' && (
          <RutinView
            onEditSchedule={openEditSchedule}
            onAddScheduleForDay={openAddScheduleForDay}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            selectedDate={selectedCalendarDate}
            onSelectDate={setSelectedCalendarDate}
            onEditSchedule={openEditSchedule}
            onEditPriority={openEditPriority}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            userName={userName}
            activeThemeId={themeId}
            onSaveUserName={handleSaveUserName}
            onSelectTheme={handleSelectTheme}
            onPushEnabledChange={setPushEnabled}
          />
        )}
      </main>

      <UndoToast
        visible={deletedNote !== null}
        message="Catatan dihapus"
        onUndo={handleUndoDeleteNote}
      />

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenQuickAdd={openQuickAdd}
      />

      <QuickAddSheet
        open={sheet.open}
        initialMode={sheet.initialMode}
        initialDueDate={sheet.initialDueDate}
        initialDayOfWeek={sheet.initialDayOfWeek}
        editingPriority={sheet.editingPriority}
        editingSchedule={sheet.editingSchedule}
        onClose={closeSheet}
      />
    </div>
  );
}
