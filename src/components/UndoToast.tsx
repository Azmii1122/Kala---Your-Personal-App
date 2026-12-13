interface UndoToastProps {
  visible: boolean;
  message: string;
  onUndo: () => void;
}

export function UndoToast({ visible, message, onUndo }: UndoToastProps) {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-0 right-0 z-40 px-4 pointer-events-none"
      style={{
        bottom: 'calc(5.75rem + env(safe-area-inset-bottom))',
      }}
    >
      <div className="max-w-[398px] mx-auto pointer-events-auto bg-[var(--kala-surface)] border border-[var(--kala-accent)] rounded-xl pl-4 pr-2 py-1 flex items-center justify-between gap-3">
        <span className="text-sm text-[var(--kala-text)] font-medium truncate">
          {message}
        </span>
        <button
          type="button"
          onClick={onUndo}
          className="min-h-[44px] px-3 rounded-lg text-sm font-bold text-[var(--kala-accent)] active:bg-[var(--kala-surface-alt)] transition-colors shrink-0"
        >
          Batal
        </button>
      </div>
    </div>
  );
}
