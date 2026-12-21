import { parseSchoolState, type SchoolState, type Student } from "./school-data";

export type LegacyImportCounts = Record<string, { added: number; matched: number }>;

export type LegacyImportPlan = {
  state: SchoolState;
  sourceFingerprint: string;
  counts: LegacyImportCounts;
  totalAdded: number;
  totalMatched: number;
};

const ARRAY_FIELDS = [
  "students", "teachers", "attendanceRecords", "proxyAssignments", "routineEntries",
  "examSubjects", "examRecords", "continuousAssessments", "marksPermissions",
  "assessmentPermissions", "promotionHistory", "activityEntries", "feeHeads",
  "classFeeStructures", "studentFeeAdjustments", "feePayments",
] as const;

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const normalize = (value: unknown) =>
  String(value ?? "").trim().toLocaleLowerCase().replace(/\s+/g, " ");

function fingerprint(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function unwrapLegacyState(raw: unknown): Record<string, unknown> {
  let current: unknown = raw;
  for (let depth = 0; depth < 5 && isObject(current); depth += 1) {
    const object = current;
    const hasSchoolArrays = ARRAY_FIELDS.some((key) => Array.isArray(object[key]));
    if (hasSchoolArrays) return object;
    const next = object.state ?? object.schoolState ?? object.schoolData ?? object.data ?? object.backup;
    if (!isObject(next)) break;
    current = next;
  }
  if (!isObject(current)) throw new Error("The selected file is not a valid school backup.");
  if (!ARRAY_FIELDS.some((key) => Array.isArray(current[key]))) {
    throw new Error("This file does not contain a supported school-data backup. Please export the old app's JSON backup.");
  }
  return current;
}

export function parseLegacyBackup(jsonText: string): { state: SchoolState; sourceFingerprint: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error("The backup file is not valid JSON. The original file has not been changed.");
  }
  const unwrapped = unwrapLegacyState(raw);
  const hasRecords = ARRAY_FIELDS.some((key) => Array.isArray(unwrapped[key]) && (unwrapped[key] as unknown[]).length > 0);
  if (!hasRecords) throw new Error("The selected backup contains no school records.");
  return {
    state: parseSchoolState(unwrapped),
    sourceFingerprint: fingerprint(JSON.stringify(raw)),
  };
}

function legacyId(kind: string, source: string, oldId: string, index: number): string {
  const safeId = normalize(oldId).replace(/[^a-z0-9_-]/g, "-").slice(0, 55) || String(index + 1);
  return ("old-" + kind + "-" + source + "-" + safeId).slice(0, 96);
}

function sameStudent(left: Student, right: Student): boolean {
  if (left.classNumber !== right.classNumber || normalize(left.fullName) !== normalize(right.fullName)) return false;
  if (left.id === right.id) return true;
  const leftPhone = normalize(left.guardianPhone);
  const rightPhone = normalize(right.guardianPhone);
  if (leftPhone || rightPhone) return Boolean(leftPhone && rightPhone && leftPhone === rightPhone);
  const leftParent = normalize(left.parentNames || left.guardianName);
  const rightParent = normalize(right.parentNames || right.guardianName);
  return Boolean(leftParent && rightParent && leftParent === rightParent && left.id === right.id);
}

function mapImportedIds<T extends { id: string }>(
  incoming: T[],
  existing: T[],
  kind: string,
  source: string,
  isSame: (left: T, right: T) => boolean,
): { records: T[]; ids: Map<string, string>; added: number; matched: number } {
  const ids = new Map<string, string>();
  const records: T[] = [];
  const usedIds = new Set(existing.map((item) => item.id));
  let matched = 0;
  incoming.forEach((item, index) => {
    const byId = existing.find((candidate) => candidate.id === item.id && isSame(candidate, item));
    const byIdentity = byId ?? existing.find((candidate) => isSame(candidate, item));
    if (byIdentity) {
      ids.set(item.id, byIdentity.id);
      matched += 1;
      return;
    }
    let id = legacyId(kind, source, item.id, index);
    let suffix = 2;
    while (usedIds.has(id)) {
      id = (legacyId(kind, source, item.id, index).slice(0, 90) + "-" + suffix).slice(0, 96);
      suffix += 1;
    }
    usedIds.add(id);
    ids.set(item.id, id);
    records.push({ ...item, id });
  });
  return { records, ids, added: records.length, matched };
}

function remapRecordIds<T extends { id: string }>(incoming: T[], map: Map<string, string>): T[] {
  return incoming.map((item) => ({ ...item, id: map.get(item.id) ?? item.id }));
}

function mergeByKey<T>(existing: T[], incoming: T[], key: (item: T) => string): { records: T[]; added: number; matched: number } {
  const records = [...existing];
  const seen = new Set(existing.map(key));
  let added = 0;
  let matched = 0;
  for (const item of incoming) {
    const itemKey = key(item);
    if (seen.has(itemKey)) {
      matched += 1;
      continue;
    }
    seen.add(itemKey);
    records.push(item);
    added += 1;
  }
  return { records, added, matched };
}

function remapConflictingRecordIds<T extends { id: string }>(
  incoming: T[],
  existing: T[],
  kind: string,
  source: string,
  isSame: (left: T, right: T) => boolean,
): T[] {
  const used = new Set(existing.map((item) => item.id));
  return incoming.map((item, index) => {
    const conflict = existing.find((candidate) => candidate.id === item.id);
    if (conflict && isSame(conflict, item)) {
      used.add(item.id);
      return item;
    }
    if (!conflict && !used.has(item.id)) {
      used.add(item.id);
      return item;
    }
    let id = legacyId(kind, source, item.id, index);
    let suffix = 2;
    while (used.has(id)) {
      id = (legacyId(kind, source, item.id, index).slice(0, 90) + "-" + suffix).slice(0, 96);
      suffix += 1;
    }
    used.add(id);
    return { ...item, id };
  });
}

function mergeMarks(
  current: Record<string, number> | undefined,
  legacy: Record<string, number> | undefined,
): Record<string, number> | undefined {
  if (!current && !legacy) return undefined;
  return { ...(legacy ?? {}), ...(current ?? {}) };
}

export function planLegacyImport(currentState: SchoolState, legacyState: SchoolState, sourceFingerprint: string): LegacyImportPlan {
  const current = parseSchoolState(currentState);
  const legacy = parseSchoolState(legacyState);
  const previousSources = current.legacyImportSources ?? [];
  if (previousSources.includes(sourceFingerprint)) {
    return { state: current, sourceFingerprint, counts: {}, totalAdded: 0, totalMatched: 0 };
  }

  const counts: LegacyImportCounts = {};
  const recordCount = (name: string, added: number, matched: number) => { counts[name] = { added, matched }; };

  const studentIds = mapImportedIds(
    legacy.students, current.students, "student", sourceFingerprint,
    (left, right) => sameStudent(left as Student, right as Student),
  );
  recordCount("students", studentIds.added, studentIds.matched);
  const students = [...current.students, ...studentIds.records];

  const teacherIds = mapImportedIds(
    legacy.teachers, current.teachers, "teacher", sourceFingerprint,
    (left, right) => Boolean((left.loginEmail && right.loginEmail && normalize(left.loginEmail) === normalize(right.loginEmail)) ||
      (normalize(left.fullName) === normalize(right.fullName) && normalize(left.subject) === normalize(right.subject) && left.homeClass === right.homeClass)),
  );
  recordCount("teachers", teacherIds.added, teacherIds.matched);

  const subjectIds = mapImportedIds(
    legacy.examSubjects, current.examSubjects, "subject", sourceFingerprint,
    (left, right) => left.classNumber === right.classNumber && normalize(left.name) === normalize(right.name),
  );
  recordCount("examSubjects", subjectIds.added, subjectIds.matched);

  const feeHeadIds = mapImportedIds(
    legacy.feeHeads ?? [], current.feeHeads ?? [], "fee-head", sourceFingerprint,
    (left, right) => normalize(left.name) === normalize(right.name),
  );
  recordCount("feeHeads", feeHeadIds.added, feeHeadIds.matched);

  const remapStudent = (id: string) => studentIds.ids.get(id) ?? id;
  const remapTeacher = (id: string) => teacherIds.ids.get(id) ?? id;
  const remapSubject = (id: string) => subjectIds.ids.get(id) ?? id;
  const remapFeeHead = (id: string) => feeHeadIds.ids.get(id) ?? id;
  const remapMarkMap = (marks?: Record<string, number>) => marks
    ? Object.fromEntries(Object.entries(marks).map(([id, mark]) => [remapSubject(id), mark]))
    : undefined;

  const attendanceIncoming = legacy.attendanceRecords.map((record) => ({
    ...record,
    marks: Object.fromEntries(Object.entries(record.marks).map(([id, mark]) => [remapStudent(id), mark])),
    absenceReasons: record.absenceReasons
      ? Object.fromEntries(Object.entries(record.absenceReasons).map(([id, reason]) => [remapStudent(id), reason]))
      : undefined,
  }));
  const attendance = [...current.attendanceRecords];
  let attendanceAdded = 0;
  let attendanceMatched = 0;
  for (const imported of attendanceIncoming) {
    const index = attendance.findIndex((item) => item.classNumber === imported.classNumber && item.date === imported.date);
    if (index < 0) {
      attendance.push(imported);
      attendanceAdded += 1;
    } else {
      const existing = attendance[index];
      attendance[index] = {
        ...existing,
        marks: { ...imported.marks, ...existing.marks },
        absenceReasons: { ...(imported.absenceReasons ?? {}), ...(existing.absenceReasons ?? {}) },
        updatedAt: Date.parse(existing.updatedAt) >= Date.parse(imported.updatedAt) ? existing.updatedAt : imported.updatedAt,
      };
      attendanceMatched += 1;
    }
  }
  recordCount("attendanceRecords", attendanceAdded, attendanceMatched);

  const proxyIncoming = remapConflictingRecordIds(legacy.proxyAssignments.map((item) => ({
    ...item, absentTeacherId: remapTeacher(item.absentTeacherId), coverTeacherId: remapTeacher(item.coverTeacherId),
  })), current.proxyAssignments, "proxy", sourceFingerprint, (left, right) =>
    [left.date, left.classNumber, left.period, left.absentTeacherId, left.coverTeacherId].join("|") ===
    [right.date, right.classNumber, right.period, right.absentTeacherId, right.coverTeacherId].join("|"));
  const proxy = mergeByKey(current.proxyAssignments, proxyIncoming, (item) =>
    [item.date, item.classNumber, item.period, item.absentTeacherId, item.coverTeacherId].join("|"));
  recordCount("proxyAssignments", proxy.added, proxy.matched);

  const routineIncoming = remapConflictingRecordIds(legacy.routineEntries.map((item) => ({ ...item, teacherIds: item.teacherIds.map(remapTeacher) })),
    current.routineEntries, "routine", sourceFingerprint, (left, right) =>
      [left.classNumber, left.term, left.day, left.period, normalize(left.subject), [...left.teacherIds].sort().join(",")].join("|") ===
      [right.classNumber, right.term, right.day, right.period, normalize(right.subject), [...right.teacherIds].sort().join(",")].join("|"));
  const routines = mergeByKey(current.routineEntries, routineIncoming, (item) =>
    [item.classNumber, item.term, item.day, item.period, normalize(item.subject), [...item.teacherIds].sort().join(",")].join("|"));
  recordCount("routineEntries", routines.added, routines.matched);

  const examIncoming = legacy.examRecords.map((item) => ({
    ...item,
    studentId: remapStudent(item.studentId),
    marks: remapMarkMap(item.marks) ?? {},
    internalMarks: remapMarkMap(item.internalMarks),
    externalMarks: remapMarkMap(item.externalMarks),
    finalMarks: remapMarkMap(item.finalMarks),
    participationMarks: remapMarkMap(item.participationMarks),
    projectMarks: remapMarkMap(item.projectMarks),
    practicalMarks: remapMarkMap(item.practicalMarks),
    projectPracticalMarks: remapMarkMap(item.projectPracticalMarks),
    internalExamMarks: remapMarkMap(item.internalExamMarks),
  }));
  const examRecords = [...current.examRecords];
  let examAdded = 0;
  let examMatched = 0;
  for (const imported of examIncoming) {
    const index = examRecords.findIndex((item) => item.studentId === imported.studentId && item.term === imported.term);
    if (index < 0) {
      examRecords.push(imported);
      examAdded += 1;
    } else {
      const existing = examRecords[index];
      examRecords[index] = {
        ...existing,
        marks: mergeMarks(existing.marks, imported.marks) ?? {},
        internalMarks: mergeMarks(existing.internalMarks, imported.internalMarks),
        externalMarks: mergeMarks(existing.externalMarks, imported.externalMarks),
        finalMarks: mergeMarks(existing.finalMarks, imported.finalMarks),
        participationMarks: mergeMarks(existing.participationMarks, imported.participationMarks),
        projectMarks: mergeMarks(existing.projectMarks, imported.projectMarks),
        practicalMarks: mergeMarks(existing.practicalMarks, imported.practicalMarks),
        projectPracticalMarks: mergeMarks(existing.projectPracticalMarks, imported.projectPracticalMarks),
        internalExamMarks: mergeMarks(existing.internalExamMarks, imported.internalExamMarks),
      };
      examMatched += 1;
    }
  }
  recordCount("examRecords", examAdded, examMatched);

  const assessments = mergeByKey(
    current.continuousAssessments ?? [],
    (legacy.continuousAssessments ?? []).map((item) => ({ ...item, studentId: remapStudent(item.studentId) })),
    (item) => [item.studentId, item.area, item.indicator, item.phase, item.assessedDate, item.term ?? "Yearly"].join("|"),
  );
  recordCount("continuousAssessments", assessments.added, assessments.matched);

  const marksPermissions = mergeByKey(current.marksPermissions ?? [], (legacy.marksPermissions ?? []).map((item) => ({
    ...item, teacherId: remapTeacher(item.teacherId), subjectId: remapSubject(item.subjectId),
  })), (item) => [item.teacherId, item.classNumber, item.subjectId, item.term].join("|"));
  recordCount("marksPermissions", marksPermissions.added, marksPermissions.matched);

  const assessmentPermissions = mergeByKey(current.assessmentPermissions ?? [], (legacy.assessmentPermissions ?? []).map((item) => ({
    ...item, teacherId: remapTeacher(item.teacherId),
  })), (item) => [item.teacherId, item.classNumber, normalize(item.subject), item.term].join("|"));
  recordCount("assessmentPermissions", assessmentPermissions.added, assessmentPermissions.matched);

  const promotionIncoming = remapConflictingRecordIds((legacy.promotionHistory ?? []).map((item) => ({
    ...item,
    promotedStudentIds: item.promotedStudentIds.map(remapStudent),
    retainedStudentIds: item.retainedStudentIds.map(remapStudent),
    graduatingStudentIds: item.graduatingStudentIds.map(remapStudent),
  })), current.promotionHistory ?? [], "promotion", sourceFingerprint, (left, right) =>
    JSON.stringify(left) === JSON.stringify(right));
  const promotions = mergeByKey(current.promotionHistory ?? [], promotionIncoming, (item) => item.id);
  recordCount("promotionHistory", promotions.added, promotions.matched);

  const activityIncoming = remapConflictingRecordIds(legacy.activityEntries ?? [], current.activityEntries ?? [], "activity", sourceFingerprint,
    (left, right) => JSON.stringify(left) === JSON.stringify(right));
  const activities = mergeByKey(current.activityEntries ?? [], activityIncoming, (item) => item.id);
  recordCount("activityEntries", activities.added, activities.matched);

  const classFees = [...(current.classFeeStructures ?? [])];
  let classFeesAdded = 0;
  let classFeesMatched = 0;
  const classFeeIncoming = remapConflictingRecordIds((legacy.classFeeStructures ?? []).map((item) => ({
    ...item, items: item.items.map((fee) => ({ ...fee, feeHeadId: remapFeeHead(fee.feeHeadId) })),
  })), current.classFeeStructures ?? [], "class-fee", sourceFingerprint, (left, right) =>
    left.classNumber === right.classNumber && left.academicYear === right.academicYear);
  for (const imported of classFeeIncoming) {
    const index = classFees.findIndex((item) => item.classNumber === imported.classNumber && item.academicYear === imported.academicYear);
    if (index < 0) {
      classFees.push(imported);
      classFeesAdded += 1;
    } else {
      const existing = classFees[index];
      const mergedItems = new Map(imported.items.map((item) => [item.feeHeadId, item]));
      existing.items.forEach((item) => mergedItems.set(item.feeHeadId, item));
      classFees[index] = { ...existing, items: [...mergedItems.values()] };
      classFeesMatched += 1;
    }
  }
  recordCount("classFeeStructures", classFeesAdded, classFeesMatched);

  const adjustmentIncoming = remapConflictingRecordIds((legacy.studentFeeAdjustments ?? []).map((item) => ({
    ...item, studentId: remapStudent(item.studentId), feeHeadId: remapFeeHead(item.feeHeadId),
  })), current.studentFeeAdjustments ?? [], "adjustment", sourceFingerprint, (left, right) =>
    [left.studentId, left.feeHeadId, left.academicYear, left.kind, left.amount, normalize(left.reason)].join("|") ===
    [right.studentId, right.feeHeadId, right.academicYear, right.kind, right.amount, normalize(right.reason)].join("|"));
  const adjustments = mergeByKey(current.studentFeeAdjustments ?? [], adjustmentIncoming, (item) =>
    [item.studentId, item.feeHeadId, item.academicYear, item.kind, item.amount, normalize(item.reason)].join("|"));
  recordCount("studentFeeAdjustments", adjustments.added, adjustments.matched);

  const paymentIncoming = remapConflictingRecordIds((legacy.feePayments ?? []).map((item) => ({ ...item, studentId: remapStudent(item.studentId) })),
    current.feePayments ?? [], "payment", sourceFingerprint, (left, right) =>
      [left.receiptNumber, left.studentId, left.academicYear, left.amount].join("|") ===
      [right.receiptNumber, right.studentId, right.academicYear, right.amount].join("|"));
  const payments = mergeByKey(current.feePayments ?? [], paymentIncoming, (item) =>
    [item.receiptNumber, item.studentId, item.academicYear, item.amount].join("|"));
  recordCount("feePayments", payments.added, payments.matched);

  const sourceList = [...new Set([...previousSources, sourceFingerprint])].slice(-1000);
  const now = new Date().toISOString();
  const nextState: SchoolState = {
    ...current,
    students,
    teachers: [...current.teachers, ...teacherIds.records],
    attendanceRecords: attendance,
    proxyAssignments: proxy.records,
    routineEntries: routines.records,
    examSubjects: [...current.examSubjects, ...subjectIds.records],
    examRecords,
    continuousAssessments: assessments.records,
    marksPermissions: marksPermissions.records,
    assessmentPermissions: assessmentPermissions.records,
    promotionHistory: promotions.records,
    activityEntries: [
      ...(activities.records ?? []),
      {
        id: "legacy-import-" + sourceFingerprint,
        category: "backup" as const,
        message: "Legacy school data imported from an old app backup. Existing records were preserved.",
        createdAt: now,
        updatedAt: now,
      },
    ].slice(-500),
    feeHeads: [...(current.feeHeads ?? []), ...feeHeadIds.records],
    classFeeStructures: classFees,
    studentFeeAdjustments: adjustments.records,
    feePayments: payments.records,
    legacyImportSources: sourceList,
  };
  const totals = Object.values(counts).reduce((total, item) => ({
    added: total.added + item.added,
    matched: total.matched + item.matched,
  }), { added: 0, matched: 0 });
  return { state: nextState, sourceFingerprint, counts, totalAdded: totals.added, totalMatched: totals.matched };
}
