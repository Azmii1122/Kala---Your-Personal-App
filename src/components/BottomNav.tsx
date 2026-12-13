import { Calendar, CalendarCheck2, Plus, Repeat, User } from 'lucide-react';

export type ActiveTab = 'today' | 'rutin' | 'calendar' | 'profile';

interface BottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenQuickAdd: () => void;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  onOpenQuickAdd,
}: BottomNavProps) {
  const renderTabButton = (
    id: ActiveTab,
    label: string,
    Icon: typeof CalendarCheck2
  ) => {
    const isActive = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectTab(id)}
        aria-current={isActive ? 'page' : undefined}
        className={`min-h-[48px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors ${
          isActive
            ? 'text-[var(--kala-accent)]'
            : 'text-[var(--kala-muted)] active:text-[var(--kala-text)]'
        }`}
      >
        <Icon className="w-[21px] h-[21px]" strokeWidth={isActive ? 2.2 : 1.8} />
        <span className={`text-[11px] leading-none ${isActive ? 'font-semibold' : 'font-medium'}`}>
          {label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Navigasi Utama"
      className="fixed bottom-0 left-0 right-0 z-30 bg-[var(--kala-bg)] border-t border-[var(--kala-border)] safe-bottom"
    >
      <div className="max-w-[430px] mx-auto px-2 pt-1.5 pb-1 grid grid-cols-5 items-center">
        {renderTabButton('today', 'Today', CalendarCheck2)}
        {renderTabButton('rutin', 'Rutin', Repeat)}

        {/* Center prominent Quick Add button */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onOpenQuickAdd}
            aria-label="Tambah agenda atau prioritas"
            className="-mt-6 w-[60px] h-[60px] min-w-[60px] min-h-[60px] rounded-full bg-[var(--kala-accent)] text-[var(--kala-accent-fg)] border-[4px] border-[var(--kala-bg)] flex items-center justify-center active:opacity-85 transition-opacity"
          >
            <Plus className="w-7 h-7" strokeWidth={2.6} />
          </button>
        </div>

        {renderTabButton('calendar', 'Calendar', Calendar)}
        {renderTabButton('profile', 'Profile', User)}
      </div>
    </nav>
  );
}
