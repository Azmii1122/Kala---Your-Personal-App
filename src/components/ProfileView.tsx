import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  Database,
  Download,
  Palette,
  RefreshCw,
  Send,
  Share,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import {
  db,
  exportDatabasePayload,
  seedSampleData,
  validateAndImportBackup,
} from '../db';
import { getTimeGreeting, getTodayDateString } from '../utils/date';
import { KALA_THEMES, type ThemeId } from '../utils/themes';
import {
  disablePushNotifications,
  enablePushNotifications,
  getNotificationPermission,
  isIosDevice,
  loadPushSettings,
  savePushServerConfig,
  sendLocalBriefingPreview,
  sendRemoteTestPush,
  syncThinRoutinesToWorker,
} from '../utils/notifications';
import { isRunningStandalone } from './IosInstallBanner';

interface ProfileViewProps {
  userName: string;
  activeThemeId: ThemeId;
  onSaveUserName: (name: string) => Promise<void>;
  onSelectTheme: (themeId: ThemeId) => Promise<void>;
  onPushEnabledChange: (enabled: boolean) => void;
}

interface FeedbackMessage {
  type: 'success' | 'error';
  text: string;
}

export function ProfileView({
  userName,
  activeThemeId,
  onSaveUserName,
  onSelectTheme,
  onPushEnabledChange,
}: ProfileViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [nameInput, setNameInput] = useState(userName);
  const [nameSaved, setNameSaved] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);

  // Split Notification state
  const [pushEnabled, setPushEnabled] = useState(false);
  const [workerUrl, setWorkerUrl] = useState('');
  const [vapidPublicKey, setVapidPublicKey] = useState('');
  const [lastSyncedCount, setLastSyncedCount] = useState<number | null>(null);
  const [showWorkerConfig, setShowWorkerConfig] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<FeedbackMessage | null>(null);
  const [permState, setPermState] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );

  const schedulesCount = useLiveQuery(() => db.recurring_schedules.count(), []);
  const prioritiesCount = useLiveQuery(() => db.priorities.count(), []);

  useEffect(() => {
    setNameInput(userName);
  }, [userName]);

  useEffect(() => {
    let cancelled = false;
    loadPushSettings().then((s) => {
      if (cancelled) return;
      setPushEnabled(s.enabled);
      setWorkerUrl(s.workerUrl);
      setVapidPublicKey(s.vapidPublicKey);
      setLastSyncedCount(s.lastSyncedCount);
      if (!s.workerUrl) {
        setShowWorkerConfig(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const standalone = isRunningStandalone();
  const iosNeedsHomeScreen = isIosDevice() && !standalone;

  const greetingPreview = nameInput.trim()
    ? `${getTimeGreeting()}, ${nameInput.trim()}`
    : getTimeGreeting();

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    await onSaveUserName(cleaned);
    setNameSaved(true);
    window.setTimeout(() => setNameSaved(false), 2000);
  };

  const handleEnablePush = async () => {
    setPushBusy(true);
    setPushFeedback(null);
    try {
      const result = await enablePushNotifications(workerUrl, vapidPublicKey);
      setPushEnabled(true);
      setVapidPublicKey(result.vapidPublicKey);
      setLastSyncedCount(result.syncedRoutines);
      setPermState(getNotificationPermission());
      setShowWorkerConfig(false);
      onPushEnabledChange(true);
      setPushFeedback({
        type: 'success',
        text: `Notifikasi aktif! ${result.syncedRoutines} rutinitas tipis tersinkron ke Cloudflare KV. Prioritas tetap 100% lokal.`,
      });
    } catch (err) {
      setPermState(getNotificationPermission());
      setPushFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengaktifkan notifikasi.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    setPushFeedback(null);
    try {
      await disablePushNotifications();
      setPushEnabled(false);
      onPushEnabledChange(false);
      setPushFeedback({
        type: 'success',
        text: 'Notifikasi dinonaktifkan dan data subscription di Cloudflare KV telah dihapus.',
      });
    } catch (err) {
      setPushFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menonaktifkan notifikasi.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleManualSync = async () => {
    setPushBusy(true);
    setPushFeedback(null);
    try {
      await savePushServerConfig(workerUrl, vapidPublicKey);
      const count = await syncThinRoutinesToWorker();
      setLastSyncedCount(count);
      setPushFeedback({
        type: 'success',
        text: `Sinkronisasi selesai: ${count ?? 0} rutinitas tipis diperbarui di KV (0 prioritas dikirim).`,
      });
    } catch (err) {
      setPushFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal sinkronisasi rutinitas.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handlePreviewLocalBriefing = async () => {
    setPushBusy(true);
    setPushFeedback(null);
    try {
      await sendLocalBriefingPreview();
      setPermState(getNotificationPermission());
      setPushFeedback({
        type: 'success',
        text: 'Pratinjau Morning Briefing (dari IndexedDB lokal) telah dikirim.',
      });
    } catch (err) {
      setPermState(getNotificationPermission());
      setPushFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menampilkan pratinjau notifikasi.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleRemoteTest = async (mode: 'morning' | 'routine') => {
    setPushBusy(true);
    setPushFeedback(null);
    try {
      await sendRemoteTestPush(mode);
      setPushFeedback({
        type: 'success',
        text:
          mode === 'morning'
            ? 'Sinyal Morning Ping dikirim dari Cloudflare Worker!'
            : 'Test Pengingat Rutinitas dikirim dari Cloudflare Worker!',
      });
    } catch (err) {
      setPushFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengirim test push.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleExport = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const payload = await exportDatabasePayload();
      const jsonString = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStamp = getTodayDateString();
      a.href = url;
      a.download = `kala-backup-${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedback({
        type: 'success',
        text: `Berhasil mengunduh kala-backup-${dateStamp}.json.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengekspor data.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setFeedback(null);
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('File bukan JSON yang valid.');
      }

      const result = await validateAndImportBackup(parsed);
      setFeedback({
        type: 'success',
        text: `Data berhasil dipulihkan: ${result.schedulesCount} jadwal rutin dan ${result.prioritiesCount} prioritas.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengimpor file JSON.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSeedSample = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await seedSampleData();
      setFeedback({
        type: 'success',
        text: 'Data contoh berhasil ditambahkan ke perangkat lokal.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengisi data contoh.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResetAll = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await db.transaction('rw', db.recurring_schedules, db.priorities, async () => {
        await db.recurring_schedules.clear();
        await db.priorities.clear();
      });
      setConfirmReset(false);
      setFeedback({
        type: 'success',
        text: 'Seluruh jadwal rutin dan prioritas berhasil dihapus.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus data.',
      });
    } finally {
      setBusy(false);
    }
  };

  const initialChar = (nameInput.trim()[0] || 'K').toUpperCase();

  return (
    <div className="pb-28">
      {/* Header */}
      <header className="safe-top px-4 pb-4">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight text-[var(--kala-text)]">
          Profil
        </h1>
        <p className="text-sm text-[var(--kala-muted)] mt-1">
          Personalisasi, tema, notifikasi, & cadangan lokal
        </p>
      </header>

      <div className="px-4 space-y-5">
        {/* Personalization Card */}
        <section className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-4">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--kala-surface-alt)] border border-[var(--kala-border)] flex items-center justify-center text-lg font-bold text-[var(--kala-accent)] shrink-0">
              {nameInput.trim() ? initialChar : <User className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[var(--kala-muted)]">Pratinjau sapaan</p>
              <p className="text-base font-bold text-[var(--kala-text)] truncate">
                {greetingPreview}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveName} className="space-y-2.5">
            <label
              htmlFor="kala-profile-name"
              className="block text-xs font-medium text-[var(--kala-muted)]"
            >
              Nama Panggilan
            </label>
            <div className="flex items-center gap-2">
              <input
                id="kala-profile-name"
                type="text"
                maxLength={32}
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (nameSaved) setNameSaved(false);
                }}
                placeholder="Masukkan namamu..."
                className="flex-1 min-h-[48px] bg-[var(--kala-bg)] border border-[var(--kala-border)] rounded-xl px-3.5 text-base text-[var(--kala-text)] placeholder:text-[var(--kala-muted)] focus:outline-none focus:border-[var(--kala-accent)]"
              />
              <button
                type="submit"
                className="min-h-[48px] px-4 rounded-xl bg-[var(--kala-accent)] text-[var(--kala-accent-fg)] text-sm font-bold shrink-0 active:opacity-85"
              >
                {nameSaved ? 'Tersimpan' : 'Simpan'}
              </button>
            </div>
          </form>
        </section>

        {/* Split Notification (Hybrid Local-First Web Push) */}
        <section
          aria-labelledby="notification-section-heading"
          className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-4 space-y-3.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[var(--kala-accent)]" />
                <h2
                  id="notification-section-heading"
                  className="text-sm font-bold text-[var(--kala-text)]"
                >
                  Notifikasi (Split Hybrid)
                </h2>
              </div>
              <p className="text-xs text-[var(--kala-muted)] mt-1 leading-relaxed">
                Morning Briefing 07:00 WIB (baca lokal) &amp; pengingat 15 menit sebelum jadwal rutin.
              </p>
            </div>
            <span
              className="text-[11px] px-2.5 py-0.5 rounded-full border shrink-0 font-medium"
              style={{
                borderColor: pushEnabled ? 'var(--kala-safe)' : 'var(--kala-border)',
                color: pushEnabled ? 'var(--kala-safe)' : 'var(--kala-muted)',
              }}
            >
              {pushEnabled ? 'Aktif' : 'Nonaktif'}
            </span>
          </div>

          {/* Privacy Guarantee Pill */}
          <div className="bg-[var(--kala-bg)] border border-[var(--kala-border)] rounded-xl p-3 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[var(--kala-accent)] shrink-0 mt-0.5" />
            <p className="text-[11px] text-[var(--kala-muted)] leading-relaxed">
              <span className="text-[var(--kala-text)] font-semibold">Privasi terjaga:</span>{' '}
              Data Prioritas (tugas, progress, catatan) tetap 100% lokal di HP. Hanya judul &amp; jam jadwal rutin tipis yang disinkronkan ke Cloudflare KV.
            </p>
          </div>

          {/* iOS Standalone Requirement Notice */}
          {iosNeedsHomeScreen && (
            <div
              className="bg-[var(--kala-bg)] border rounded-xl p-3 text-xs text-[var(--kala-text)] leading-relaxed"
              style={{ borderColor: 'var(--kala-warning)' }}
            >
              Di iPhone, buka Kala dari ikon{' '}
              <span className="font-semibold">Home Screen</span> (Share &gt; Add to Home Screen) agar Web Push iOS dapat diaktifkan.
            </div>
          )}

          {/* Push Feedback Banner */}
          {pushFeedback && (
            <div
              role="alert"
              className="rounded-xl border p-3 flex items-start gap-2 text-xs leading-relaxed bg-[var(--kala-bg)] text-[var(--kala-text)]"
              style={{
                borderColor:
                  pushFeedback.type === 'success'
                    ? 'var(--kala-safe)'
                    : 'var(--kala-urgent)',
              }}
            >
              {pushFeedback.type === 'success' ? (
                <CheckCircle2
                  className="w-4 h-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--kala-safe)' }}
                />
              ) : (
                <AlertCircle
                  className="w-4 h-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--kala-urgent)' }}
                />
              )}
              <span>{pushFeedback.text}</span>
            </div>
          )}

          {/* Worker Configuration Toggle & Inputs */}
          <div>
            <button
              type="button"
              onClick={() => setShowWorkerConfig((v) => !v)}
              className="min-h-[44px] w-full flex items-center justify-between text-xs font-medium text-[var(--kala-muted)] active:text-[var(--kala-text)]"
            >
              <span>Konfigurasi Cloudflare Worker</span>
              <span className="text-[var(--kala-accent)]">
                {showWorkerConfig ? 'Sembunyikan' : workerUrl ? 'Ubah' : 'Atur'}
              </span>
            </button>

            {showWorkerConfig && (
              <div className="mt-2 space-y-2.5 pt-2 border-t border-[var(--kala-border)]">
                <div>
                  <label
                    htmlFor="kala-worker-url"
                    className="block text-xs text-[var(--kala-muted)] mb-1"
                  >
                    URL Cloudflare Worker
                  </label>
                  <input
                    id="kala-worker-url"
                    type="url"
                    value={workerUrl}
                    onChange={(e) => setWorkerUrl(e.target.value)}
                    placeholder="https://kala-push-worker.xxx.workers.dev"
                    className="w-full min-h-[48px] bg-[var(--kala-bg)] border border-[var(--kala-border)] rounded-xl px-3.5 text-base text-[var(--kala-text)] placeholder:text-[var(--kala-muted)] focus:outline-none focus:border-[var(--kala-accent)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="kala-vapid-key"
                    className="block text-xs text-[var(--kala-muted)] mb-1"
                  >
                    VAPID Public Key (Opsional, otomatis dari Worker)
                  </label>
                  <input
                    id="kala-vapid-key"
                    type="text"
                    value={vapidPublicKey}
                    onChange={(e) => setVapidPublicKey(e.target.value)}
                    placeholder="Otomatis diambil dari /api/health jika kosong"
                    className="w-full min-h-[48px] bg-[var(--kala-bg)] border border-[var(--kala-border)] rounded-xl px-3.5 text-base text-[var(--kala-text)] placeholder:text-[var(--kala-muted)] focus:outline-none focus:border-[var(--kala-accent)]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Primary Explicit Enable / Disable Button (Direct User Gesture for iOS Safari) */}
          {!pushEnabled ? (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleEnablePush}
              className="w-full min-h-[48px] px-4 rounded-full bg-[var(--kala-accent)] text-[var(--kala-accent-fg)] text-sm font-bold flex items-center justify-center gap-2 active:opacity-85 disabled:opacity-50"
            >
              <Bell className="w-4 h-4" />
              <span>{pushBusy ? 'Memproses...' : 'Aktifkan Notifikasi'}</span>
            </button>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[var(--kala-muted)] px-1 tabular-nums">
                <span>
                  Rutinitas tersinkron: {lastSyncedCount ?? schedulesCount ?? 0}
                </span>
                <span>Izin: {permState}</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={handleManualSync}
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--kala-bg)] border border-[var(--kala-border)] text-xs font-semibold text-[var(--kala-text)] flex items-center justify-center gap-1.5 active:border-[var(--kala-accent)] disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[var(--kala-accent)]" />
                  <span>Sinkron Rutin</span>
                </button>
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => handleRemoteTest('morning')}
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--kala-bg)] border border-[var(--kala-border)] text-xs font-semibold text-[var(--kala-text)] flex items-center justify-center gap-1.5 active:border-[var(--kala-accent)] disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5 text-[var(--kala-accent)]" />
                  <span>Tes Push Pagi</span>
                </button>
              </div>

              <button
                type="button"
                disabled={pushBusy}
                onClick={handleDisablePush}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[var(--kala-bg)] border border-[var(--kala-border)] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                style={{ color: 'var(--kala-urgent)' }}
              >
                <BellOff className="w-3.5 h-3.5" />
                <span>Nonaktifkan Notifikasi</span>
              </button>
            </div>
          )}

          {/* Local Preview Button (works immediately even without Worker deployed) */}
          <button
            type="button"
            disabled={pushBusy}
            onClick={handlePreviewLocalBriefing}
            className="w-full min-h-[44px] px-4 rounded-xl bg-[var(--kala-bg)] border border-[var(--kala-border)] text-xs font-medium text-[var(--kala-muted)] active:text-[var(--kala-text)] active:border-[var(--kala-accent)] disabled:opacity-50"
          >
            Pratinjau Morning Briefing (Lokal)
          </button>
        </section>

        {/* Theme Palette Picker */}
        <section aria-labelledby="theme-section-heading">
          <div className="flex items-center gap-2 mb-2.5 px-1">
            <Palette className="w-4 h-4 text-[var(--kala-accent)]" />
            <h2
              id="theme-section-heading"
              className="text-xs font-semibold uppercase tracking-wider text-[var(--kala-muted)]"
            >
              Tema Warna
            </h2>
          </div>

          <div className="space-y-2.5">
            {KALA_THEMES.map((theme) => {
              const isSelected = theme.id === activeThemeId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onSelectTheme(theme.id)}
                  aria-pressed={isSelected}
                  className={`w-full min-h-[64px] p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'bg-[var(--kala-surface-alt)] border-[var(--kala-accent)]'
                      : 'bg-[var(--kala-surface)] border-[var(--kala-border)] active:border-[var(--kala-accent)]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Flat Miniature Palette Swatch */}
                    <div
                      className="w-11 h-11 rounded-xl shrink-0 border flex items-center justify-center p-1.5"
                      style={{
                        backgroundColor: theme.bg,
                        borderColor: theme.border,
                      }}
                    >
                      <div className="w-full h-full grid grid-cols-2 gap-1">
                        <span
                          className="rounded-sm"
                          style={{ backgroundColor: theme.surface }}
                        />
                        <span
                          className="rounded-sm"
                          style={{ backgroundColor: theme.accent }}
                        />
                        <span
                          className="rounded-sm"
                          style={{ backgroundColor: theme.border }}
                        />
                        <span
                          className="rounded-sm"
                          style={{ backgroundColor: theme.text }}
                        />
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-[var(--kala-text)]">
                          {theme.name}
                        </p>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--kala-bg)] border border-[var(--kala-border)] text-[var(--kala-muted)]">
                          {theme.colorScheme === 'light' ? 'Terang' : 'Gelap'}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--kala-muted)] mt-0.5 truncate">
                        {theme.description}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`w-6 h-6 rounded-full shrink-0 border flex items-center justify-center ${
                      isSelected
                        ? 'bg-[var(--kala-accent)] border-[var(--kala-accent)] text-[var(--kala-accent-fg)]'
                        : 'border-[var(--kala-border)]'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Feedback Banner */}
        {feedback && (
          <div
            role="alert"
            className="rounded-2xl border p-3.5 flex items-start gap-2.5 text-xs leading-relaxed bg-[var(--kala-surface)] text-[var(--kala-text)]"
            style={{
              borderColor:
                feedback.type === 'success'
                  ? 'var(--kala-safe)'
                  : 'var(--kala-urgent)',
            }}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: 'var(--kala-safe)' }}
              />
            ) : (
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: 'var(--kala-urgent)' }}
              />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Local Storage Summary */}
        <section className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--kala-muted)] mb-2.5">
            <Database className="w-4 h-4 text-[var(--kala-accent)]" />
            <span>Penyimpanan Lokal (IndexedDB)</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[var(--kala-bg)] border border-[var(--kala-border)] rounded-xl p-3">
              <p className="text-xs text-[var(--kala-muted)]">Jadwal Rutin</p>
              <p className="text-xl font-bold text-[var(--kala-text)] tabular-nums mt-0.5">
                {schedulesCount ?? 0}
              </p>
            </div>
            <div className="bg-[var(--kala-bg)] border border-[var(--kala-border)] rounded-xl p-3">
              <p className="text-xs text-[var(--kala-muted)]">Prioritas</p>
              <p className="text-xl font-bold text-[var(--kala-text)] tabular-nums mt-0.5">
                {prioritiesCount ?? 0}
              </p>
            </div>
          </div>
        </section>

        {/* Backup & Restore */}
        <section className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--kala-muted)] px-1">
            Cadangan & Pemulihan
          </p>

          <button
            type="button"
            disabled={busy}
            onClick={handleExport}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[var(--kala-surface)] border border-[var(--kala-border)] text-[var(--kala-text)] text-sm font-semibold flex items-center justify-between active:border-[var(--kala-accent)] disabled:opacity-50"
          >
            <span className="flex items-center gap-3">
              <Download className="w-4 h-4 text-[var(--kala-accent)]" />
              <span>Export JSON</span>
            </span>
            <span className="text-xs font-normal text-[var(--kala-muted)]">
              Unduh cadangan
            </span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[var(--kala-surface)] border border-[var(--kala-border)] text-[var(--kala-text)] text-sm font-semibold flex items-center justify-between active:border-[var(--kala-accent)] disabled:opacity-50"
          >
            <span className="flex items-center gap-3">
              <Upload className="w-4 h-4" style={{ color: 'var(--kala-warning)' }} />
              <span>Import JSON</span>
            </span>
            <span className="text-xs font-normal text-[var(--kala-muted)]">
              Timpa data lokal
            </span>
          </button>
        </section>

        {/* Testing & Reset */}
        <section className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--kala-muted)] px-1">
            Data Uji Coba
          </p>

          <button
            type="button"
            disabled={busy}
            onClick={handleSeedSample}
            className="w-full min-h-[48px] px-4 rounded-2xl bg-[var(--kala-surface)] border border-[var(--kala-border)] text-[var(--kala-text)] text-sm font-semibold flex items-center justify-between active:border-[var(--kala-accent)] disabled:opacity-50"
          >
            <span className="flex items-center gap-3">
              <Sparkles className="w-4 h-4 text-[var(--kala-accent)]" />
              <span>Isi Data Contoh</span>
            </span>
            <span className="text-xs font-normal text-[var(--kala-muted)]">
              Untuk testing
            </span>
          </button>

          {!confirmReset ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmReset(true)}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[var(--kala-surface)] border border-[var(--kala-border)] text-sm font-semibold flex items-center justify-between active:border-[var(--kala-urgent)] disabled:opacity-50"
              style={{ color: 'var(--kala-urgent)' }}
            >
              <span className="flex items-center gap-3">
                <Trash2 className="w-4 h-4" />
                <span>Hapus Semua Data</span>
              </span>
            </button>
          ) : (
            <div
              className="bg-[var(--kala-surface)] border rounded-2xl p-3.5 space-y-3"
              style={{ borderColor: 'var(--kala-urgent)' }}
            >
              <p className="text-xs text-[var(--kala-text)]">
                Yakin ingin menghapus seluruh jadwal rutin dan prioritas? Tindakan ini tidak dapat dibatalkan.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] rounded-xl bg-[var(--kala-bg)] border border-[var(--kala-border)] text-xs font-semibold text-[var(--kala-text)]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetAll}
                  className="min-h-[44px] rounded-xl text-xs font-bold text-white"
                  style={{ backgroundColor: 'var(--kala-urgent)' }}
                >
                  Ya, Hapus Semua
                </button>
              </div>
            </div>
          )}
        </section>

        {/* iOS Install Guide */}
        <section className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="flex items-center gap-2 text-xs font-semibold text-[var(--kala-text)]">
              <Share className="w-3.5 h-3.5 text-[var(--kala-accent)]" />
              Instalasi iOS Safari PWA
            </span>
            <span
              className="text-[11px] px-2 py-0.5 rounded-full border"
              style={{
                borderColor: standalone ? 'var(--kala-safe)' : 'var(--kala-border)',
                color: standalone ? 'var(--kala-safe)' : 'var(--kala-muted)',
              }}
            >
              {standalone ? 'Mode Aplikasi' : 'Mode Browser'}
            </span>
          </div>
          <p className="text-xs text-[var(--kala-muted)] leading-relaxed">
            Buka di Safari &gt; ketuk tombol Share &gt; pilih{' '}
            <span className="text-[var(--kala-text)] font-medium">
              Add to Home Screen
            </span>{' '}
            agar Kala berjalan layar penuh tanpa bilah browser.
          </p>
        </section>
      </div>
    </div>
  );
}
