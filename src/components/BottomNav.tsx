import {
  BookOpen,
  Calendar,
  CalendarCheck2,
  Flame,
  Plus,
  User,
} from 'lucide-react';
import { CalendarSun3DIcon } from './Icons3D';

export type ActiveTab = 'today' | 'rutin' | 'calendar' | 'profile';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenQuickAdd: () => void;
  userName?: string;
  userAvatarUrl?: string | null;
  cloudSynced?: boolean;
  currentStreak?: number;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  onOpenQuickAdd,
  userName = '',
  userAvatarUrl = null,
  cloudSynced = false,
  currentStreak = 0,
}: BottomNavProps) {
  const navItems: {
    id: ActiveTab;
    label: string;
    desktopLabel: string;
    icon: typeof CalendarCheck2;
  }[] = [
    { id: 'today', label: 'Today', desktopLabel: 'Hari Ini', icon: CalendarCheck2 },
    { id: 'rutin', label: 'Jadwal', desktopLabel: 'Kuliah & Rutin', icon: BookOpen },
    { id: 'calendar', label: 'Calendar', desktopLabel: 'Kalender', icon: Calendar },
    { id: 'profile', label: 'Profile', desktopLabel: 'Profil & Tema', icon: User },
  ];

  const renderMobileTab = (item: (typeof navItems)[number]) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectTab(item.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`min-h-[48px] py-1.5 rounded-2xl flex flex-col items-center justify-center gap-1 relative transition-colors ${
          isActive
            ? 'text-[var(--kala-accent)]'
            : 'text-[var(--kala-muted)] active:text-[var(--kala-text)]'
        }`}
      >
        <Icon className="w-[21px] h-[21px]" strokeWidth={isActive ? 2.3 : 1.8} />
        <span className={`text-[11px] leading-none ${isActive ? 'font-bold' : 'font-medium'}`}>
          {item.label}
        </span>
        {isActive && (
          <span
            aria-hidden="true"
            className="w-5 h-0.5 rounded-full kala-progress-fill mt-0.5"
          />
        )}
      </button>
    );
  };

  const cleanName = userName.trim();

  return (
    <>
      {/* Desktop & iPad Left Sidebar Rail (md and up) */}
      <aside
        aria-label="Navigasi Sidebar Kala"
        className="hidden md:flex fixed top-0 left-0 bottom-0 w-[236px] lg:w-[256px] z-30 p-4 flex-col justify-between bg-[var(--kala-bg)] border-r border-[var(--kala-border)]"
      >
        <div className="space-y-6">
          {/* Brand Header */}
          <div className="flex items-center gap-3 px-2 pt-2">
            <CalendarSun3DIcon size={34} />
            <div>
              <p className="text-lg font-extrabold tracking-tight text-[var(--kala-text)] leading-none">
                Kala
              </p>
              <p className="text-[11px] text-[var(--kala-muted)] mt-1">
                Personal Schedule v2
              </p>
            </div>
          </div>

          {/* Primary 3D Quick Add Button */}
          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="w-full min-h-[48px] px-4 rounded-2xl kala-fab text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <Plus className="w-5 h-5" strokeWidth={2.6} />
            <span>Tambah Baru</span>
          </button>

          {/* Navigation Items */}
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[46px] px-3.5 rounded-2xl flex items-center gap-3 text-sm transition-all ${
                    isActive
                      ? 'kala-card text-[var(--kala-accent)] font-bold border-[var(--kala-accent)]/40'
                      : 'text-[var(--kala-muted)] font-medium hover:text-[var(--kala-text)] hover:bg-[var(--kala-surface)]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                  <span>{item.desktopLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Profile & Streak Card */}
        <div className="space-y-2.5">
          <div className="kala-card rounded-2xl p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--kala-text)]">
              <Flame
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--kala-warning)' }}
              />
              <span>Chill Streak</span>
            </div>
            <span className="text-xs font-bold text-[var(--kala-accent)] tabular-nums">
              {currentStreak} Hari
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('profile')}
            className="w-full kala-pill rounded-2xl p-2.5 flex items-center gap-2.5 text-left active:scale-[0.98] transition-transform"
          >
            {userAvatarUrl ? (
              <img
                src={userAvatarUrl}
                alt={cleanName || 'Avatar'}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-xl object-cover border border-[var(--kala-border)] shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-[var(--kala-surface-alt)] border border-[var(--kala-border)] flex items-center justify-center text-sm font-bold text-[var(--kala-accent)] shrink-0">
                {cleanName ? cleanName[0].toUpperCase() : <User className="w-4 h-4" />}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[var(--kala-text)] truncate">
                {cleanName || 'Pengguna Kala'}
              </p>
              <p className="text-[11px] text-[var(--kala-muted)] truncate">
                {cloudSynced ? 'Cloud Sync Aktif' : 'Mode Lokal • Masuk Google'}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Floating 3D Bottom Dock (< md) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 px-3 safe-bottom pointer-events-none">
        <nav
          aria-label="Navigasi Utama"
          className="max-w-[410px] mx-auto mb-1 kala-dock rounded-[28px] px-2 py-1.5 grid grid-cols-5 items-center pointer-events-auto"
        >
          {renderMobileTab(navItems[0])}
          {renderMobileTab(navItems[1])}

          {/* Center Elevated 3D "+" Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenQuickAdd}
              aria-label="Tambah agenda, mata kuliah, atau prioritas"
              className="-mt-7 w-[58px] h-[58px] min-w-[58px] min-h-[58px] rounded-full kala-fab border-[4px] border-[var(--kala-bg)] flex items-center justify-center active:scale-95 transition-transform"
            >
              <Plus className="w-7 h-7" strokeWidth={2.6} />
            </button>
          </div>

          {renderMobileTab(navItems[2])}
          {renderMobileTab(navItems[3])}
        </nav>
      </div>
    </>
  );
}
