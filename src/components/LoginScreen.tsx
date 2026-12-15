import { useState } from 'react';
import { AlertCircle, BookOpen, Cloud, ShieldCheck } from 'lucide-react';
import { signInWithGoogle } from '../utils/cloudSync';
import { CalendarSun3DIcon } from './Icons3D';

export function LoginScreen() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka login Google.');
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--kala-bg)] text-[var(--kala-text)] flex items-center justify-center p-5 relative overflow-hidden">
      {/* Subtle ambient glow behind card */}
      <div
        aria-hidden="true"
        className="kala-ambient-glow absolute inset-0 pointer-events-none"
      />

      <div className="w-full max-w-[400px] kala-card-hero rounded-[28px] p-6 sm:p-7 relative z-10 space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-[22px] kala-pill flex items-center justify-center mb-4">
            <CalendarSun3DIcon size={38} />
          </div>
          <h1 className="text-[28px] font-extrabold tracking-tight text-[var(--kala-text)] leading-none">
            Kala
          </h1>
          <p className="text-sm text-[var(--kala-muted)] mt-2.5 leading-relaxed max-w-[290px]">
            Kelola jadwal kuliah, batas absen, rutinitas, dan prioritas di satu ruang yang tenang.
          </p>
        </div>

        {/* Key Highlights */}
        <div className="space-y-2.5">
          <div className="kala-recessed border border-[var(--kala-border)] rounded-2xl px-3.5 py-2.5 flex items-center gap-3">
            <Cloud className="w-4 h-4 text-[var(--kala-accent)] shrink-0" />
            <span className="text-xs text-[var(--kala-text)]">
              Sinkron otomatis di iPhone, Android, iPad, &amp; Laptop
            </span>
          </div>
          <div className="kala-recessed border border-[var(--kala-border)] rounded-2xl px-3.5 py-2.5 flex items-center gap-3">
            <BookOpen className="w-4 h-4 text-[var(--kala-accent)] shrink-0" />
            <span className="text-xs text-[var(--kala-text)]">
              Jadwal Mata Kuliah + Tracker Jatah Tidak Hadir
            </span>
          </div>
          <div className="kala-recessed border border-[var(--kala-border)] rounded-2xl px-3.5 py-2.5 flex items-center gap-3">
            <ShieldCheck className="w-4 h-4 text-[var(--kala-accent)] shrink-0" />
            <span className="text-xs text-[var(--kala-text)]">
              Data terisolasi penuh &amp; aman per akun Google
            </span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border p-3 flex items-start gap-2 text-xs leading-relaxed kala-recessed text-[var(--kala-text)]"
            style={{ borderColor: 'var(--kala-urgent)' }}
          >
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5"
              style={{ color: 'var(--kala-urgent)' }}
            />
            <span>{error}</span>
          </div>
        )}

        {/* Single-Tap Google SSO Button */}
        <div className="space-y-3 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={handleLogin}
            className="w-full min-h-[54px] px-5 rounded-full kala-fab text-[15px] font-bold flex items-center justify-center gap-2.5 active:scale-[0.98] disabled:opacity-55 transition-transform"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.24-.92 2.29-1.96 2.99v2.48h3.17c1.86-1.71 2.93-4.23 2.93-7.21 0-.42-.04-.83-.23-1.24z"
              />
              <path
                fill="currentColor"
                d="M12.17 22c2.65 0 4.88-.88 6.51-2.38l-3.17-2.48c-.88.59-2 .94-3.34.94-2.57 0-4.74-1.73-5.52-4.06H3.38v2.56C5 19.81 8.33 22 12.17 22z"
              />
              <path
                fill="currentColor"
                d="M6.65 14.02c-.2-.59-.31-1.22-.31-1.87s.11-1.28.31-1.87V7.72H3.38A9.85 9.85 0 0 0 2.33 12.15c0 1.59.38 3.09 1.05 4.43l3.27-2.56z"
              />
              <path
                fill="currentColor"
                d="M12.17 6.22c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.04 3.27 14.82 2.3 12.17 2.3 8.33 2.3 5 4.49 3.38 7.72l3.27 2.56c.78-2.33 2.95-4.06 5.52-4.06z"
              />
            </svg>
            <span>{busy ? 'Mengarahkan ke Google...' : 'Masuk dengan Google'}</span>
          </button>

          <p className="text-[11px] text-center text-[var(--kala-muted)] leading-relaxed px-2">
            Cukup sekali masuk. Jika perangkat ini sudah memiliki data lokal sebelumnya, data otomatis dipindahkan ke akun Google-mu.
          </p>
        </div>
      </div>
    </div>
  );
}
