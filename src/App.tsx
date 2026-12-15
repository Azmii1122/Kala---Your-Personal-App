import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db,
  type PriorityItem,
  type RecurringSchedule,
  type ScheduleCategory,
} from './db';
import { formatLocalTimeString, getTodayDateString } from './utils/date';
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
import { computeChillStreak } from './utils/streak';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  SETTING_LAST_AUTH_USER_ID,
  clearLocalUserCache,
  extractCloudUserInfo,
  pullCloudToLocal,
  pushLocalToCloud,
  type CloudSyncStatus,
  type CloudUserInfo,
} from './utils/cloudSync';
import { BottomNav, type ActiveTab } from './components/BottomNav';
import { LoginScreen } from './components/LoginScreen';
import { CalendarSun3DIcon } from './components/Icons3D';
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

  // Supabase Auth & Hybrid Cloud Sync state
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [cloudUser, setCloudUser] = useState<CloudUserInfo | null>(null);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedTime, setLastSyncedTime] = useState<string | null>(null);

  const isHydratingFromCloudRef = useRef(false);
  const cloudReadyRef = useRef(false);
  const lastCloudSignatureRef = useRef<string | null>(null);

  const [sheet, setSheet] = useState<SheetConfig>({
    open: false,
    initialMode: 'priority',
    editingPriority: null,
    editingSchedule: null,
  });

  // Live Dexie watchers
  const watchedSchedules = useLiveQuery(() => db.recurring_schedules.toArray(), []);
  const watchedPriorities = useLiveQuery(() => db.priorities.toArray(), []);
  const watchedAbsences = useLiveQuery(() => db.course_absences.toArray(), []);
  const watchedLogs = useLiveQuery(() => db.activity_logs.toArray(), []);
  const lastPushRoutineSignatureRef = useRef<string | null>(null);

  const currentStreak = useMemo(
    () => computeChillStreak(watchedLogs ?? [], getTodayDateString()).currentStreak,
    [watchedLogs]
  );

  // Build deterministic signature of local data to detect changes for Cloud Auto-Sync
  const localDataSignature = useMemo(() => {
    if (
      watchedSchedules === undefined ||
      watchedPriorities === undefined ||
      watchedAbsences === undefined ||
      watchedLogs === undefined
    ) {
      return null;
    }
    return JSON.stringify({
      userName,
      themeId,
      watchedSchedules,
      watchedPriorities,
      watchedAbsences,
      watchedLogs,
    });
  }, [
    userName,
    themeId,
    watchedSchedules,
    watchedPriorities,
    watchedAbsences,
    watchedLogs,
  ]);

  useEffect(() => {
    applyThemeToDocument(getThemeById(themeId));
  }, [themeId]);

  // Hydrate local settings on mount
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
            // Ignore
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

  // Run initial cloud hydration (or first-time local-to-cloud migration) when user signs in
  const hydrateSessionFromCloud = useCallback(async (userInfo: CloudUserInfo) => {
    if (!navigator.onLine) {
      setSyncStatus('offline');
      cloudReadyRef.current = true;
      return;
    }

    setSyncStatus('syncing');
    setSyncError(null);
    isHydratingFromCloudRef.current = true;

    try {
      // Strict per-user local cache isolation if a different Google account signs in on the same device
      const lastUserEntry = await db.settings.get(SETTING_LAST_AUTH_USER_ID);
      const lastUserId =
        typeof lastUserEntry?.value === 'string' ? lastUserEntry.value : null;
      if (lastUserId && lastUserId !== userInfo.id) {
        await clearLocalUserCache();
      }

      const pullResult = await pullCloudToLocal(userInfo);
      if (pullResult.hadCloudData) {
        if (pullResult.profileName) {
          setUserName(pullResult.profileName);
        }
        setThemeId(pullResult.profileThemeId);
        try {
          window.localStorage.setItem(LS_THEME_CACHE, pullResult.profileThemeId);
        } catch {
          // Ignore
        }
      } else {
        // First time this Google account logs in: seamlessly migrate any existing local v1/v2 data to Supabase!
        const existingName = await db.settings.get(SETTING_USER_NAME);
        if (
          (!existingName || typeof existingName.value !== 'string' || !existingName.value.trim()) &&
          userInfo.fullName
        ) {
          setUserName(userInfo.fullName);
          await db.settings.put({ key: SETTING_USER_NAME, value: userInfo.fullName });
        }
        await pushLocalToCloud(userInfo);
      }

      await db.settings.put({ key: SETTING_LAST_AUTH_USER_ID, value: userInfo.id });
      setSyncStatus('synced');
      setLastSyncedTime(formatLocalTimeString(new Date()));
      cloudReadyRef.current = true;
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : 'Gagal sinkronisasi cloud.');
      cloudReadyRef.current = true;
    } finally {
      window.setTimeout(() => {
        isHydratingFromCloudRef.current = false;
      }, 400);
    }
  }, []);

  // Subscribe to Supabase Auth session state
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        if (data.session?.user) {
          const info = extractCloudUserInfo(data.session.user);
          setCloudUser(info);
          void hydrateSessionFromCloud(info);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session?.user) {
        const info = extractCloudUserInfo(session.user);
        setCloudUser(info);
        setAuthLoading(false);
        if (event === 'SIGNED_IN') {
          void hydrateSessionFromCloud(info);
        }
      } else {
        setCloudUser(null);
        setUserName('');
        setAuthLoading(false);
        cloudReadyRef.current = false;
        lastCloudSignatureRef.current = null;
        setSyncStatus('idle');
        setSyncError(null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [hydrateSessionFromCloud]);

  // Debounced automatic push to Supabase whenever local data changes while signed in
  useEffect(() => {
    if (!cloudUser || !cloudReadyRef.current || !localDataSignature) return;

    if (isHydratingFromCloudRef.current) {
      lastCloudSignatureRef.current = localDataSignature;
      return;
    }

    if (lastCloudSignatureRef.current === null) {
      lastCloudSignatureRef.current = localDataSignature;
      return;
    }
    if (lastCloudSignatureRef.current === localDataSignature) return;

    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    const timer = window.setTimeout(async () => {
      lastCloudSignatureRef.current = localDataSignature;
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        await pushLocalToCloud(cloudUser);
        setSyncStatus('synced');
        setLastSyncedTime(formatLocalTimeString(new Date()));
      } catch (err) {
        setSyncStatus('error');
        setSyncError(
          err instanceof Error ? err.message : 'Gagal menyimpan perubahan ke cloud.'
        );
      }
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [cloudUser, localDataSignature]);

  // Pull latest cloud state on window focus / reconnect for multi-device sync
  useEffect(() => {
    if (!cloudUser) return;

    const handleOnline = () => {
      void hydrateSessionFromCloud(cloudUser);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && cloudReadyRef.current) {
        void hydrateSessionFromCloud(cloudUser);
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [cloudUser, hydrateSessionFromCloud]);

  // Manual cloud sync controls in ProfileView
  const handleManualCloudSync = useCallback(async () => {
    if (!cloudUser) return;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      await pushLocalToCloud(cloudUser);
      setSyncStatus('synced');
      setLastSyncedTime(formatLocalTimeString(new Date()));
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : 'Gagal upload ke cloud.');
    }
  }, [cloudUser]);

  const handleManualCloudPull = useCallback(async () => {
    if (!cloudUser) return;
    await hydrateSessionFromCloud(cloudUser);
  }, [cloudUser, hydrateSessionFromCloud]);

  // Auto-sync minimalist thin routines to Cloudflare KV for 15-min push reminders
  useEffect(() => {
    if (!pushEnabled || watchedSchedules === undefined) return;

    const thinSignature = JSON.stringify(extractThinRoutines(watchedSchedules));
    if (lastPushRoutineSignatureRef.current === null) {
      lastPushRoutineSignatureRef.current = thinSignature;
      return;
    }
    if (lastPushRoutineSignatureRef.current === thinSignature) return;

    const timer = window.setTimeout(() => {
      lastPushRoutineSignatureRef.current = thinSignature;
      syncThinRoutinesToWorker().catch(() => {
        // Silent background retry next change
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

  // Micro-celebration / status toast
  const [celebrationMsg, setCelebrationMsg] = useState<string | null>(null);
  const celebTimerRef = useRef<number | null>(null);

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  const clearCelebTimer = useCallback(() => {
    if (celebTimerRef.current !== null) {
      window.clearTimeout(celebTimerRef.current);
      celebTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearUndoTimer();
      clearCelebTimer();
    };
  }, [clearUndoTimer, clearCelebTimer]);

  const handleNoteDeleted = useCallback(
    (note: PriorityItem) => {
      clearUndoTimer();
      clearCelebTimer();
      setCelebrationMsg(null);
      setDeletedNote(note);
      undoTimerRef.current = window.setTimeout(() => {
        setDeletedNote(null);
        undoTimerRef.current = null;
      }, 3000);
    },
    [clearUndoTimer, clearCelebTimer]
  );

  const handleCelebration = useCallback(
    (message: string) => {
      clearCelebTimer();
      setCelebrationMsg(message);
      celebTimerRef.current = window.setTimeout(() => {
        setCelebrationMsg(null);
        celebTimerRef.current = null;
      }, 3000);
    },
    [clearCelebTimer]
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
      initialMode: activeTab === 'rutin' ? 'course' : 'priority',
      initialDueDate:
        activeTab === 'calendar' ? selectedCalendarDate : getTodayDateString(),
      initialDayOfWeek: new Date().getDay(),
      editingPriority: null,
      editingSchedule: null,
    });
  };

  const openAddScheduleForDay = (
    dayOfWeek: number,
    category: ScheduleCategory = 'course'
  ) => {
    setSheet({
      open: true,
      initialMode: category,
      initialDayOfWeek: dayOfWeek,
      editingPriority: null,
      editingSchedule: null,
    });
  };

  const openEditSchedule = (schedule: RecurringSchedule) => {
    setSheet({
      open: true,
      initialMode: schedule.category === 'course' ? 'course' : 'routine',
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

  // Auth Gate: require one-time Google SSO before entering the app when Supabase is configured
  if (isSupabaseConfigured && authLoading) {
    return (
      <div className="min-h-dvh bg-[var(--kala-bg)] text-[var(--kala-text)] flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-14 h-14 rounded-2xl kala-pill flex items-center justify-center">
          <CalendarSun3DIcon size={34} />
        </div>
        <p className="text-sm font-semibold text-[var(--kala-muted)]">
          Memuat ruang Kala...
        </p>
      </div>
    );
  }

  if (isSupabaseConfigured && !cloudUser) {
    return <LoginScreen />;
  }

  return (
    <div className="min-h-dvh bg-[var(--kala-bg)] text-[var(--kala-text)]">
      <div className="md:pl-[236px] lg:pl-[256px] min-h-dvh">
        <main className="max-w-[430px] md:max-w-[1120px] mx-auto min-h-dvh relative">
          {activeTab === 'today' && !showAllPriorities && (
            <TodayView
              userName={userName}
              onOpenProfile={() => handleSelectTab('profile')}
              onOpenAllPriorities={() => setShowAllPriorities(true)}
              onOpenRutin={() => handleSelectTab('rutin')}
              onEditSchedule={openEditSchedule}
              onEditPriority={openEditPriority}
              onNoteDeleted={handleNoteDeleted}
              onCelebration={handleCelebration}
              onOpenQuickAdd={openQuickAdd}
            />
          )}

          {activeTab === 'today' && showAllPriorities && (
            <AllPrioritiesView
              onBack={() => setShowAllPriorities(false)}
              onEditPriority={openEditPriority}
              onNoteDeleted={handleNoteDeleted}
              onCelebration={handleCelebration}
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
              cloudUser={cloudUser}
              syncStatus={syncStatus}
              syncError={syncError}
              lastSyncedTime={lastSyncedTime}
              onSaveUserName={handleSaveUserName}
              onSelectTheme={handleSelectTheme}
              onPushEnabledChange={setPushEnabled}
              onManualCloudSync={handleManualCloudSync}
              onManualCloudPull={handleManualCloudPull}
            />
          )}
        </main>
      </div>

      {/* Note Undo Toast takes priority; otherwise show Chill Celebration Toast */}
      <UndoToast
        visible={deletedNote !== null}
        message="Catatan dihapus"
        onUndo={handleUndoDeleteNote}
      />

      <UndoToast
        visible={deletedNote === null && celebrationMsg !== null}
        message={celebrationMsg ?? ''}
      />

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenQuickAdd={openQuickAdd}
        userName={userName}
        userAvatarUrl={cloudUser?.avatarUrl ?? null}
        cloudSynced={cloudUser !== null}
        currentStreak={currentStreak}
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
