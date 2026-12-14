import Dexie, { type EntityTable } from 'dexie';
import {
  addDaysToLocalDate,
  getDayOfWeekFromDateString,
  getTodayDateString,
  isValidLocalDateString,
  isValidTimeRange,
  isValidTimeString,
} from './utils/date';

export type ScheduleCategory = 'course' | 'routine';

export interface RecurringSchedule {
  id?: number;
  title: string;
  category?: ScheduleCategory; // 'course' (Mata Kuliah) | 'routine' (Rutinitas Tambahan)
  dayOfWeek: number; // 0=Sun..6=Sat
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  location?: string;
  lecturer?: string; // Khusus Mata Kuliah (opsional)
  sks?: number; // Khusus Mata Kuliah (opsional)
  maxAbsences?: number; // Batas maksimal absen (default 3 untuk Mata Kuliah)
  skippedDates: string[]; // "YYYY-MM-DD"[]
}

export type AbsenceReason = 'alfa' | 'izin' | 'sakit';

export interface CourseAbsence {
  id?: number;
  scheduleId: number;
  date: string; // "YYYY-MM-DD"
  reason: AbsenceReason;
  countsTowardLimit: boolean; // Apakah mengurangi jatah absen?
  note?: string;
}

export type DailyVibe = 'chill' | 'focus' | 'tired';

export interface ActivityLog {
  date: string; // PK "YYYY-MM-DD"
  completedCount: number;
  vibe?: DailyVibe;
  isFreezeDay?: boolean;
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
  course_absences!: EntityTable<CourseAbsence, 'id'>;
  activity_logs!: EntityTable<ActivityLog, 'date'>;

  constructor() {
    super('kala_local_db');

    this.version(1).stores({
      recurring_schedules: '++id, dayOfWeek, startTime',
      priorities: '++id, dueDate, type, isCompleted',
      settings: 'key',
    });

    // Non-destructive v2 upgrade: preserves all existing v1 user data intact!
    this.version(2)
      .stores({
        recurring_schedules: '++id, dayOfWeek, startTime, category',
        priorities: '++id, dueDate, type, isCompleted',
        settings: 'key',
        course_absences: '++id, scheduleId, date',
        activity_logs: 'date',
      })
      .upgrade((tx) => {
        return tx
          .table('recurring_schedules')
          .toCollection()
          .modify((sched: RecurringSchedule) => {
            if (!sched.category) {
              sched.category = 'routine';
            }
          });
      });
  }
}

export const db = new KalaDatabase();

export function getScheduleCategory(schedule: RecurringSchedule): ScheduleCategory {
  return schedule.category === 'course' ? 'course' : 'routine';
}

export interface KalaBackupPayload {
  app: 'Kala';
  version: 2;
  exportedDate: string;
  recurring_schedules: RecurringSchedule[];
  priorities: Omit<PriorityItem, 'id'>[];
  course_absences: Omit<CourseAbsence, 'id'>[];
  activity_logs: ActivityLog[];
}

export async function exportDatabasePayload(): Promise<KalaBackupPayload> {
  const [schedules, priorities, absences, logs] = await Promise.all([
    db.recurring_schedules.toArray(),
    db.priorities.toArray(),
    db.course_absences.toArray(),
    db.activity_logs.toArray(),
  ]);

  return {
    app: 'Kala',
    version: 2,
    exportedDate: getTodayDateString(),
    recurring_schedules: schedules,
    priorities: priorities.map(({ id: _id, ...rest }) => rest),
    course_absences: absences.map(({ id: _id, ...rest }) => rest),
    activity_logs: logs,
  };
}

export interface ImportResult {
  schedulesCount: number;
  prioritiesCount: number;
  absencesCount: number;
}

export async function validateAndImportBackup(raw: unknown): Promise<ImportResult> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Format file JSON tidak valid.');
  }

  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.recurring_schedules) || !Array.isArray(obj.priorities)) {
    throw new Error(
      'Struktur JSON harus memiliki array "recurring_schedules" dan "priorities".'
    );
  }

  const validatedSchedules: Array<{
    oldId?: number;
    data: Omit<RecurringSchedule, 'id'>;
  }> = [];

  for (let i = 0; i < obj.recurring_schedules.length; i++) {
    const item = obj.recurring_schedules[i];
    if (!item || typeof item !== 'object') {
      throw new Error(`Jadwal ke-${i + 1} tidak valid.`);
    }
    const s = item as Record<string, unknown>;
    const title = typeof s.title === 'string' ? s.title.trim() : '';
    if (!title) {
      throw new Error(`Jadwal ke-${i + 1} memiliki judul kosong.`);
    }
    if (
      typeof s.dayOfWeek !== 'number' ||
      !Number.isInteger(s.dayOfWeek) ||
      s.dayOfWeek < 0 ||
      s.dayOfWeek > 6
    ) {
      throw new Error(`Jadwal "${title}" memiliki dayOfWeek tidak valid (harus 0–6).`);
    }
    if (
      typeof s.startTime !== 'string' ||
      typeof s.endTime !== 'string' ||
      !isValidTimeRange(s.startTime, s.endTime)
    ) {
      throw new Error(`Jadwal "${title}" memiliki rentang waktu tidak valid.`);
    }

    const category: ScheduleCategory = s.category === 'course' ? 'course' : 'routine';
    const location =
      typeof s.location === 'string' && s.location.trim().length > 0
        ? s.location.trim()
        : undefined;
    const lecturer =
      category === 'course' && typeof s.lecturer === 'string' && s.lecturer.trim().length > 0
        ? s.lecturer.trim()
        : undefined;
    const sks =
      category === 'course' && typeof s.sks === 'number' && Number.isFinite(s.sks) && s.sks > 0
        ? Math.min(12, Math.round(s.sks))
        : undefined;
    const maxAbsences =
      category === 'course'
        ? typeof s.maxAbsences === 'number' && Number.isFinite(s.maxAbsences) && s.maxAbsences >= 1
          ? Math.min(20, Math.round(s.maxAbsences))
          : 3
        : undefined;

    const rawSkipped = Array.isArray(s.skippedDates) ? s.skippedDates : [];
    const skippedDates: string[] = [];
    for (const d of rawSkipped) {
      if (typeof d !== 'string' || !isValidLocalDateString(d)) {
        throw new Error(`Jadwal "${title}" memiliki skippedDates tidak valid.`);
      }
      if (!skippedDates.includes(d)) skippedDates.push(d);
    }

    validatedSchedules.push({
      oldId: typeof s.id === 'number' ? s.id : undefined,
      data: {
        title,
        category,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        location,
        lecturer,
        sks,
        maxAbsences,
        skippedDates,
      },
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
      throw new Error(`Prioritas "${title}" memiliki tipe tidak valid.`);
    }
    if (typeof p.dueDate !== 'string' || !isValidLocalDateString(p.dueDate)) {
      throw new Error(`Prioritas "${title}" memiliki dueDate tidak valid.`);
    }
    let dueTime: string | null = null;
    if (p.dueTime !== null && p.dueTime !== undefined && p.dueTime !== '') {
      if (typeof p.dueTime !== 'string' || !isValidTimeString(p.dueTime)) {
        throw new Error(`Prioritas "${title}" memiliki dueTime tidak valid.`);
      }
      dueTime = p.dueTime;
    }
    const rawProgress =
      typeof p.progress === 'number' && Number.isFinite(p.progress) ? p.progress : 0;
    const progress =
      p.type === 'task' ? Math.max(0, Math.min(100, Math.round(rawProgress))) : 0;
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

  const rawAbsences = Array.isArray(obj.course_absences) ? obj.course_absences : [];
  const rawLogs = Array.isArray(obj.activity_logs) ? obj.activity_logs : [];

  let importedAbsencesCount = 0;

  await db.transaction(
    'rw',
    [db.recurring_schedules, db.priorities, db.course_absences, db.activity_logs],
    async () => {
      await db.recurring_schedules.clear();
      await db.priorities.clear();
      await db.course_absences.clear();
      await db.activity_logs.clear();

      const idMap = new Map<number, number>();
      for (const entry of validatedSchedules) {
        const newId = await db.recurring_schedules.add(entry.data);
        if (entry.oldId !== undefined && typeof newId === 'number') {
          idMap.set(entry.oldId, newId);
        }
      }

      if (validatedPriorities.length > 0) {
        await db.priorities.bulkAdd(validatedPriorities);
      }

      for (const item of rawAbsences) {
        if (!item || typeof item !== 'object') continue;
        const a = item as Record<string, unknown>;
        if (typeof a.scheduleId !== 'number' || typeof a.date !== 'string') continue;
        if (!isValidLocalDateString(a.date)) continue;
        const mappedId = idMap.get(a.scheduleId);
        if (!mappedId) continue;
        const reason: AbsenceReason =
          a.reason === 'izin' || a.reason === 'sakit' ? a.reason : 'alfa';
        await db.course_absences.add({
          scheduleId: mappedId,
          date: a.date,
          reason,
          countsTowardLimit: a.countsTowardLimit !== false,
          note: typeof a.note === 'string' && a.note.trim() ? a.note.trim() : undefined,
        });
        importedAbsencesCount++;
      }

      for (const item of rawLogs) {
        if (!item || typeof item !== 'object') continue;
        const l = item as Record<string, unknown>;
        if (typeof l.date !== 'string' || !isValidLocalDateString(l.date)) continue;
        await db.activity_logs.put({
          date: l.date,
          completedCount:
            typeof l.completedCount === 'number' && Number.isFinite(l.completedCount)
              ? Math.max(0, Math.round(l.completedCount))
              : 0,
          vibe:
            l.vibe === 'chill' || l.vibe === 'focus' || l.vibe === 'tired'
              ? l.vibe
              : undefined,
          isFreezeDay: l.isFreezeDay === true,
        });
      }
    }
  );

  return {
    schedulesCount: validatedSchedules.length,
    prioritiesCount: validatedPriorities.length,
    absencesCount: importedAbsencesCount,
  };
}

/**
 * Optional helper triggered from Profile to populate realistic v2 demo data
 * (Courses + Absence tracking + Routines + Priorities + Chill Streak).
 */
export async function seedSampleData(): Promise<void> {
  const today = getTodayDateString();
  const todayDow = getDayOfWeekFromDateString(today);
  const yesterday = addDaysToLocalDate(today, -1);
  const twoDaysAgo = addDaysToLocalDate(today, -2);
  const tomorrow = addDaysToLocalDate(today, 1);
  const in3Days = addDaysToLocalDate(today, 3);
  const in5Days = addDaysToLocalDate(today, 5);
  const in6Days = addDaysToLocalDate(today, 6);
  const in9Days = addDaysToLocalDate(today, 9);

  await db.transaction(
    'rw',
    [db.recurring_schedules, db.priorities, db.course_absences, db.activity_logs],
    async () => {
      const basisDataId = await db.recurring_schedules.add({
        title: 'Kelas Basis Data',
        category: 'course',
        dayOfWeek: todayDow,
        startTime: '13:00',
        endTime: '14:30',
        location: 'Gedung FIT • Lab 3',
        lecturer: 'Dr. Hendra Pratama',
        sks: 3,
        maxAbsences: 3,
        skippedDates: [],
      });

      const algoId = await db.recurring_schedules.add({
        title: 'Algoritma & Struktur Data',
        category: 'course',
        dayOfWeek: (todayDow + 1) % 7,
        startTime: '09:30',
        endTime: '11:10',
        location: 'Gedung Informatika, R. 204',
        lecturer: 'Bu Rina Wijaya, M.T.',
        sks: 4,
        maxAbsences: 3,
        skippedDates: [],
      });

      await db.recurring_schedules.bulkAdd([
        {
          title: 'Olahraga Pagi',
          category: 'routine',
          dayOfWeek: todayDow,
          startTime: '06:30',
          endTime: '07:30',
          location: 'Taman Kota',
          skippedDates: [],
        },
        {
          title: 'Asistensi Proyek Akhir',
          category: 'routine',
          dayOfWeek: todayDow,
          startTime: '16:00',
          endTime: '17:15',
          location: 'Perpustakaan Lt. 2',
          skippedDates: [],
        },
        {
          title: 'Interaksi Manusia & Komputer',
          category: 'course',
          dayOfWeek: (todayDow + 2) % 7,
          startTime: '13:30',
          endTime: '15:10',
          location: 'Lab Desain UI Lt. 3',
          lecturer: 'Pak Dimas Nugroho',
          sks: 3,
          maxAbsences: 3,
          skippedDates: [],
        },
        {
          title: 'Review Mingguan',
          category: 'routine',
          dayOfWeek: (todayDow + 4) % 7,
          startTime: '19:00',
          endTime: '20:00',
          location: 'Meja Kerja',
          skippedDates: [],
        },
      ]);

      // Sample absence history so user can immediately see safe vs warning quota
      if (typeof basisDataId === 'number') {
        await db.course_absences.add({
          scheduleId: basisDataId,
          date: addDaysToLocalDate(today, -7),
          reason: 'izin',
          countsTowardLimit: true,
          note: 'Keperluan keluarga',
        });
      }
      if (typeof algoId === 'number') {
        await db.course_absences.bulkAdd([
          {
            scheduleId: algoId,
            date: addDaysToLocalDate(today, -13),
            reason: 'alfa',
            countsTowardLimit: true,
            note: 'Telat bangun',
          },
          {
            scheduleId: algoId,
            date: addDaysToLocalDate(today, -6),
            reason: 'izin',
            countsTowardLimit: true,
            note: 'Lomba kampus',
          },
        ]);
      }

      await db.priorities.bulkAdd([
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
      ]);

      // Sample 3-day chill streak
      await db.activity_logs.bulkPut([
        { date: twoDaysAgo, completedCount: 2, vibe: 'focus' },
        { date: yesterday, completedCount: 1, vibe: 'chill' },
        { date: today, completedCount: 1, vibe: 'focus' },
      ]);
    }
  );
}
