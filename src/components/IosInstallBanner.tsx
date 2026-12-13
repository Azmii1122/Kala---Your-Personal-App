import { useEffect, useState } from 'react';
import { Share, X } from 'lucide-react';
import { db } from '../db';

const SETTING_KEY = 'ios_install_banner_dismissed';

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

export function IosInstallBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (isRunningStandalone()) {
      setVisible(false);
      return;
    }

    db.settings
      .get(SETTING_KEY)
      .then((entry) => {
        if (!cancelled && entry?.value !== true) {
          setVisible(true);
        }
      })
      .catch(() => {
        if (!cancelled) setVisible(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!visible) return null;

  const handleDismiss = async () => {
    setVisible(false);
    try {
      await db.settings.put({ key: SETTING_KEY, value: true });
    } catch {
      // Ignore storage failure
    }
  };

  return (
    <div
      role="status"
      className="mx-4 mb-4 bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-xl pl-3.5 pr-1.5 py-2 flex items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 shrink-0 rounded-lg bg-[var(--kala-bg)] border border-[var(--kala-border)] flex items-center justify-center text-[var(--kala-accent)]">
          <Share className="w-4 h-4" />
        </div>
        <p className="text-xs leading-snug text-[var(--kala-text)]">
          Buka di Safari &gt;{' '}
          <span className="font-semibold text-[var(--kala-accent)]">Share</span> &gt;{' '}
          <span className="font-semibold text-[var(--kala-accent)]">
            Add to Home Screen
          </span>{' '}
          untuk mode aplikasi penuh.
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Tutup panduan instalasi"
        className="min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center text-[var(--kala-muted)] active:text-[var(--kala-text)]"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
