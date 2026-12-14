import { useEffect, useState, type FormEvent } from 'react';
import { BookOpen, CheckSquare, Repeat, X } from 'lucide-react';
import {
  db,
  getScheduleCategory,
  type PriorityItem,
  type PriorityType,
  type RecurringSchedule,
} from '../db';
import {
  DAYS_SHORT_ID,
  WEEK_ORDER_MON_SUN,
  getTodayDateString,
  isPastLocalDate,
  isValidLocalDateString,
  isValidTimeRange,
  isValidTimeString,
} from '../utils/date';

export type QuickAddMode = 'priority' | 'course' | 'routine';

export interface QuickAddSheetProps {
  open: boolean;
  initialMode?: QuickAddMode;
  initialDueDate?: string;
  initialDayOfWeek?: number;
  editingPriority?: PriorityItem | null;
  editingSchedule?: RecurringSchedule | null;
  onClose: () => void;
}

interface FormErrors {
  title?: string;
  dueDate?: string;
  dueTime?: string;
  timeRange?: string;
  maxAbsences?: string;
}

export function QuickAddSheet({
  open,
  initialMode = 'priority',
  initialDueDate,
  initialDayOfWeek,
  editingPriority = null,
  editingSchedule = null,
  onClose,
}: QuickAddSheetProps) {
  const isEditing = Boolean(editingPriority || editingSchedule);
  const todayStr = getTodayDateString();

  const [mode, setMode] = useState<QuickAddMode>(initialMode);

  // Shared
  const [title, setTitle] = useState('');

  // Priority fields
  const [dueDate, setDueDate] = useState(() => getTodayDateString());
  const [dueTime, setDueTime] = useState('');
  const [priorityType, setPriorityType] = useState<PriorityType>('task');

  // Schedule fields (shared by course & routine)
  const [dayOfWeek, setDayOfWeek] = useState<number>(() => new Date().getDay());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [location, setLocation] = useState('');

  // Course-specific fields
  const [lecturer, setLecturer] = useState('');
  const [sks, setSks] = useState('3');
  const [maxAbsences, setMaxAbsences] = useState('3');

  const [errors, setErrors] = useState<FormErrors>({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    const currentToday = getTodayDateString();
    setErrors({});
    setIsSaving(false);

    if (editingPriority) {
      setMode('priority');
      setTitle(editingPriority.title);
      setDueDate(editingPriority.dueDate);
      setDueTime(editingPriority.dueTime ?? '');
      setPriorityType(editingPriority.type);
    } else if (editingSchedule) {
      const cat = getScheduleCategory(editingSchedule);
      setMode(cat);
      setTitle(editingSchedule.title);
      setDayOfWeek(editingSchedule.dayOfWeek);
      setStartTime(editingSchedule.startTime);
      setEndTime(editingSchedule.endTime);
      setLocation(editingSchedule.location ?? '');
      setLecturer(editingSchedule.lecturer ?? '');
      setSks(editingSchedule.sks ? String(editingSchedule.sks) : '');
      setMaxAbsences(String(editingSchedule.maxAbsences ?? 3));
    } else {
      setMode(initialMode);
      setTitle('');
      const safeInitialDate =
        initialDueDate &&
        isValidLocalDateString(initialDueDate) &&
        !isPastLocalDate(initialDueDate, currentToday)
          ? initialDueDate
          : currentToday;
      setDueDate(safeInitialDate);
      setDueTime('');
      setPriorityType('task');
      setDayOfWeek(initialDayOfWeek ?? new Date().getDay());
      setStartTime('09:00');
      setEndTime('10:30');
      setLocation('');
      setLecturer('');
      setSks('3');
      setMaxAbsences('3');
    }
  }, [open, editingPriority, editingSchedule, initialMode, initialDueDate, initialDayOfWeek]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const validateTimePair = (start: string, end: string): string | undefined => {
    if (!start || !end || !isValidTimeString(start) || !isValidTimeString(end)) {
      return 'Jam mulai dan jam selesai wajib diisi.';
    }
    if (!isValidTimeRange(start, end)) {
      return 'Jam selesai harus lebih akhir dari jam mulai (tidak boleh sama atau lebih awal).';
    }
    return undefined;
  };

  const validateDueDateValue = (val: string): string | undefined => {
    if (!val || !isValidLocalDateString(val)) {
      return 'Tanggal target wajib diisi.';
    }
    if (isPastLocalDate(val, todayStr)) {
      return 'Tanggal yang sudah lewat tidak boleh dipilih.';
    }
    return undefined;
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (title.trim().length === 0) {
      next.title = 'Judul tidak boleh kosong.';
    }

    if (mode === 'priority') {
      const dateErr = validateDueDateValue(dueDate);
      if (dateErr) next.dueDate = dateErr;
      if (dueTime.trim() !== '' && !isValidTimeString(dueTime.trim())) {
        next.dueTime = 'Format jam tidak valid (HH:mm).';
      }
    } else {
      const timeErr = validateTimePair(startTime, endTime);
      if (timeErr) next.timeRange = timeErr;

      if (mode === 'course') {
        const parsedMax = Number(maxAbsences);
        if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 20) {
          next.maxAbsences = 'Batas absen harus antara 1 sampai 20.';
        }
      }
    }

    return next;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSaving(true);
    try {
      const cleanTitle = title.trim();

      if (mode === 'priority') {
        const normalizedTime = dueTime.trim() === '' ? null : dueTime.trim();

        if (editingPriority && editingPriority.id !== undefined) {
          const nextProgress = priorityType === 'task' ? editingPriority.progress : 0;
          await db.priorities.update(editingPriority.id, {
            title: cleanTitle,
            type: priorityType,
            dueDate,
            dueTime: normalizedTime,
            progress: nextProgress,
            isCompleted: priorityType === 'task' ? nextProgress === 100 : false,
          });
        } else {
          await db.priorities.add({
            title: cleanTitle,
            type: priorityType,
            dueDate,
            dueTime: normalizedTime,
            progress: 0,
            isCompleted: false,
          });
        }
      } else {
        const isCourse = mode === 'course';
        const cleanLocation = location.trim() === '' ? undefined : location.trim();
        const cleanLecturer =
          isCourse && lecturer.trim() !== '' ? lecturer.trim() : undefined;
        const parsedSks =
          isCourse && sks.trim() !== '' && Number(sks) > 0
            ? Math.min(12, Math.round(Number(sks)))
            : undefined;
        const parsedMaxAbs = isCourse
          ? Math.max(1, Math.min(20, Math.round(Number(maxAbsences) || 3)))
          : undefined;

        if (editingSchedule && editingSchedule.id !== undefined) {
          await db.recurring_schedules.update(editingSchedule.id, {
            title: cleanTitle,
            category: isCourse ? 'course' : 'routine',
            dayOfWeek,
            startTime,
            endTime,
            location: cleanLocation,
            lecturer: cleanLecturer,
            sks: parsedSks,
            maxAbsences: parsedMaxAbs,
          });
        } else {
          await db.recurring_schedules.add({
            title: cleanTitle,
            category: isCourse ? 'course' : 'routine',
            dayOfWeek,
            startTime,
            endTime,
            location: cleanLocation,
            lecturer: cleanLecturer,
            sks: parsedSks,
            maxAbsences: parsedMaxAbs,
            skippedDates: [],
          });
        }
      }

      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const modeTabs: { id: QuickAddMode; label: string; icon: typeof CheckSquare }[] = [
    { id: 'priority', label: 'Prioritas', icon: CheckSquare },
    { id: 'course', label: 'Mata Kuliah', icon: BookOpen },
    { id: 'routine', label: 'Rutinitas', icon: Repeat },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Item' : 'Tambah Item Baru'}
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-0 md:p-4"
      style={{ backgroundColor: 'var(--kala-backdrop)' }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] md:max-w-[500px] kala-card rounded-t-3xl md:rounded-3xl px-5 pt-3 safe-bottom-sheet md:pb-6 max-h-[92dvh] overflow-y-auto"
      >
        {/* Top Handle (mobile) */}
        <div className="md:hidden w-10 h-1 rounded-full bg-[var(--kala-border)] mx-auto mb-4" />

        {/* Segmented Control or Edit Header */}
        {isEditing ? (
          <div className="flex items-center justify-between mb-4 pt-1">
            <h2 className="text-lg font-bold text-[var(--kala-text)]">
              {mode === 'priority'
                ? 'Edit Prioritas'
                : mode === 'course'
                  ? 'Edit Mata Kuliah'
                  : 'Edit Rutinitas Tambahan'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-[var(--kala-muted)] active:text-[var(--kala-text)]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="mb-5 pt-1">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-[var(--kala-text)]">
                Tambah Baru
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="hidden md:flex min-w-[40px] min-h-[40px] -mr-2 items-center justify-center rounded-xl text-[var(--kala-muted)] hover:text-[var(--kala-text)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="kala-recessed border border-[var(--kala-border)] rounded-2xl p-1 grid grid-cols-3 gap-1">
              {modeTabs.map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setMode(tab.id);
                      setErrors({});
                    }}
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[var(--kala-surface-alt)] text-[var(--kala-accent)] border border-[var(--kala-accent)]/40'
                        : 'text-[var(--kala-muted)] active:text-[var(--kala-text)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Title Field */}
          <div>
            <label
              htmlFor="kala-item-title"
              className="block text-xs font-medium text-[var(--kala-muted)] mb-1.5"
            >
              {mode === 'priority'
                ? 'Judul Tugas / Catatan'
                : mode === 'course'
                  ? 'Nama Mata Kuliah'
                  : 'Nama Rutinitas'}
            </label>
            <input
              id="kala-item-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              placeholder={
                mode === 'priority'
                  ? 'Contoh: Kumpul Laporan Praktikum...'
                  : mode === 'course'
                    ? 'Contoh: Basis Data, Kalkulus II...'
                    : 'Contoh: Olahraga Pagi, Rapat UKM...'
              }
              autoFocus
              className="w-full min-h-[50px] kala-recessed border rounded-2xl px-4 text-base text-[var(--kala-text)] placeholder:text-[var(--kala-muted)] focus:outline-none"
              style={{
                borderColor: errors.title ? 'var(--kala-urgent)' : 'var(--kala-border)',
              }}
            />
            {errors.title && (
              <p className="text-xs mt-1.5 px-1" style={{ color: 'var(--kala-urgent)' }}>
                {errors.title}
              </p>
            )}
          </div>

          {mode === 'priority' ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="kala-due-date"
                    className="block text-xs font-medium text-[var(--kala-muted)] mb-1.5"
                  >
                    Tanggal Tenggat
                  </label>
                  <input
                    id="kala-due-date"
                    type="date"
                    min={todayStr}
                    value={dueDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDueDate(val);
                      setErrors((prev) => ({
                        ...prev,
                        dueDate: validateDueDateValue(val),
                      }));
                    }}
                    className="w-full min-h-[48px] kala-recessed border rounded-2xl px-3.5 text-base text-[var(--kala-text)] tabular-nums focus:outline-none"
                    style={{
                      borderColor: errors.dueDate
                        ? 'var(--kala-urgent)'
                        : 'var(--kala-border)',
                    }}
                  />
                  {errors.dueDate && (
                    <p className="text-xs mt-1" style={{ color: 'var(--kala-urgent)' }}>
                      {errors.dueDate}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="kala-due-time"
                      className="block text-xs font-medium text-[var(--kala-muted)]"
                    >
                      Jam (Opsional)
                    </label>
                    {dueTime && (
                      <button
                        type="button"
                        onClick={() => setDueTime('')}
                        className="text-[11px] font-medium text-[var(--kala-accent)]"
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                  <input
                    id="kala-due-time"
                    type="time"
                    value={dueTime}
                    onChange={(e) => {
                      setDueTime(e.target.value);
                      if (errors.dueTime)
                        setErrors((prev) => ({ ...prev, dueTime: undefined }));
                    }}
                    className="w-full min-h-[48px] kala-recessed border rounded-2xl px-3.5 text-base text-[var(--kala-text)] tabular-nums focus:outline-none"
                    style={{
                      borderColor: errors.dueTime
                        ? 'var(--kala-urgent)'
                        : 'var(--kala-border)',
                    }}
                  />
                  {errors.dueTime && (
                    <p className="text-xs mt-1" style={{ color: 'var(--kala-urgent)' }}>
                      {errors.dueTime}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[var(--kala-muted)] mb-1.5">
                  Tipe
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPriorityType('task')}
                    className={`min-h-[56px] px-3 py-2.5 rounded-2xl border text-sm font-medium text-center leading-snug transition-colors ${
                      priorityType === 'task'
                        ? 'bg-[var(--kala-surface-alt)] border-[var(--kala-accent)] text-[var(--kala-accent)]'
                        : 'kala-recessed border-[var(--kala-border)] text-[var(--kala-muted)]'
                    }`}
                  >
                    Tugas (Progress Bar)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriorityType('note')}
                    className={`min-h-[56px] px-3 py-2.5 rounded-2xl border text-sm font-medium text-center leading-snug transition-colors ${
                      priorityType === 'note'
                        ? 'bg-[var(--kala-surface-alt)] border-[var(--kala-accent)] text-[var(--kala-accent)]'
                        : 'kala-recessed border-[var(--kala-border)] text-[var(--kala-muted)]'
                    }`}
                  >
                    Catatan Harian (Auto-hapus)
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Day of Week Selector */}
              <div>
                <p className="text-xs font-medium text-[var(--kala-muted)] mb-1.5">
                  Hari
                </p>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEK_ORDER_MON_SUN.map((dow) => {
                    const isSelected = dayOfWeek === dow;
                    return (
                      <button
                        key={dow}
                        type="button"
                        onClick={() => setDayOfWeek(dow)}
                        className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'bg-[var(--kala-surface-alt)] border-[var(--kala-accent)] text-[var(--kala-accent)]'
                            : 'kala-recessed border-[var(--kala-border)] text-[var(--kala-muted)]'
                        }`}
                      >
                        {DAYS_SHORT_ID[dow]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Start Time & End Time */}
              <div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="kala-start-time"
                      className="block text-xs font-medium text-[var(--kala-muted)] mb-1.5"
                    >
                      Jam Mulai
                    </label>
                    <input
                      id="kala-start-time"
                      type="time"
                      value={startTime}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        setStartTime(nextStart);
                        setErrors((prev) => ({
                          ...prev,
                          timeRange: validateTimePair(nextStart, endTime),
                        }));
                      }}
                      className="w-full min-h-[48px] kala-recessed border rounded-2xl px-3.5 text-base text-[var(--kala-text)] tabular-nums focus:outline-none"
                      style={{
                        borderColor: errors.timeRange
                          ? 'var(--kala-urgent)'
                          : 'var(--kala-border)',
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="kala-end-time"
                      className="block text-xs font-medium text-[var(--kala-muted)] mb-1.5"
                    >
                      Jam Selesai
                    </label>
                    <input
                      id="kala-end-time"
                      type="time"
                      min={startTime}
                      value={endTime}
                      onChange={(e) => {
                        const nextEnd = e.target.value;
                        setEndTime(nextEnd);
                        setErrors((prev) => ({
                          ...prev,
                          timeRange: validateTimePair(startTime, nextEnd),
                        }));
                      }}
                      className="w-full min-h-[48px] kala-recessed border rounded-2xl px-3.5 text-base text-[var(--kala-text)] tabular-nums focus:outline-none"
                      style={{
                        borderColor: errors.timeRange
                          ? 'var(--kala-urgent)'
                          : 'var(--kala-border)',
                      }}
                    />
                  </div>
                </div>
                {errors.timeRange && (
                  <p className="text-xs mt-1.5 px-1" style={{ color: 'var(--kala-urgent)' }}>
                    {errors.timeRange}
                  </p>
                )}
              </div>

              {/* Location / Room */}
              <div>
                <label
                  htmlFor="kala-location"
                  className="block text-xs font-medium text-[var(--kala-muted)] mb-1.5"
                >
                  {mode === 'course'
                    ? 'Ruang / Gedung (Opsional)'
                    : 'Lokasi / Catatan (Opsional)'}
                </label>
                <input
                  id="kala-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={
                    mode === 'course'
                      ? 'Contoh: Gedung FIT • Lab 3'
                      : 'Contoh: Taman Kota / Online'
                  }
                  className="w-full min-h-[48px] kala-recessed border border-[var(--kala-border)] rounded-2xl px-4 text-base text-[var(--kala-text)] placeholder:text-[var(--kala-muted)] focus:outline-none focus:border-[var(--kala-accent)]"
                />
              </div>

              {/* Extra Academic Fields for Mata Kuliah */}
              {mode === 'course' && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label
                      htmlFor="kala-lecturer"
                      className="block text-xs font-medium text-[var(--kala-muted)] mb-1.5"
                    >
                      Dosen Pengampu (Opsional)
                    </label>
                    <input
                      id="kala-lecturer"
                      type="text"
                      value={lecturer}
                      onChange={(e) => setLecturer(e.target.value)}
                      placeholder="Contoh: Dr. Hendra Pratama"
                      className="w-full min-h-[48px] kala-recessed border border-[var(--kala-border)] rounded-2xl px-4 text-base text-[var(--kala-text)] placeholder:text-[var(--kala-muted)] focus:outline-none focus:border-[var(--kala-accent)]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="kala-sks"
                        className="block text-xs font-medium text-[var(--kala-muted)] mb-1.5"
                      >
                        SKS (Opsional)
                      </label>
                      <input
                        id="kala-sks"
                        type="number"
                        min={1}
                        max={12}
                        inputMode="numeric"
                        value={sks}
                        onChange={(e) => setSks(e.target.value)}
                        placeholder="3"
                        className="w-full min-h-[48px] kala-recessed border border-[var(--kala-border)] rounded-2xl px-3.5 text-base text-[var(--kala-text)] tabular-nums focus:outline-none focus:border-[var(--kala-accent)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="kala-max-absences"
                        className="block text-xs font-medium text-[var(--kala-muted)] mb-1.5"
                      >
                        Batas Maks. Absen
                      </label>
                      <input
                        id="kala-max-absences"
                        type="number"
                        min={1}
                        max={20}
                        inputMode="numeric"
                        value={maxAbsences}
                        onChange={(e) => {
                          setMaxAbsences(e.target.value);
                          if (errors.maxAbsences) {
                            setErrors((prev) => ({ ...prev, maxAbsences: undefined }));
                          }
                        }}
                        className="w-full min-h-[48px] kala-recessed border rounded-2xl px-3.5 text-base text-[var(--kala-text)] tabular-nums focus:outline-none"
                        style={{
                          borderColor: errors.maxAbsences
                            ? 'var(--kala-urgent)'
                            : 'var(--kala-border)',
                        }}
                      />
                      {errors.maxAbsences && (
                        <p className="text-xs mt-1" style={{ color: 'var(--kala-urgent)' }}>
                          {errors.maxAbsences}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Save CTA Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full min-h-[52px] rounded-full kala-fab text-base font-bold active:scale-[0.98] disabled:opacity-50 transition-transform"
            >
              {isSaving
                ? 'Menyimpan...'
                : isEditing
                  ? 'Simpan Perubahan'
                  : mode === 'course'
                    ? 'Simpan Mata Kuliah'
                    : mode === 'routine'
                      ? 'Simpan Rutinitas'
                      : 'Simpan Prioritas'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
