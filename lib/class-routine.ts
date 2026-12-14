import type { RoutineDay, RoutineEntry, RoutinePeriod, SchoolClass, Teacher } from "@/lib/school-data";

export const ROUTINE_IMPORT_VERSION = "routine-2083-image-verified-v3";
export const ROUTINE_SEED_TIMESTAMP = "2026-08-27T00:00:00.000Z";
export const ROUTINE_TERMS = ["Term 1", "Term 2", "Term 3"] as const;
export const ROUTINE_DAYS: RoutineDay[] = ["All days", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export const ROUTINE_PERIODS: RoutinePeriod[] = [
  { id: "1", label: "First", time: "10:11–10:50" },
  { id: "2", label: "Second", time: "10:50–11:30" },
  { id: "3", label: "Third", time: "11:40–12:20" },
  { id: "4", label: "Fourth", time: "12:20–1:00" },
  { id: "5", label: "Fifth", time: "1:00–1:40" },
  { id: "6", label: "Sixth", time: "2:15–2:50" },
  { id: "7", label: "Seventh", time: "2:50–3:25" },
  { id: "8", label: "Eighth", time: "3:25–4:00" },
];

const ROUTINE_STAFF = [
  ["routine-chandra", "Chandra"],
  ["routine-basanta", "Basanta"],
  ["routine-home", "Home"],
  ["routine-sumanta", "Sumanta"],
  ["routine-tiji", "Tiji"],
  ["routine-mitra", "Mitra"],
  ["routine-paras", "Paras"],
  ["routine-vishnu", "Vishnu"],
  ["routine-suwas", "Suwas"],
  ["routine-kanchan", "Kanchan"],
  ["routine-bhawana", "Bhawana"],
  ["routine-nirmal-nepal", "Nirmal Nepal"],
  ["routine-nirmal-khanal", "Nirmal Khanal"],
  ["routine-sandip", "Sandip"],
  ["routine-poojan", "Poojan"],
  ["routine-surya", "Surya"],
  ["routine-narayan", "Narayan"],
] as const;

export const INITIAL_ROUTINE_TEACHERS: Teacher[] = ROUTINE_STAFF.map(([id, fullName]) => ({
  id,
  fullName,
  subject: "Routine 2083 staff",
  isAvailable: true,
  createdAt: "2083-05-11T00:00:00.000+05:45",
  updatedAt: "2083-05-11T00:00:00.000+05:45",
}));

const lesson = (classNumber: SchoolClass, period: string, subject: string, teacherIds: string[]): RoutineEntry => ({
  id: `routine-term-1-all-${classNumber}-${period}`,
  classNumber,
  term: "Term 1",
  day: "All days",
  period,
  subject,
  teacherIds,
  createdAt: ROUTINE_SEED_TIMESTAMP,
  updatedAt: ROUTINE_SEED_TIMESTAMP,
});

/**
 * Routine 2083 transcribed from the supplied class timetable. Where a cell
 * groups streams or subjects, every listed teacher is reserved for that period.
 */
export const CLASS_ROUTINE: RoutineEntry[] = [
  lesson(1, "1", "Nepali", ["routine-chandra"]),
  lesson(1, "2", "Science", ["routine-basanta"]),
  lesson(1, "3", "English", ["routine-sumanta"]),
  lesson(1, "4", "Serophero", ["routine-tiji"]),
  lesson(1, "5", "Optional English", ["routine-chandra"]),
  lesson(1, "6", "Local Studies (Classes 2–4) / Serophero (Classes 5–6)", ["routine-home", "routine-bhawana"]),
  lesson(1, "7", "Science", ["routine-basanta"]),

  lesson(2, "1", "Mathematics", ["routine-paras"]),
  lesson(2, "2", "Optional English", ["routine-vishnu"]),
  lesson(2, "3", "Local Studies (Classes 2–4) / Serophero (Classes 5–6)", ["routine-basanta", "routine-suwas"]),
  lesson(2, "4", "Serophero", ["routine-suwas"]),
  lesson(2, "5", "Science", ["routine-home"]),
  lesson(2, "6", "Optional English", ["routine-kanchan"]),
  lesson(2, "7", "Nepali", ["routine-chandra"]),

  lesson(3, "1", "Nepali", ["routine-bhawana"]),
  lesson(3, "2", "Science", ["routine-sumanta"]),
  lesson(3, "3", "English", ["routine-nirmal-nepal"]),
  lesson(3, "4", "Optional English", ["routine-nirmal-khanal"]),
  lesson(3, "5", "Local Studies (Classes 2–4) / Serophero (Classes 5–6)", ["routine-bhawana", "routine-kanchan"]),
  lesson(3, "6", "Mathematics", ["routine-basanta"]),
  lesson(3, "7", "Serophero", ["routine-kanchan"]),

  lesson(4, "1", "English", ["routine-sumanta"]),
  lesson(4, "2", "Mathematics", ["routine-tiji"]),
  lesson(4, "3", "Computer", ["routine-bhawana"]),
  lesson(4, "4", "Social Studies", ["routine-chandra"]),
  lesson(4, "5", "Health (Classes 2–3) / Local Studies (Classes 4–6)", ["routine-sumanta", "routine-suwas"]),
  lesson(4, "6", "Nepali", ["routine-chandra"]),
  lesson(4, "7", "Health (Classes 5–6) / Optional English (Classes 2–4)", ["routine-sumanta", "routine-nirmal-nepal"]),
  lesson(4, "8", "Science", ["routine-basanta"]),

  lesson(5, "1", "Nepali", ["routine-mitra"]),
  lesson(5, "2", "Social Studies", ["routine-suwas"]),
  lesson(5, "3", "Mathematics", ["routine-sandip"]),
  lesson(5, "4", "Computer", ["routine-kanchan"]),
  lesson(5, "5", "Science", ["routine-basanta"]),
  lesson(5, "6", "Health (Classes 5–6) / Local Studies (Classes 2–4)", ["routine-sumanta", "routine-suwas"]),
  lesson(5, "7", "English", ["routine-vishnu"]),
  lesson(5, "8", "Health (Classes 2–3) / Optional English (Classes 4–6)", ["routine-sumanta"]),

  lesson(6, "1", "English", ["routine-kanchan"]),
  lesson(6, "2", "Social Studies", ["routine-bhawana"]),
  lesson(6, "3", "Mathematics", ["routine-poojan"]),
  lesson(6, "4", "Nepali", ["routine-bhawana"]),
  lesson(6, "5", "Science", ["routine-poojan"]),
  lesson(6, "6", "Computer", ["routine-nirmal-nepal"]),
  lesson(6, "7", "Health", ["routine-paras"]),
  lesson(6, "8", "Local Studies (Classes 4–6) / Mathematics (Classes 2–3)", ["routine-suwas", "routine-tiji"]),

  lesson(7, "1", "Science", ["routine-poojan"]),
  lesson(7, "2", "Mathematics", ["routine-home"]),
  lesson(7, "3", "Nepali", ["routine-surya"]),
  lesson(7, "4", "Social Studies", ["routine-paras"]),
  lesson(7, "5", "Computer", ["routine-mitra"]),
  lesson(7, "6", "Local Studies (Classes 2–4) / Mathematics (Classes 5–6)", ["routine-surya", "routine-home"]),
  lesson(7, "7", "Health", ["routine-poojan"]),
  lesson(7, "8", "English", ["routine-kanchan"]),

  lesson(8, "1", "Mathematics", ["routine-tiji"]),
  lesson(8, "2", "Social Studies", ["routine-surya"]),
  lesson(8, "3", "Nepali", ["routine-mitra"]),
  lesson(8, "4", "Science", ["routine-basanta"]),
  lesson(8, "5", "English", ["routine-vishnu"]),
  lesson(8, "6", "Health", ["routine-paras"]),
  lesson(8, "7", "Computer", ["routine-home"]),
  lesson(8, "8", "Local Studies (Classes 4–6) / Mathematics (Classes 2–3)", ["routine-paras", "routine-tiji"]),

  lesson(9, "1", "Science", ["routine-basanta"]),
  lesson(9, "2", "Mathematics", ["routine-sandip"]),
  lesson(9, "3", "English", ["routine-vishnu"]),
  lesson(9, "4", "Social Studies", ["routine-nirmal-nepal"]),
  lesson(9, "5", "Nepali", ["routine-surya"]),
  lesson(9, "6", "Education / Accounting", ["routine-vishnu", "routine-tiji"]),
  lesson(9, "7", "Economics / Optional Mathematics", ["routine-nirmal-khanal", "routine-sandip"]),
  lesson(9, "8", "Social Studies / Nepali / English", ["routine-nirmal-nepal", "routine-surya", "routine-vishnu"]),

  lesson(10, "1", "Social Studies", ["routine-nirmal-nepal"]),
  lesson(10, "2", "Science", ["routine-paras"]),
  lesson(10, "3", "Mathematics", ["routine-home"]),
  lesson(10, "4", "Nepali", ["routine-surya"]),
  lesson(10, "5", "English", ["routine-narayan"]),
  lesson(10, "6", "Economics / Optional Mathematics", ["routine-nirmal-khanal", "routine-sandip"]),
  lesson(10, "7", "Education / Accounting", ["routine-mitra", "routine-tiji"]),
  lesson(10, "8", "Social Studies / Nepali / Education", ["routine-nirmal-nepal", "routine-surya", "routine-mitra"]),
];

/** Applies image-verified defaults without overwriting timetables that staff have edited. */
export function mergeVerifiedRoutineEntries(existing: RoutineEntry[]) {
  const defaults = new Map(CLASS_ROUTINE.map((entry) => [entry.id, entry]));
  const merged = existing.map((entry) => {
    const replacement = defaults.get(entry.id);
    return replacement && entry.updatedAt === ROUTINE_SEED_TIMESTAMP
      ? { ...replacement, createdAt: entry.createdAt }
      : entry;
  });
  const existingIds = new Set(merged.map((entry) => entry.id));
  return [...merged, ...CLASS_ROUTINE.filter((entry) => !existingIds.has(entry.id))];
}

export function getRoutineForTermDay(entries: RoutineEntry[], term: string, day: RoutineDay) {
  const termEntries = entries.filter((entry) => entry.term === term && (day === "All days" ? entry.day === "All days" : entry.day === "All days" || entry.day === day));
  const effectiveEntries = new Map<string, RoutineEntry>();
  termEntries.forEach((entry) => {
    const key = `${entry.classNumber}-${entry.period}`;
    const existing = effectiveEntries.get(key);
    if (!existing || (entry.day === day && existing.day === "All days")) effectiveEntries.set(key, entry);
  });
  return [...effectiveEntries.values()].sort((left, right) => left.classNumber - right.classNumber || Number(left.period) - Number(right.period));
}

export const getRoutineForClass = (entries: RoutineEntry[], classNumber: SchoolClass, term: string, day: RoutineDay) =>
  getRoutineForTermDay(entries, term, day).filter((entry) => entry.classNumber === classNumber);

export const getRoutineEntry = (entries: RoutineEntry[], classNumber: SchoolClass, period: string, term: string, day: RoutineDay) =>
  getRoutineForClass(entries, classNumber, term, day).find((entry) => entry.period === period);

export const getRoutinePeriod = (period: string) => ROUTINE_PERIODS.find((item) => item.id === period);
