interface UndoToastProps {
  visible: boolean;
  message: string;
  onUndo?: () => void;
  actionLabel?: string;
}

export function UndoToast({
  visible,
  message,
  onUndo,
  actionLabel = 'Batal',
}: UndoToastProps) {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-0 right-0 md:left-[236px] lg:left-[256px] z-40 px-4 pointer-events-none bottom-[calc(6.25rem+env(safe-area-inset-bottom))] md:bottom-6"
    >
      <div className="max-w-[410px] mx-auto pointer-events-auto kala-card border-[var(--kala-accent)] rounded-2xl pl-4 pr-2 py-1.5 flex items-center justify-between gap-3">
        <span className="text-sm text-[var(--kala-text)] font-medium">
          {message}
        </span>
        {onUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="min-h-[44px] px-3 rounded-xl text-sm font-bold text-[var(--kala-accent)] active:bg-[var(--kala-surface-alt)] transition-colors shrink-0"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
