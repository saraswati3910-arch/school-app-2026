import { parseSchoolState, type SchoolState } from "./school-data";

export const SCHOOL_BACKUP_VERSION = 1;

type SchoolBackupPayload = {
  backupVersion: number;
  exportedAt: string;
  schoolName: string;
  schoolAddress: string;
  state: SchoolState;
};

export function createSchoolBackup(state: SchoolState, schoolName: string, schoolAddress: string) {
  const payload: SchoolBackupPayload = {
    backupVersion: SCHOOL_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    schoolName,
    schoolAddress,
    state,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseSchoolBackup(raw: string): SchoolState {
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error("The selected backup file is not valid JSON.");
  }
  if (!payload || typeof payload !== "object") throw new Error("The backup file format is not recognized.");
  const candidate = payload as Partial<SchoolBackupPayload>;
  if (candidate.backupVersion !== SCHOOL_BACKUP_VERSION) {
    throw new Error("This backup was created by an incompatible school app version.");
  }
  if (!candidate.state || typeof candidate.state !== "object") throw new Error("The backup does not contain a school register.");
  const state = parseSchoolState(candidate.state);
  if (!Array.isArray(state.students) || !Array.isArray(state.teachers) || !Array.isArray(state.attendanceRecords)) {
    throw new Error("The backup is missing required school register data.");
  }
  return state;
}
