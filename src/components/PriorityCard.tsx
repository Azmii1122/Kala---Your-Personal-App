import { Check, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { type PriorityItem } from '../db';
import { getPriorityUrgencyInfo } from '../utils/date';
import {
  SafeTask3DIcon,
  UrgentPin3DIcon,
  WarningFolder3DIcon,
} from './Icons3D';

interface PriorityCardProps {
  item: PriorityItem;
  todayStr: string;
  isMenuOpen: boolean;
  onToggleMenu: () => void;
  onEdit: (item: PriorityItem) => void;
  onDelete: (id?: number) => void;
  onProgressChange: (id: number | undefined, value: number, prevValue: number) => void;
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

  const surfaceClass =
    urgency.diffDays <= 1
      ? 'kala-card-urgent'
      : urgency.diffDays <= 3
        ? 'kala-card-warning'
        : 'kala-card';

  if (item.type === 'note') {
    return (
      <div
        className={`${surfaceClass} rounded-[20px] h-full relative pl-3.5 pr-2 py-2.5 flex items-center gap-2`}
      >
        <div
          className="w-1 absolute left-0 top-3 bottom-3 rounded-r-full"
          style={{ backgroundColor: urgency.urgencyColor }}
        />

        <button
          type="button"
          onClick={() => onCheckNote(item)}
          aria-label={`Selesaikan dan hapus catatan ${item.title}`}
          className="min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center shrink-0 group"
        >
          <span className="w-6 h-6 rounded-full kala-recessed border border-[var(--kala-border)] group-active:border-[var(--kala-accent)] flex items-center justify-center transition-colors">
            <Check className="w-3.5 h-3.5 text-transparent group-active:text-[var(--kala-accent)]" />
          </span>
        </button>

        <div className="min-w-0 flex-1 py-1">
          <p className="text-[15px] font-semibold text-[var(--kala-text)] leading-snug break-words">
            {item.title}
          </p>
          <p className="text-xs text-[var(--kala-muted)] mt-1 tabular-nums">
            {urgency.dateTimeDisplay}
          </p>
        </div>

        <span className="px-2.5 py-1 rounded-full kala-recessed border border-[var(--kala-border)] text-[11px] font-semibold text-[var(--kala-muted)] shrink-0">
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
              className="absolute right-0 top-11 z-20 w-40 kala-card rounded-2xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="w-full min-h-[44px] px-3.5 text-left text-sm text-[var(--kala-text)] flex items-center gap-2.5 active:bg-[var(--kala-surface-alt)] border-b border-[var(--kala-border)]"
              >
                <Pencil className="w-4 h-4 text-[var(--kala-accent)]" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                className="w-full min-h-[44px] px-3.5 text-left text-sm flex items-center gap-2.5 active:bg-[var(--kala-surface-alt)]"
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

  // Task Card with 3D miniature icon + tactile recessed range slider
  return (
    <div className={`${surfaceClass} rounded-[18px] h-full flex flex-col justify-between relative pl-4 pr-4 pt-3.5 pb-2.5`}>
      <div
        className="w-1 absolute left-0 top-3 bottom-3 rounded-r-full"
        style={{ backgroundColor: urgency.urgencyColor }}
      />

      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {urgency.diffDays <= 1 ? (
            <UrgentPin3DIcon size={32} />
          ) : urgency.diffDays <= 3 ? (
            <WarningFolder3DIcon size={32} />
          ) : (
            <SafeTask3DIcon size={32} />
          )}

          <div className="min-w-0 flex-1">
            <h3
              className={`text-[15px] font-semibold leading-snug break-words ${
                item.progress === 100
                  ? 'text-[var(--kala-muted)] line-through'
                  : 'text-[var(--kala-text)]'
              }`}
            >
              {item.title}
            </h3>
            <p className="text-xs text-[var(--kala-muted)] mt-0.5 tabular-nums">
              {urgency.dateTimeDisplay}
            </p>
          </div>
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
              className="absolute right-0 top-9 z-20 w-40 kala-card rounded-2xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="w-full min-h-[44px] px-3.5 text-left text-sm text-[var(--kala-text)] flex items-center gap-2.5 active:bg-[var(--kala-surface-alt)] border-b border-[var(--kala-border)]"
              >
                <Pencil className="w-4 h-4 text-[var(--kala-accent)]" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => onDelete(item.id)}
                className="w-full min-h-[44px] px-3.5 text-left text-sm flex items-center gap-2.5 active:bg-[var(--kala-surface-alt)]"
                style={{ color: 'var(--kala-urgent)' }}
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Thick Tactile 3D Interactive Progress Slider */}
      <div className="mt-1.5 flex items-center gap-3">
        <div className="relative flex-1 min-h-[44px] flex items-center">
          <div className="w-full h-2.5 rounded-full kala-recessed overflow-hidden pointer-events-none">
            <div
              className="h-full rounded-full kala-progress-fill"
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
            onChange={(e) =>
              onProgressChange(item.id, Number(e.target.value), item.progress)
            }
            className="kala-slider absolute inset-0 w-full h-full"
          />
        </div>
        <span className="text-xs font-bold text-[var(--kala-accent)] tabular-nums w-10 text-right shrink-0">
          {item.progress}%
        </span>
      </div>
    </div>
  );
}
