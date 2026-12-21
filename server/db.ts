import { and, desc, eq, gt, inArray, isNull, lt, or } from "drizzle-orm";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  attendanceCloudRecords,
  schoolCloudStates,
  schoolHomework,
  schoolHomeworkAttachments,
  schoolLoginActivities,
  schoolLoginAccounts,
  schoolGuardianRequests,
  schoolAdminMessages,
  schoolNoticeAttachments,
  schoolNoticeDevices,
  schoolNotices,
  schoolWorkspaceMembers,
  schoolWorkspaceStates,
  schoolLeaveRequests,
  schoolAuditLogs,
  schoolWorkspaceBackups,
  schoolFileBlobs,
  mobileOAuthCodes,
  schoolWorkspaces,
  users,
} from "../drizzle/schema";
import type {
  AttendanceCloudRecord,
  SchoolCloudState,
  SchoolHomework,
  SchoolHomeworkAttachment,
  SchoolLoginActivity,
  SchoolLoginAccount,
  SchoolGuardianRequest,
  SchoolAdminMessage,
  SchoolNotice,
  SchoolNoticeAttachment,
  SchoolNoticeDevice,
  SchoolWorkspace,
  SchoolWorkspaceMember,
  SchoolWorkspaceState,
  SchoolLeaveRequest,
  SchoolAuditLog,
  SchoolWorkspaceBackup,
} from "../drizzle/schema";
import { EMPTY_SCHOOL_STATE, mergeSchoolStates, parseSchoolState } from "../lib/school-data";
import { nextReceiptNumber } from "../lib/accounting";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export const SCHOOL_WORKSPACE_SLUG = "shree-saraswati-secondary-school";
export const SCHOOL_WORKSPACE_NAME = "Shree Saraswati Secondary School";
export const INITIAL_ADMIN_EMAIL = "saraswati3910@gmail.com";
export type SchoolWorkspaceRole = "admin" | "viewer" | "attendance_teacher" | "class_teacher" | "attendance_class_teacher" | "guardian" | "principal" | "accountant";

const normalizeEmail = (email: string) => email.trim().toLowerCase();

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
  _db = drizzle({
    connection: {
      uri: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: true },
    },
  });
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export type CloudAttendanceInput = {
  recordId: string;
  classNumber: number;
  attendanceDate: string;
  marksJson: string;
  proxyAssignmentsJson: string;
};

export async function listCloudAttendance(ownerOpenId: string): Promise<AttendanceCloudRecord[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(attendanceCloudRecords).where(eq(attendanceCloudRecords.ownerOpenId, ownerOpenId));
}

export async function upsertCloudAttendance(ownerOpenId: string, input: CloudAttendanceInput) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");

  const values = {
    ownerOpenId,
    recordId: input.recordId,
    classNumber: input.classNumber,
    attendanceDate: input.attendanceDate,
    marksJson: input.marksJson,
    proxyAssignmentsJson: input.proxyAssignmentsJson,
  };

  await db.insert(attendanceCloudRecords).values(values).onDuplicateKeyUpdate({
    set: {
      recordId: values.recordId,
      marksJson: values.marksJson,
      proxyAssignmentsJson: values.proxyAssignmentsJson,
      updatedAt: new Date(),
    },
  });
}

export async function getCloudSchoolState(ownerOpenId: string): Promise<SchoolCloudState | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(schoolCloudStates).where(eq(schoolCloudStates.ownerOpenId, ownerOpenId)).limit(1);
  return result[0];
}

export async function upsertCloudSchoolState(
  ownerOpenId: string,
  input: { stateJson: string; stateUpdatedAt: Date },
): Promise<SchoolCloudState> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");

  const existing = await getCloudSchoolState(ownerOpenId);
  if (existing && existing.stateUpdatedAt.getTime() > input.stateUpdatedAt.getTime()) return existing;

  if (existing) {
    await db
      .update(schoolCloudStates)
      .set({ stateJson: input.stateJson, stateUpdatedAt: input.stateUpdatedAt, updatedAt: new Date() })
      .where(eq(schoolCloudStates.ownerOpenId, ownerOpenId));
  } else {
    await db.insert(schoolCloudStates).values({
      ownerOpenId,
      stateJson: input.stateJson,
      stateUpdatedAt: input.stateUpdatedAt,
    });
  }

  const stored = await getCloudSchoolState(ownerOpenId);
  if (!stored) throw new Error("Cloud school state could not be saved");
  return stored;
}

export function schoolLoginAccountEmail(id: number) {
  return `school-login-${id}@school.local`;
}

function hashSchoolPassword(password: string, salt: string) {
  return scryptSync(password, salt, 64).toString("hex");
}

function verifySchoolPassword(password: string, salt: string, expectedHash: string) {
  try {
    const actual = Buffer.from(hashSchoolPassword(password, salt), "hex");
    const expected = Buffer.from(expectedHash, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function authenticateSchoolLoginAccount(workspaceId: number, username: string, password: string) {
  const database = await getDb();
  if (!database) return undefined;
  const normalizedUsername = username.trim().toLowerCase();
  const rows = await database.select().from(schoolLoginAccounts).where(
    and(eq(schoolLoginAccounts.workspaceId, workspaceId), eq(schoolLoginAccounts.username, normalizedUsername)),
  ).limit(1);
  const account = rows[0];
  if (!account || account.isActive !== 1 || !verifySchoolPassword(password, account.passwordSalt, account.passwordHash)) return undefined;
  return account;
}

export async function getSchoolLoginAccountForSession(id: number, sessionVersion: number) {
  const database = await getDb();
  if (!database) return undefined;
  const rows = await database.select().from(schoolLoginAccounts).where(eq(schoolLoginAccounts.id, id)).limit(1);
  const account = rows[0];
  if (!account || account.isActive !== 1 || account.sessionVersion !== sessionVersion) return undefined;
  return account;
}

export async function listSchoolLoginAccounts(workspaceId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select({
    id: schoolLoginAccounts.id,
    username: schoolLoginAccounts.username,
    displayName: schoolLoginAccounts.displayName,
    accountRole: schoolLoginAccounts.accountRole,
    teacherId: schoolLoginAccounts.teacherId,
    studentId: schoolLoginAccounts.studentId,
    teacherAccessRole: schoolLoginAccounts.teacherAccessRole,
    isActive: schoolLoginAccounts.isActive,
    createdAt: schoolLoginAccounts.createdAt,
    updatedAt: schoolLoginAccounts.updatedAt,
  }).from(schoolLoginAccounts).where(eq(schoolLoginAccounts.workspaceId, workspaceId)).orderBy(desc(schoolLoginAccounts.createdAt));
}

export async function createSchoolLoginAccount(input: {
  workspaceId: number;
  username: string;
  password: string;
  displayName: string;
  accountRole: "teacher" | "guardian";
  teacherId?: string;
  studentId?: string;
  teacherAccessRole?: "viewer" | "attendance_teacher" | "class_teacher" | "attendance_class_teacher" | "principal";
}) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const username = input.username.trim().toLowerCase();
  const passwordSalt = randomBytes(16).toString("hex");
  const passwordHash = hashSchoolPassword(input.password, passwordSalt);
  return database.transaction(async (tx) => {
    const existing = await tx.select({ id: schoolLoginAccounts.id }).from(schoolLoginAccounts).where(
      and(eq(schoolLoginAccounts.workspaceId, input.workspaceId), eq(schoolLoginAccounts.username, username)),
    ).limit(1);
    if (existing[0]) throw new Error("This username is already in use. Choose another username.");
    const inserted = await tx.insert(schoolLoginAccounts).values({
      workspaceId: input.workspaceId,
      username,
      displayName: input.displayName.trim(),
      accountRole: input.accountRole,
      passwordHash,
      passwordSalt,
      teacherId: input.accountRole === "teacher" ? input.teacherId ?? null : null,
      studentId: input.accountRole === "guardian" ? input.studentId ?? null : null,
      teacherAccessRole: input.accountRole === "teacher" ? input.teacherAccessRole ?? "viewer" : "viewer",
    });
    const id = Number(inserted[0].insertId);
    const memberEmail = schoolLoginAccountEmail(id);
    await tx.insert(schoolWorkspaceMembers).values({
      workspaceId: input.workspaceId,
      email: memberEmail,
      role: input.accountRole === "guardian" ? "guardian" : input.teacherAccessRole ?? "viewer",
      teacherId: input.accountRole === "teacher" ? input.teacherId ?? null : null,
      studentId: input.accountRole === "guardian" ? input.studentId ?? null : null,
    });
    const rows = await tx.select({
      id: schoolLoginAccounts.id,
      username: schoolLoginAccounts.username,
      displayName: schoolLoginAccounts.displayName,
      accountRole: schoolLoginAccounts.accountRole,
      teacherId: schoolLoginAccounts.teacherId,
      studentId: schoolLoginAccounts.studentId,
      teacherAccessRole: schoolLoginAccounts.teacherAccessRole,
      isActive: schoolLoginAccounts.isActive,
      createdAt: schoolLoginAccounts.createdAt,
      updatedAt: schoolLoginAccounts.updatedAt,
    }).from(schoolLoginAccounts).where(eq(schoolLoginAccounts.id, id)).limit(1);
    if (!rows[0]) throw new Error("The school login account could not be created.");
    return rows[0];
  });
}

export async function updateSchoolLoginAccount(input: {
  workspaceId: number;
  id: number;
  username: string;
  password?: string;
  teacherAccessRole?: "viewer" | "attendance_teacher" | "class_teacher" | "attendance_class_teacher" | "principal";
}) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const username = input.username.trim().toLowerCase();
  const rows = await database.select().from(schoolLoginAccounts).where(
    and(eq(schoolLoginAccounts.workspaceId, input.workspaceId), eq(schoolLoginAccounts.id, input.id)),
  ).limit(1);
  const current = rows[0];
  if (!current) throw new Error("Account not found.");
  if (input.teacherAccessRole && current.accountRole !== "teacher") {
    throw new Error("Only teacher login accounts can receive staff or principal permissions.");
  }
  const all = await database.select({ id: schoolLoginAccounts.id, username: schoolLoginAccounts.username }).from(schoolLoginAccounts)
    .where(eq(schoolLoginAccounts.workspaceId, input.workspaceId));
  if (all.some((item) => item.id !== input.id && item.username === username)) {
    throw new Error("This username is already in use. Choose another username.");
  }
  const passwordCredentials = input.password
    ? (() => {
        const passwordSalt = randomBytes(16).toString("hex");
        return { passwordSalt, passwordHash: hashSchoolPassword(input.password, passwordSalt) };
      })()
    : {};
  const nextTeacherAccessRole = current.accountRole === "teacher"
    ? input.teacherAccessRole ?? current.teacherAccessRole ?? "viewer"
    : current.teacherAccessRole;
  await database.transaction(async (tx) => {
    await tx.update(schoolLoginAccounts).set({
      username,
      teacherAccessRole: nextTeacherAccessRole,
      sessionVersion: current.sessionVersion + 1,
      updatedAt: new Date(),
      ...passwordCredentials,
    }).where(and(
      eq(schoolLoginAccounts.workspaceId, input.workspaceId),
      eq(schoolLoginAccounts.id, input.id),
    ));
    if (current.accountRole === "teacher" && input.teacherAccessRole) {
      await tx.insert(schoolWorkspaceMembers).values({
        workspaceId: input.workspaceId,
        email: schoolLoginAccountEmail(current.id),
        role: nextTeacherAccessRole,
        teacherId: current.teacherId,
        studentId: null,
      }).onDuplicateKeyUpdate({
        set: { role: nextTeacherAccessRole, teacherId: current.teacherId, studentId: null, updatedAt: new Date() },
      });
    }
  });
  const updated = await listSchoolLoginAccounts(input.workspaceId);
  return updated.find((account) => account.id === input.id);
}

export async function setSchoolLoginAccountActive(workspaceId: number, id: number, active: boolean) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const rows = await database.select({ sessionVersion: schoolLoginAccounts.sessionVersion }).from(schoolLoginAccounts).where(
    and(eq(schoolLoginAccounts.workspaceId, workspaceId), eq(schoolLoginAccounts.id, id)),
  ).limit(1);
  if (!rows[0]) throw new Error("Account not found.");
  await database.update(schoolLoginAccounts).set({
    isActive: active ? 1 : 0,
    sessionVersion: rows[0].sessionVersion + 1,
    updatedAt: new Date(),
  }).where(and(eq(schoolLoginAccounts.workspaceId, workspaceId), eq(schoolLoginAccounts.id, id)));
  const updated = await listSchoolLoginAccounts(workspaceId);
  return updated.find((account) => account.id === id);
}

export async function listSchoolWorkspacesForEmail(email: string): Promise<Array<{ workspace: SchoolWorkspace; member: SchoolWorkspaceMember }>> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({ workspace: schoolWorkspaces, member: schoolWorkspaceMembers })
    .from(schoolWorkspaceMembers)
    .innerJoin(schoolWorkspaces, eq(schoolWorkspaceMembers.workspaceId, schoolWorkspaces.id))
    .where(eq(schoolWorkspaceMembers.email, normalizeEmail(email)));
  return rows;
}

export async function getSchoolWorkspaceAccessByKey(email: string | null | undefined, workspaceKey: string | null | undefined) {
  if (!email || !workspaceKey) return undefined;
  const workspace = await getSchoolWorkspaceBySlug(workspaceKey);
  if (!workspace) return undefined;
  const member = await getSchoolWorkspaceMember(workspace.id, email);
  return member ? { workspace, member } : undefined;
}

export async function createSchoolWorkspaceWithAdmin(input: { workspaceKey: string; schoolName: string; address?: string; logoUrl?: string; adminEmail: string }) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const workspaceKey = input.workspaceKey.trim().toLowerCase();
  const existing = await getSchoolWorkspaceBySlug(workspaceKey);
  if (existing) throw new Error("That workspace key is already in use.");
  const result = await db.insert(schoolWorkspaces).values({ workspaceKey, schoolName: input.schoolName.trim(), address: input.address?.trim() || null, logoUrl: input.logoUrl?.trim() || null });
  const workspaceId = Number(result[0].insertId);
  await db.insert(schoolWorkspaceMembers).values({ workspaceId, email: normalizeEmail(input.adminEmail), role: "admin" });
  const workspace = await getSchoolWorkspaceBySlug(workspaceKey);
  if (!workspace) throw new Error("School workspace could not be created");
  return workspace;
}

export async function updateSchoolWorkspaceIdentity(workspaceId: number, input: { schoolName: string; address?: string; logoUrl?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.update(schoolWorkspaces).set({ schoolName: input.schoolName.trim(), address: input.address?.trim() || null, logoUrl: input.logoUrl?.trim() || null, updatedAt: new Date() }).where(eq(schoolWorkspaces.id, workspaceId));
  const rows = await db.select().from(schoolWorkspaces).where(eq(schoolWorkspaces.id, workspaceId)).limit(1);
  if (!rows[0]) throw new Error("School workspace could not be updated");
  return rows[0];
}

export async function getSchoolWorkspaceBySlug(slug = SCHOOL_WORKSPACE_SLUG): Promise<SchoolWorkspace | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const records = await db.select().from(schoolWorkspaces).where(eq(schoolWorkspaces.workspaceKey, slug)).limit(1);
  return records[0];
}

async function createSchoolWorkspace(): Promise<SchoolWorkspace> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const existing = await getSchoolWorkspaceBySlug();
  if (existing) return existing;
  await db.insert(schoolWorkspaces).values({ workspaceKey: SCHOOL_WORKSPACE_SLUG, schoolName: SCHOOL_WORKSPACE_NAME });
  const workspace = await getSchoolWorkspaceBySlug();
  if (!workspace) throw new Error("School workspace could not be created");
  return workspace;
}

export async function getSchoolWorkspaceMember(
  workspaceId: number,
  email: string,
): Promise<SchoolWorkspaceMember | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const records = await db
    .select()
    .from(schoolWorkspaceMembers)
    .where(and(eq(schoolWorkspaceMembers.workspaceId, workspaceId), eq(schoolWorkspaceMembers.email, normalizeEmail(email))))
    .limit(1);
  return records[0];
}

/**
 * The confirmed school Gmail creates the workspace and becomes its sole initial
 * administrator. Every other address must be invited by that administrator.
 */
export async function getOrBootstrapSchoolWorkspaceAccess(email: string | null | undefined) {
  if (!email) return undefined;
  const normalizedEmail = normalizeEmail(email);
  let workspace = await getSchoolWorkspaceBySlug();
  if (!workspace && normalizedEmail === INITIAL_ADMIN_EMAIL) workspace = await createSchoolWorkspace();
  if (!workspace) return undefined;

  let member = await getSchoolWorkspaceMember(workspace.id, normalizedEmail);
  if (!member && normalizedEmail === INITIAL_ADMIN_EMAIL) {
    const db = await getDb();
    if (!db) return undefined;
    await db
      .insert(schoolWorkspaceMembers)
      .values({ workspaceId: workspace.id, email: normalizedEmail, role: "admin" })
      .onDuplicateKeyUpdate({ set: { role: "admin", updatedAt: new Date() } });
    member = await getSchoolWorkspaceMember(workspace.id, normalizedEmail);
  }
  return member ? { workspace, member } : undefined;
}

export async function listSchoolWorkspaceMembers(workspaceId: number): Promise<SchoolWorkspaceMember[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolWorkspaceMembers).where(eq(schoolWorkspaceMembers.workspaceId, workspaceId));
}

export async function recordSchoolLoginActivity(input: {
  workspaceId: number;
  email: string;
  role: SchoolWorkspaceRole;
  displayName?: string;
  loginMethod?: string;
}): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const email = normalizeEmail(input.email);
  const recent = await db.select({ createdAt: schoolLoginActivities.createdAt })
    .from(schoolLoginActivities)
    .where(and(eq(schoolLoginActivities.workspaceId, input.workspaceId), eq(schoolLoginActivities.email, email)))
    .orderBy(desc(schoolLoginActivities.createdAt))
    .limit(1);
  if (recent[0] && Date.now() - recent[0].createdAt.getTime() < 2 * 60 * 1000) return;
  await db.insert(schoolLoginActivities).values({
    workspaceId: input.workspaceId,
    email,
    role: input.role,
    displayName: input.displayName?.trim() || null,
    loginMethod: input.loginMethod?.trim() || null,
  });
}

export async function listSchoolLoginActivities(workspaceId: number, limit = 100): Promise<SchoolLoginActivity[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolLoginActivities)
    .where(eq(schoolLoginActivities.workspaceId, workspaceId))
    .orderBy(desc(schoolLoginActivities.createdAt))
    .limit(Math.min(Math.max(limit, 1), 250));
}

export async function upsertSchoolWorkspaceMember(input: {
  workspaceId: number;
  email: string;
  role: SchoolWorkspaceRole;
  teacherId?: string;
  studentId?: string;
}): Promise<SchoolWorkspaceMember> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const email = normalizeEmail(input.email);
  await db
    .insert(schoolWorkspaceMembers)
    .values({ workspaceId: input.workspaceId, email, role: input.role, teacherId: input.teacherId ?? null, studentId: input.studentId ?? null })
    .onDuplicateKeyUpdate({ set: { role: input.role, teacherId: input.teacherId ?? null, studentId: input.studentId ?? null, updatedAt: new Date() } });
  const member = await getSchoolWorkspaceMember(input.workspaceId, email);
  if (!member) throw new Error("School member could not be saved");
  return member;
}

export async function removeSchoolWorkspaceMember(workspaceId: number, email: string) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db
    .delete(schoolWorkspaceMembers)
    .where(and(eq(schoolWorkspaceMembers.workspaceId, workspaceId), eq(schoolWorkspaceMembers.email, normalizeEmail(email))));
}

export async function getSchoolWorkspaceState(workspaceId: number): Promise<SchoolWorkspaceState | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const records = await db.select().from(schoolWorkspaceStates).where(eq(schoolWorkspaceStates.workspaceId, workspaceId)).limit(1);
  return records[0];
}

export async function upsertSchoolWorkspaceState(
  workspaceId: number,
  input: { stateJson: string; stateUpdatedAt: Date },
): Promise<SchoolWorkspaceState> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");

  // Serialize all writers for this workspace. Without a row lock, two devices
  // can read the same old JSON state and the later write can erase the other's
  // unrelated edit. Create the singleton row first so even the first write is
  // protected by the same unique workspace_id lock.
  return db.transaction(async (tx) => {
    await tx
      .insert(schoolWorkspaceStates)
      .values({
        workspaceId,
        stateJson: JSON.stringify(EMPTY_SCHOOL_STATE),
        stateUpdatedAt: input.stateUpdatedAt,
      })
      .onDuplicateKeyUpdate({ set: { updatedAt: new Date() } });

    const rows = await tx
      .select()
      .from(schoolWorkspaceStates)
      .where(eq(schoolWorkspaceStates.workspaceId, workspaceId))
      .for("update")
      .limit(1);
    const existing = rows[0];
    if (!existing) throw new Error("School workspace state could not be locked");

    const existingState = parseSchoolState(JSON.parse(existing.stateJson));
    const incomingState = parseSchoolState(JSON.parse(input.stateJson));
    // Assign numbers while this workspace row is locked so two devices cannot
    // issue the same sequential receipt number.
    const existingPaymentIds = new Set((existingState.feePayments ?? []).map((payment) => payment.id));
    const sequences = new Map<string, number>();
    for (const payment of existingState.feePayments ?? []) {
      const match = /^FEE-(.+)-(\d{6})$/.exec(payment.receiptNumber);
      if (match && match[1] === payment.academicYear) {
        sequences.set(payment.academicYear, Math.max(sequences.get(payment.academicYear) ?? 0, Number(match[2])));
      }
    }
    const newPayments = (incomingState.feePayments ?? [])
      .filter((payment) => !existingPaymentIds.has(payment.id))
      .sort((left, right) => left.paidAt.localeCompare(right.paidAt) || left.id.localeCompare(right.id));
    for (const payment of newPayments) {
      const nextSequence = (sequences.get(payment.academicYear) ?? 0) + 1;
      payment.receiptNumber = nextReceiptNumber(nextSequence, payment.academicYear);
      payment.updatedAt = new Date(Math.max(Date.now(), Date.parse(payment.updatedAt) + 1000)).toISOString();
      sequences.set(payment.academicYear, nextSequence);
    }

    // Create one automatic safety snapshot per 24 hours when the register
    // already contains real school records. The snapshot is taken before the
    // incoming write is merged, inside the same serialized workspace lock.
    const latestBackup = await tx
      .select({ createdAt: schoolWorkspaceBackups.createdAt })
      .from(schoolWorkspaceBackups)
      .where(eq(schoolWorkspaceBackups.workspaceId, workspaceId))
      .orderBy(desc(schoolWorkspaceBackups.createdAt))
      .limit(1);
    const hasExistingRecords = existingState.students.length > 0 ||
      existingState.teachers.length > 0 ||
      existingState.attendanceRecords.length > 0 ||
      existingState.examRecords.length > 0 ||
      existingState.routineEntries.length > 0 ||
      (existingState.continuousAssessments?.length ?? 0) > 0;
    const lastBackupAt = latestBackup[0]?.createdAt?.getTime() ?? 0;
    if (hasExistingRecords && Date.now() - lastBackupAt >= 24 * 60 * 60 * 1000) {
      await tx.insert(schoolWorkspaceBackups).values({
        workspaceId,
        createdByEmail: "system@school.local",
        backupType: "automatic",
        stateJson: existing.stateJson,
        stateUpdatedAt: existing.stateUpdatedAt,
      });
      const recentBackupRows = await tx.select({ id: schoolWorkspaceBackups.id })
        .from(schoolWorkspaceBackups)
        .where(eq(schoolWorkspaceBackups.workspaceId, workspaceId))
        .orderBy(desc(schoolWorkspaceBackups.createdAt))
        .limit(51);
      const expiredBackupIds = recentBackupRows.slice(50).map((item) => item.id);
      if (expiredBackupIds.length) {
        await tx.delete(schoolWorkspaceBackups).where(inArray(schoolWorkspaceBackups.id, expiredBackupIds));
      }
    }

    const mergedState = mergeSchoolStates(incomingState, existingState);
    const stateUpdatedAt = new Date(
      Math.max(Date.now(), input.stateUpdatedAt.getTime(), existing.stateUpdatedAt.getTime()),
    );

    await tx
      .update(schoolWorkspaceStates)
      .set({ stateJson: JSON.stringify(mergedState), stateUpdatedAt, updatedAt: new Date() })
      .where(eq(schoolWorkspaceStates.workspaceId, workspaceId));

    const storedRows = await tx
      .select()
      .from(schoolWorkspaceStates)
      .where(eq(schoolWorkspaceStates.workspaceId, workspaceId))
      .limit(1);
    if (!storedRows[0]) throw new Error("School workspace state could not be saved");
    return storedRows[0];
  });
}

export async function listSchoolGuardianRequests(workspaceId: number): Promise<SchoolGuardianRequest[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolGuardianRequests).where(eq(schoolGuardianRequests.workspaceId, workspaceId)).orderBy(desc(schoolGuardianRequests.createdAt)).limit(100);
}

export async function createSchoolGuardianRequest(input: {
  workspaceId: number;
  email: string;
  requestedStudentName: string;
  requestedClassNumber: number;
}): Promise<SchoolGuardianRequest> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const email = normalizeEmail(input.email);
  const existing = await db.select().from(schoolGuardianRequests).where(and(eq(schoolGuardianRequests.workspaceId, input.workspaceId), eq(schoolGuardianRequests.email, email), eq(schoolGuardianRequests.status, "pending"))).limit(1);
  if (existing[0]) return existing[0];
  const result = await db.insert(schoolGuardianRequests).values({ workspaceId: input.workspaceId, email, requestedStudentName: input.requestedStudentName.trim(), requestedClassNumber: input.requestedClassNumber, status: "pending" });
  const rows = await db.select().from(schoolGuardianRequests).where(eq(schoolGuardianRequests.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Guardian request could not be saved");
  return rows[0];
}

export async function updateSchoolGuardianRequest(input: { workspaceId: number; id: number; status: "approved" | "rejected"; studentId?: string }): Promise<SchoolGuardianRequest> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.update(schoolGuardianRequests).set({ status: input.status, studentId: input.studentId ?? null, updatedAt: new Date() }).where(and(eq(schoolGuardianRequests.id, input.id), eq(schoolGuardianRequests.workspaceId, input.workspaceId)));
  const rows = await db.select().from(schoolGuardianRequests).where(and(eq(schoolGuardianRequests.id, input.id), eq(schoolGuardianRequests.workspaceId, input.workspaceId))).limit(1);
  if (!rows[0]) throw new Error("Guardian request could not be updated");
  return rows[0];
}

export type SchoolNoticeWithAttachment = SchoolNotice & { attachment: SchoolNoticeAttachment | null };

export type NoticeAudience = "all" | "teachers" | "guardians";

export async function listSchoolNotices(workspaceId: number, recipientRole: "admin" | "viewer" | "attendance_teacher" | "class_teacher" | "attendance_class_teacher" | "principal" | "guardian" | "accountant"): Promise<SchoolNoticeWithAttachment[]> {
  const db = await getDb();
  if (!db) return [];
  const audienceFilter = recipientRole === "admin" ? undefined : recipientRole === "guardian"
    ? inArray(schoolNotices.audience, ["all", "guardians"])
    : inArray(schoolNotices.audience, ["all", "teachers"]);
  const rows = await db
    .select({ notice: schoolNotices, attachment: schoolNoticeAttachments })
    .from(schoolNotices)
    .leftJoin(
      schoolNoticeAttachments,
      and(
        eq(schoolNoticeAttachments.noticeId, schoolNotices.id),
        eq(schoolNoticeAttachments.workspaceId, schoolNotices.workspaceId),
      ),
    )
    .where(audienceFilter ? and(eq(schoolNotices.workspaceId, workspaceId), audienceFilter) : eq(schoolNotices.workspaceId, workspaceId))
    .orderBy(desc(schoolNotices.createdAt))
    .limit(100);
  return rows.map(({ notice, attachment }) => ({ ...notice, attachment }));
}

export async function createSchoolNotice(input: {
  workspaceId: number;
  title: string;
  body: string;
  authorEmail: string;
  audience: NoticeAudience;
}): Promise<SchoolNotice> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const values = {
    workspaceId: input.workspaceId,
    title: input.title.trim(),
    body: input.body.trim(),
    authorEmail: normalizeEmail(input.authorEmail),
    audience: input.audience,
  };
  const result = await db.insert(schoolNotices).values(values);
  const records = await db.select().from(schoolNotices).where(eq(schoolNotices.id, Number(result[0].insertId))).limit(1);
  if (!records[0]) throw new Error("School notice could not be saved");
  return records[0];
}

export type SchoolHomeworkWithAttachment = SchoolHomework & { attachment: SchoolHomeworkAttachment | null };

export async function listSchoolHomework(workspaceId: number, classNumber?: number): Promise<SchoolHomeworkWithAttachment[]> {
  const db = await getDb();
  if (!db) return [];
  const filters = classNumber === undefined
    ? eq(schoolHomework.workspaceId, workspaceId)
    : and(eq(schoolHomework.workspaceId, workspaceId), eq(schoolHomework.classNumber, classNumber));
  const rows = await db
    .select({ homework: schoolHomework, attachment: schoolHomeworkAttachments })
    .from(schoolHomework)
    .leftJoin(schoolHomeworkAttachments, and(eq(schoolHomeworkAttachments.homeworkId, schoolHomework.id), eq(schoolHomeworkAttachments.workspaceId, schoolHomework.workspaceId)))
    .where(filters)
    .orderBy(desc(schoolHomework.homeworkDate), desc(schoolHomework.createdAt))
    .limit(200);
  return rows.map(({ homework, attachment }) => ({ ...homework, attachment }));
}

export async function createSchoolHomework(input: {
  workspaceId: number;
  classNumber: number;
  subject: string;
  homeworkDate: string;
  dueDate?: string | null;
  details: string;
  authorEmail: string;
}): Promise<SchoolHomework> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const values = { ...input, subject: input.subject.trim(), homeworkDate: input.homeworkDate.trim(), dueDate: input.dueDate?.trim() || null, details: input.details.trim(), authorEmail: normalizeEmail(input.authorEmail) };
  const result = await db.insert(schoolHomework).values(values);
  const records = await db.select().from(schoolHomework).where(eq(schoolHomework.id, Number(result[0].insertId))).limit(1);
  if (!records[0]) throw new Error("Homework could not be saved");
  return records[0];
}

export async function createSchoolHomeworkAttachment(input: {
  workspaceId: number;
  homeworkId: number;
  storageKey: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
}): Promise<SchoolHomeworkAttachment> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.insert(schoolHomeworkAttachments).values(input);
  const records = await db.select().from(schoolHomeworkAttachments).where(and(eq(schoolHomeworkAttachments.workspaceId, input.workspaceId), eq(schoolHomeworkAttachments.homeworkId, input.homeworkId))).limit(1);
  if (!records[0]) throw new Error("Homework photo could not be saved");
  return records[0];
}

export async function getSchoolHomeworkAttachment(workspaceId: number, attachmentId: number): Promise<SchoolHomeworkAttachment | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const records = await db.select().from(schoolHomeworkAttachments).where(and(eq(schoolHomeworkAttachments.workspaceId, workspaceId), eq(schoolHomeworkAttachments.id, attachmentId))).limit(1);
  return records[0];
}

export async function deleteSchoolNotice(workspaceId: number, noticeId: number) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.delete(schoolNotices).where(and(eq(schoolNotices.workspaceId, workspaceId), eq(schoolNotices.id, noticeId)));
}

export async function createSchoolNoticeAttachment(input: {
  workspaceId: number;
  noticeId: number;
  storageKey: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
}): Promise<SchoolNoticeAttachment> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.insert(schoolNoticeAttachments).values(input);
  const records = await db
    .select()
    .from(schoolNoticeAttachments)
    .where(and(eq(schoolNoticeAttachments.workspaceId, input.workspaceId), eq(schoolNoticeAttachments.noticeId, input.noticeId)))
    .limit(1);
  if (!records[0]) throw new Error("Notice attachment could not be saved");
  return records[0];
}

export async function getSchoolNoticeAttachment(workspaceId: number, attachmentId: number): Promise<SchoolNoticeAttachment | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const records = await db
    .select()
    .from(schoolNoticeAttachments)
    .where(and(eq(schoolNoticeAttachments.workspaceId, workspaceId), eq(schoolNoticeAttachments.id, attachmentId)))
    .limit(1);
  return records[0];
}

export async function upsertSchoolNoticeDevice(input: {
  workspaceId: number;
  email: string;
  expoPushToken: string;
  platform: string;
}): Promise<SchoolNoticeDevice> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const values = {
    workspaceId: input.workspaceId,
    email: normalizeEmail(input.email),
    expoPushToken: input.expoPushToken,
    platform: input.platform,
  };
  await db.insert(schoolNoticeDevices).values(values).onDuplicateKeyUpdate({
    set: { email: values.email, platform: values.platform, updatedAt: new Date() },
  });
  const records = await db
    .select()
    .from(schoolNoticeDevices)
    .where(and(eq(schoolNoticeDevices.workspaceId, values.workspaceId), eq(schoolNoticeDevices.expoPushToken, values.expoPushToken)))
    .limit(1);
  if (!records[0]) throw new Error("Notice device could not be registered");
  return records[0];
}

export async function listSchoolNoticeDevices(workspaceId: number): Promise<SchoolNoticeDevice[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolNoticeDevices).where(eq(schoolNoticeDevices.workspaceId, workspaceId));
}

export async function listSchoolNoticeDevicesForAudience(workspaceId: number, audience: NoticeAudience): Promise<SchoolNoticeDevice[]> {
  const devices = await listSchoolNoticeDevices(workspaceId);
  if (audience === "all") return devices;
  const members = await listSchoolWorkspaceMembers(workspaceId);
  const memberRoles = new Map(members.map((member) => [normalizeEmail(member.email), member.role]));
  return devices.filter((device) => {
    const role = memberRoles.get(normalizeEmail(device.email));
    if (audience === "guardians") return role === "guardian" || normalizeEmail(device.email) === "guardian@school.local";
    return role === "admin" || role === "viewer" || role === "attendance_teacher" || role === "class_teacher" || role === "attendance_class_teacher" || role === "principal" || role === "accountant";
  });
}

export async function createSchoolAdminMessage(input: { workspaceId: number; senderEmail: string; recipientEmail?: string; body: string }): Promise<SchoolAdminMessage> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const result = await db.insert(schoolAdminMessages).values({ workspaceId: input.workspaceId, senderEmail: normalizeEmail(input.senderEmail), recipientEmail: input.recipientEmail ? normalizeEmail(input.recipientEmail) : null, body: input.body.trim(), status: "unread" });
  const rows = await db.select().from(schoolAdminMessages).where(eq(schoolAdminMessages.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Message could not be saved");
  return rows[0];
}

export async function listSchoolAdminMessages(workspaceId: number): Promise<SchoolAdminMessage[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolAdminMessages).where(and(eq(schoolAdminMessages.workspaceId, workspaceId), isNull(schoolAdminMessages.recipientEmail))).orderBy(desc(schoolAdminMessages.createdAt)).limit(200);
}

export async function listSchoolMessagesForTeacher(workspaceId: number, email: string): Promise<SchoolAdminMessage[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolAdminMessages).where(and(eq(schoolAdminMessages.workspaceId, workspaceId), eq(schoolAdminMessages.recipientEmail, normalizeEmail(email)))).orderBy(desc(schoolAdminMessages.createdAt)).limit(200);
}

export async function markSchoolAdminMessageRead(workspaceId: number, id: number, recipientEmail?: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const recipientFilter = recipientEmail ? eq(schoolAdminMessages.recipientEmail, normalizeEmail(recipientEmail)) : isNull(schoolAdminMessages.recipientEmail);
  await db.update(schoolAdminMessages).set({ status: "read", updatedAt: new Date() }).where(and(eq(schoolAdminMessages.workspaceId, workspaceId), eq(schoolAdminMessages.id, id), recipientFilter));
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizeEmail(email)))
    .limit(2);

  if (result.length > 1) {
    throw new Error("Multiple user records found for this email");
  }

  return result[0];
}


export async function createSchoolFileBlob(input: {
  storageKey: string;
  contentBase64: string;
  contentType: string;
}): Promise<void> {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  await database.insert(schoolFileBlobs).values(input);
}

export async function getSchoolFileBlob(storageKey: string) {
  const database = await getDb();
  if (!database) return undefined;
  const rows = await database.select().from(schoolFileBlobs).where(eq(schoolFileBlobs.storageKey, storageKey)).limit(1);
  return rows[0];
}

export async function createMobileOAuthCode(input: {
  codeHash: string;
  sessionToken: string;
  userJson: string;
  expiresAt: Date;
}): Promise<void> {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  await database.delete(mobileOAuthCodes).where(lt(mobileOAuthCodes.expiresAt, new Date()));
  await database.insert(mobileOAuthCodes).values(input);
}

export async function consumeMobileOAuthCode(codeHash: string) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  return database.transaction(async (tx) => {
    const rows = await tx.select().from(mobileOAuthCodes)
      .where(and(eq(mobileOAuthCodes.codeHash, codeHash), gt(mobileOAuthCodes.expiresAt, new Date())))
      .for("update").limit(1);
    const code = rows[0];
    if (!code) return undefined;
    await tx.delete(mobileOAuthCodes).where(eq(mobileOAuthCodes.id, code.id));
    return code;
  });
}


export async function createSchoolLeaveRequest(input: {
  workspaceId: number;
  teacherId: string;
  teacherName: string;
  teacherEmail: string;
  leaveType: "casual" | "sick" | "personal" | "other";
  startDate: string;
  endDate: string;
  reason: string;
}): Promise<SchoolLeaveRequest> {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const result = await database.insert(schoolLeaveRequests).values({
    ...input,
    teacherEmail: normalizeEmail(input.teacherEmail),
    reason: input.reason.trim(),
    status: "pending",
  });
  const rows = await database.select().from(schoolLeaveRequests)
    .where(eq(schoolLeaveRequests.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Leave request could not be saved");
  return rows[0];
}

export async function listSchoolLeaveRequests(workspaceId: number, teacherEmail?: string): Promise<SchoolLeaveRequest[]> {
  const database = await getDb();
  if (!database) return [];
  const filter = teacherEmail
    ? and(eq(schoolLeaveRequests.workspaceId, workspaceId), eq(schoolLeaveRequests.teacherEmail, normalizeEmail(teacherEmail)))
    : eq(schoolLeaveRequests.workspaceId, workspaceId);
  return database.select().from(schoolLeaveRequests).where(filter)
    .orderBy(desc(schoolLeaveRequests.createdAt)).limit(200);
}

export async function getSchoolLeaveRequest(workspaceId: number, id: number): Promise<SchoolLeaveRequest | undefined> {
  const database = await getDb();
  if (!database) return undefined;
  const rows = await database.select().from(schoolLeaveRequests)
    .where(and(eq(schoolLeaveRequests.workspaceId, workspaceId), eq(schoolLeaveRequests.id, id))).limit(1);
  return rows[0];
}

export async function reviewSchoolLeaveRequest(input: {
  workspaceId: number;
  id: number;
  status: "approved" | "rejected";
  reviewerEmail: string;
  reviewNote?: string;
}): Promise<SchoolLeaveRequest | undefined> {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const result = await database.update(schoolLeaveRequests).set({
    status: input.status,
    reviewerEmail: normalizeEmail(input.reviewerEmail),
    reviewNote: input.reviewNote?.trim() || null,
    updatedAt: new Date(),
  }).where(and(
    eq(schoolLeaveRequests.workspaceId, input.workspaceId),
    eq(schoolLeaveRequests.id, input.id),
    eq(schoolLeaveRequests.status, "pending"),
  ));
  if (Number(result[0].affectedRows ?? 0) === 0) return undefined;
  return getSchoolLeaveRequest(input.workspaceId, input.id);
}

export async function cancelSchoolLeaveRequest(input: {
  workspaceId: number;
  id: number;
  teacherEmail: string;
}): Promise<boolean> {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const result = await database.update(schoolLeaveRequests).set({
    status: "cancelled",
    updatedAt: new Date(),
  }).where(and(
    eq(schoolLeaveRequests.workspaceId, input.workspaceId),
    eq(schoolLeaveRequests.id, input.id),
    eq(schoolLeaveRequests.teacherEmail, normalizeEmail(input.teacherEmail)),
    eq(schoolLeaveRequests.status, "pending"),
  ));
  return Number(result[0].affectedRows ?? 0) > 0;
}

export async function createSchoolAuditLog(input: {
  workspaceId: number;
  actorEmail: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
}): Promise<SchoolAuditLog> {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const result = await database.insert(schoolAuditLogs).values({
    ...input,
    actorEmail: normalizeEmail(input.actorEmail),
    actorName: input.actorName.trim().slice(0, 255),
    action: input.action.slice(0, 64),
    entityType: input.entityType.slice(0, 64),
    entityId: input.entityId?.slice(0, 96) ?? null,
    summary: input.summary.trim().slice(0, 500),
  });
  const rows = await database.select().from(schoolAuditLogs)
    .where(eq(schoolAuditLogs.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Audit event could not be saved");
  return rows[0];
}

export async function listSchoolAuditLogs(workspaceId: number, limit = 100): Promise<SchoolAuditLog[]> {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(schoolAuditLogs)
    .where(eq(schoolAuditLogs.workspaceId, workspaceId))
    .orderBy(desc(schoolAuditLogs.createdAt))
    .limit(Math.min(Math.max(limit, 1), 250));
}

export async function createSchoolWorkspaceBackup(input: {
  workspaceId: number;
  createdByEmail: string;
  backupType: "automatic" | "manual" | "pre-restore";
  stateJson: string;
  stateUpdatedAt: Date;
}): Promise<SchoolWorkspaceBackup> {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const result = await database.insert(schoolWorkspaceBackups).values({
    ...input,
    createdByEmail: normalizeEmail(input.createdByEmail),
  });
  const recentBackupRows = await database.select({ id: schoolWorkspaceBackups.id })
    .from(schoolWorkspaceBackups)
    .where(eq(schoolWorkspaceBackups.workspaceId, input.workspaceId))
    .orderBy(desc(schoolWorkspaceBackups.createdAt))
    .limit(51);
  const expiredBackupIds = recentBackupRows.slice(50).map((item) => item.id);
  if (expiredBackupIds.length) {
    await database.delete(schoolWorkspaceBackups).where(inArray(schoolWorkspaceBackups.id, expiredBackupIds));
  }
  const rows = await database.select().from(schoolWorkspaceBackups)
    .where(eq(schoolWorkspaceBackups.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("School backup could not be saved");
  return rows[0];
}

export async function listSchoolWorkspaceBackups(workspaceId: number, limit = 30) {
  const database = await getDb();
  if (!database) return [];
  return database.select({
    id: schoolWorkspaceBackups.id,
    createdByEmail: schoolWorkspaceBackups.createdByEmail,
    backupType: schoolWorkspaceBackups.backupType,
    stateUpdatedAt: schoolWorkspaceBackups.stateUpdatedAt,
    createdAt: schoolWorkspaceBackups.createdAt,
  }).from(schoolWorkspaceBackups)
    .where(eq(schoolWorkspaceBackups.workspaceId, workspaceId))
    .orderBy(desc(schoolWorkspaceBackups.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));
}

export async function getSchoolWorkspaceBackup(workspaceId: number, id: number): Promise<SchoolWorkspaceBackup | undefined> {
  const database = await getDb();
  if (!database) return undefined;
  const rows = await database.select().from(schoolWorkspaceBackups)
    .where(and(eq(schoolWorkspaceBackups.workspaceId, workspaceId), eq(schoolWorkspaceBackups.id, id))).limit(1);
  return rows[0];
}

/** Exact replacement is reserved for an explicitly confirmed administrator restore. */
export async function replaceSchoolWorkspaceState(
  workspaceId: number,
  input: { stateJson: string; stateUpdatedAt: Date },
): Promise<SchoolWorkspaceState> {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  return database.transaction(async (tx) => {
    await tx.insert(schoolWorkspaceStates).values({
      workspaceId,
      stateJson: JSON.stringify(EMPTY_SCHOOL_STATE),
      stateUpdatedAt: input.stateUpdatedAt,
    }).onDuplicateKeyUpdate({ set: { updatedAt: new Date() } });
    const rows = await tx.select().from(schoolWorkspaceStates)
      .where(eq(schoolWorkspaceStates.workspaceId, workspaceId)).for("update").limit(1);
    if (!rows[0]) throw new Error("School workspace state could not be locked for restore");
    const normalized = parseSchoolState(JSON.parse(input.stateJson));
    await tx.update(schoolWorkspaceStates).set({
      stateJson: JSON.stringify(normalized),
      stateUpdatedAt: input.stateUpdatedAt,
      updatedAt: new Date(),
    }).where(eq(schoolWorkspaceStates.workspaceId, workspaceId));
    const saved = await tx.select().from(schoolWorkspaceStates)
      .where(eq(schoolWorkspaceStates.workspaceId, workspaceId)).limit(1);
    if (!saved[0]) throw new Error("Restored school register could not be verified");
    return saved[0];
  });
}
