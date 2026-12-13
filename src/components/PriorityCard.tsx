import { Check, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { type PriorityItem } from '../db';
import { getPriorityUrgencyInfo } from '../utils/date';

interface PriorityCardProps {
  item: PriorityItem;
  todayStr: string;
  isMenuOpen: boolean;
  onToggleMenu: () => void;
  onEdit: (item: PriorityItem) => void;
  onDelete: (id?: number) => void;
  onProgressChange: (id: number | undefined, value: number) => void;
  onCheckNote: (note: PriorityItem) => void;
}

export function PriorityCard({
  item,
  todayStr,
  isMenuOpen,
  onToggleMenu,
  onEdit,
  onDelete,
  onProgressChange,
  onCheckNote,
}: PriorityCardProps) {
  const urgency = getPriorityUrgencyInfo(item.dueDate, item.dueTime, todayStr);

  if (item.type === 'note') {
    return (
      <div className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl relative pl-3 pr-2 py-2.5 flex items-center gap-2">
        {/* Left 3px Urgency Accent Bar */}
        <div
          className="w-[3px] absolute left-0 top-0 bottom-0 rounded-l-2xl"
          style={{ backgroundColor: urgency.urgencyColor }}
        />

        {/* Circular Checkbox (44x44 touch target) */}
        <button
          type="button"
          onClick={() => onCheckNote(item)}
          aria-label={`Selesaikan dan hapus catatan ${item.title}`}
          className="min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center shrink-0 group"
        >
          <span className="w-6 h-6 rounded-full border-[1.5px] border-[var(--kala-muted)] group-active:border-[var(--kala-accent)] group-active:bg-[var(--kala-surface-alt)] flex items-center justify-center transition-colors">
            <Check className="w-3.5 h-3.5 text-transparent group-active:text-[var(--kala-accent)]" />
          </span>
        </button>

        <div className="min-w-0 flex-1 py-1">
          <p className="text-[16px] font-semibold text-[var(--kala-text)] leading-snug break-words">
            {item.title}
          </p>
          <p className="text-xs text-[var(--kala-muted)] mt-1 tabular-nums">
            {urgency.dateTimeDisplay}
          </p>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-[var(--kala-bg)] border border-[var(--kala-border)] text-xs font-medium text-[var(--kala-muted)] shrink-0">
          Catatan
        </span>

        <div className="relative shrink-0">
          <button
            type="button"
            aria-label={`Menu untuk ${item.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu();
            }}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--kala-muted)] active:text-[var(--kala-text)]"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {isMenuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-11 z-20 w-40 bg-[var(--kala-bg)] border border-[var(--kala-border)] rounded-xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="w-full min-h-[44px] px-3.5 text-left text-sm text-[var(--kala-text)] flex items-center gap-2.5 active:bg-[var(--kala-surface)] border-b border-[var(--kala-border)]"
              >
                <Pencil className="w-4 h-4 text-[var(--kala-accent)]" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                className="w-full min-h-[44px] px-3.5 text-left text-sm flex items-center gap-2.5 active:bg-[var(--kala-surface)]"
                style={{ color: 'var(--kala-urgent)' }}
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Task Card with interactive progress slider
  return (
    <div className="bg-[var(--kala-surface)] border border-[var(--kala-border)] rounded-2xl relative pl-5 pr-4 pt-3.5 pb-2.5">
      {/* Left 3px Urgency Accent Bar */}
      <div
        className="w-[3px] absolute left-0 top-0 bottom-0 rounded-l-2xl"
        style={{ backgroundColor: urgency.urgencyColor }}
      />

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3
            className={`text-[16px] font-semibold leading-snug break-words ${
              item.progress === 100
                ? 'text-[var(--kala-muted)] line-through'
                : 'text-[var(--kala-text)]'
            }`}
          >
            {item.title}
          </h3>
          <p className="text-sm text-[var(--kala-muted)] mt-1 tabular-nums">
            {urgency.dateTimeDisplay}
          </p>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            aria-label={`Menu untuk ${item.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMenu();
            }}
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[var(--kala-muted)] active:text-[var(--kala-text)]"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {isMenuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-9 z-20 w-40 bg-[var(--kala-bg)] border border-[var(--kala-border)] rounded-xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="w-full min-h-[44px] px-3.5 text-left text-sm text-[var(--kala-text)] flex items-center gap-2.5 active:bg-[var(--kala-surface)] border-b border-[var(--kala-border)]"
              >
                <Pencil className="w-4 h-4 text-[var(--kala-accent)]" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                className="w-full min-h-[44px] px-3.5 text-left text-sm flex items-center gap-2.5 active:bg-[var(--kala-surface)]"
                style={{ color: 'var(--kala-urgent)' }}
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Range Slider (0–100%) */}
      <div className="mt-1 flex items-center gap-3">
        <div className="relative flex-1 min-h-[44px] flex items-center">
          <div className="w-full h-[6px] rounded-full bg-[var(--kala-border)] overflow-hidden pointer-events-none">
            <div
              className="h-full bg-[var(--kala-accent)]"
              style={{ width: `${item.progress}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={item.progress}
            aria-label={`Progress untuk ${item.title}`}
            onChange={(e) => onProgressChange(item.id, Number(e.target.value))}
            className="kala-slider absolute inset-0 w-full h-full bg-transparent"
          />
        </div>
        <span className="text-sm font-medium text-[var(--kala-accent)] tabular-nums w-11 text-right shrink-0">
          {item.progress}%
        </span>
      </div>
    </div>
  );
}
