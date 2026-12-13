import Dexie, { type EntityTable } from 'dexie';
import {
  addDaysToLocalDate,
  getDayOfWeekFromDateString,
  getTodayDateString,
  isValidLocalDateString,
  isValidTimeRange,
  isValidTimeString,
} from './utils/date';

export interface RecurringSchedule {
  id?: number;
  title: string;
  dayOfWeek: number; // 0=Sun..6=Sat
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  location?: string;
  skippedDates: string[]; // "YYYY-MM-DD"[]
}

export type PriorityType = 'task' | 'note';

export interface PriorityItem {
  id?: number;
  title: string;
  type: PriorityType;
  dueDate: string; // "YYYY-MM-DD"
  dueTime: string | null; // "HH:mm" | null
  progress: number; // 0-100
  isCompleted: boolean;
}

export interface SettingItem {
  key: string;
  value: unknown;
}

class KalaDatabase extends Dexie {
  recurring_schedules!: EntityTable<RecurringSchedule, 'id'>;
  priorities!: EntityTable<PriorityItem, 'id'>;
  settings!: EntityTable<SettingItem, 'key'>;

  constructor() {
    super('kala_local_db');
    this.version(1).stores({
      recurring_schedules: '++id, dayOfWeek, startTime',
      priorities: '++id, dueDate, type, isCompleted',
      settings: 'key',
    });
  }
}

export const db = new KalaDatabase();

export interface KalaBackupPayload {
  app: 'Kala';
  version: 1;
  exportedDate: string;
  recurring_schedules: Omit<RecurringSchedule, 'id'>[];
  priorities: Omit<PriorityItem, 'id'>[];
}

export async function exportDatabasePayload(): Promise<KalaBackupPayload> {
  const [schedules, priorities] = await Promise.all([
    db.recurring_schedules.toArray(),
    db.priorities.toArray(),
  ]);

  return {
    app: 'Kala',
    version: 1,
    exportedDate: getTodayDateString(),
    recurring_schedules: schedules.map(({ id: _id, ...rest }) => rest),
    priorities: priorities.map(({ id: _id, ...rest }) => rest),
  };
}

export interface ImportResult {
  schedulesCount: number;
  prioritiesCount: number;
}

export async function validateAndImportBackup(raw: unknown): Promise<ImportResult> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Format file JSON tidak valid.');
  }

  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.recurring_schedules) || !Array.isArray(obj.priorities)) {
    throw new Error('Struktur JSON harus memiliki array "recurring_schedules" dan "priorities".');
  }

  const validatedSchedules: Omit<RecurringSchedule, 'id'>[] = [];
  for (let i = 0; i < obj.recurring_schedules.length; i++) {
    const item = obj.recurring_schedules[i];
    if (!item || typeof item !== 'object') {
      throw new Error(`Jadwal rutin ke-${i + 1} tidak valid.`);
    }
    const s = item as Record<string, unknown>;
    const title = typeof s.title === 'string' ? s.title.trim() : '';
    if (!title) {
      throw new Error(`Jadwal rutin ke-${i + 1} memiliki judul kosong.`);
    }
    if (typeof s.dayOfWeek !== 'number' || !Number.isInteger(s.dayOfWeek) || s.dayOfWeek < 0 || s.dayOfWeek > 6) {
      throw new Error(`Jadwal rutin "${title}" memiliki dayOfWeek tidak valid (harus 0–6).`);
    }
    if (typeof s.startTime !== 'string' || typeof s.endTime !== 'string' || !isValidTimeRange(s.startTime, s.endTime)) {
      throw new Error(`Jadwal rutin "${title}" memiliki rentang waktu tidak valid.`);
    }
    const location =
      typeof s.location === 'string' && s.location.trim().length > 0 ? s.location.trim() : undefined;
    const rawSkipped = Array.isArray(s.skippedDates) ? s.skippedDates : [];
    const skippedDates: string[] = [];
    for (const d of rawSkipped) {
      if (typeof d !== 'string' || !isValidLocalDateString(d)) {
        throw new Error(`Jadwal rutin "${title}" memiliki skippedDates tidak valid.`);
      }
      if (!skippedDates.includes(d)) skippedDates.push(d);
    }

    validatedSchedules.push({
      title,
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      location,
      skippedDates,
    });
  }

  const validatedPriorities: Omit<PriorityItem, 'id'>[] = [];
  for (let i = 0; i < obj.priorities.length; i++) {
    const item = obj.priorities[i];
    if (!item || typeof item !== 'object') {
      throw new Error(`Prioritas ke-${i + 1} tidak valid.`);
    }
    const p = item as Record<string, unknown>;
    const title = typeof p.title === 'string' ? p.title.trim() : '';
    if (!title) {
      throw new Error(`Prioritas ke-${i + 1} memiliki judul kosong.`);
    }
    if (p.type !== 'task' && p.type !== 'note') {
      throw new Error(`Prioritas "${title}" memiliki tipe tidak valid (harus "task" atau "note").`);
    }
    if (typeof p.dueDate !== 'string' || !isValidLocalDateString(p.dueDate)) {
      throw new Error(`Prioritas "${title}" memiliki dueDate tidak valid (harus YYYY-MM-DD).`);
    }
    let dueTime: string | null = null;
    if (p.dueTime !== null && p.dueTime !== undefined && p.dueTime !== '') {
      if (typeof p.dueTime !== 'string' || !isValidTimeString(p.dueTime)) {
        throw new Error(`Prioritas "${title}" memiliki dueTime tidak valid (harus HH:mm).`);
      }
      dueTime = p.dueTime;
    }
    const rawProgress = typeof p.progress === 'number' && Number.isFinite(p.progress) ? p.progress : 0;
    const progress = p.type === 'task' ? Math.max(0, Math.min(100, Math.round(rawProgress))) : 0;
    const isCompleted = typeof p.isCompleted === 'boolean' ? p.isCompleted : progress === 100;

    validatedPriorities.push({
      title,
      type: p.type,
      dueDate: p.dueDate,
      dueTime,
      progress,
      isCompleted,
    });
  }

  await db.transaction('rw', db.recurring_schedules, db.priorities, async () => {
    await db.recurring_schedules.clear();
    await db.priorities.clear();
    if (validatedSchedules.length > 0) {
      await db.recurring_schedules.bulkAdd(validatedSchedules);
    }
    if (validatedPriorities.length > 0) {
      await db.priorities.bulkAdd(validatedPriorities);
    }
  });

  return {
    schedulesCount: validatedSchedules.length,
    prioritiesCount: validatedPriorities.length,
  };
}

/**
 * Optional helper triggered from Settings to populate realistic demo data relative to today.
 */
export async function seedSampleData(): Promise<void> {
  const today = getTodayDateString();
  const todayDow = getDayOfWeekFromDateString(today);
  const tomorrow = addDaysToLocalDate(today, 1);
  const in3Days = addDaysToLocalDate(today, 3);
  const in5Days = addDaysToLocalDate(today, 5);
  const in6Days = addDaysToLocalDate(today, 6);
  const in9Days = addDaysToLocalDate(today, 9);

  const sampleSchedules: Omit<RecurringSchedule, 'id'>[] = [
    {
      title: 'Olahraga Pagi',
      dayOfWeek: todayDow,
      startTime: '06:30',
      endTime: '07:30',
      location: 'Taman Kota',
      skippedDates: [],
    },
    {
      title: 'Kelas Basis Data',
      dayOfWeek: todayDow,
      startTime: '13:00',
      endTime: '14:30',
      location: 'Gedung Informatika, R. 302',
      skippedDates: [],
    },
    {
      title: 'Diskusi Proyek Akhir',
      dayOfWeek: todayDow,
      startTime: '16:00',
      endTime: '17:30',
      location: 'Perpustakaan Lt. 2',
      skippedDates: [],
    },
    {
      title: 'Rapat Mingguan Tim',
      dayOfWeek: (todayDow + 1) % 7,
      startTime: '09:30',
      endTime: '11:00',
      location: 'Ruang Meeting B',
      skippedDates: [],
    },
    {
      title: 'Praktikum Jaringan',
      dayOfWeek: (todayDow + 2) % 7,
      startTime: '13:30',
      endTime: '15:30',
      location: 'Lab Komputer 4',
      skippedDates: [],
    },
    {
      title: 'Review Mingguan',
      dayOfWeek: (todayDow + 4) % 7,
      startTime: '19:00',
      endTime: '20:00',
      location: 'Meja Kerja',
      skippedDates: [],
    },
  ];

  const samplePriorities: Omit<PriorityItem, 'id'>[] = [
    {
      title: 'Kumpul Laporan Praktikum',
      type: 'task',
      dueDate: tomorrow,
      dueTime: '23:59',
      progress: 60,
      isCompleted: false,
    },
    {
      title: 'Revisi Desain UI',
      type: 'task',
      dueDate: in3Days,
      dueTime: null,
      progress: 25,
      isCompleted: false,
    },
    {
      title: 'Beli map plastik',
      type: 'note',
      dueDate: today,
      dueTime: null,
      progress: 0,
      isCompleted: false,
    },
    {
      title: 'Siapkan Slide Presentasi',
      type: 'task',
      dueDate: in5Days,
      dueTime: '18:00',
      progress: 10,
      isCompleted: false,
    },
    {
      title: 'Kirim Berkas Administrasi',
      type: 'note',
      dueDate: in6Days,
      dueTime: null,
      progress: 0,
      isCompleted: false,
    },
    {
      title: 'Evaluasi Target Bulanan',
      type: 'task',
      dueDate: in9Days,
      dueTime: '20:00',
      progress: 0,
      isCompleted: false,
    },
  ];

  await db.transaction('rw', db.recurring_schedules, db.priorities, async () => {
    await db.recurring_schedules.bulkAdd(sampleSchedules);
    await db.priorities.bulkAdd(samplePriorities);
  });
}
