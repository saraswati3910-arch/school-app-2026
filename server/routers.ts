import { COOKIE_NAME } from "../shared/const.js";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import * as db from "./db";
import * as lmsDb from "./lms-db";
import { summarizeFeeAccount, validateFeePayment } from "../lib/accounting";
import { CLASS_NUMBERS, EMPTY_SCHOOL_STATE, getExamComponentMax, mergeSchoolStates, parseSchoolState, type SchoolClass } from "../lib/school-data";
import { getRoutineEntry, getRoutineForTermDay } from "../lib/class-routine";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { storageGetSignedUrl, storagePut } from "./storage";
import { isSharedGuestCredential, SHARED_GUEST_EMAIL, SHARED_GUEST_NAME, SHARED_GUEST_OPEN_ID, SHARED_GUEST_SESSION_MS } from "./_core/shared-guest";
import { adminOpenIdForEmail, authenticateSchoolRole, ROLE_IDENTITIES, ROLE_SESSION_MS, roleForOpenId, teacherOpenIdForEmail } from "./_core/role-auth";
import { sdk } from "./_core/sdk";
import { projectClassTeacherState, projectGuardianState, projectSharedGuardianState } from "./_core/guardian-projection";
import { invokeLLM } from "./_core/llm";

const attendanceStatus = z.enum(["present", "absent", "late"]);
const proxyAssignment = z.object({
  id: z.string().min(1).max(96),
  date: z.string().min(1).max(16),
  classNumber: z.number().int().min(-2).max(10),
  period: z.string().min(1).max(16),
  absentTeacherId: z.string().min(1).max(96),
  coverTeacherId: z.string().min(1).max(96),
  coverTeacherName: z.string().trim().max(255).optional(),
  routineTerm: z.string().min(1).max(64).optional(),
  routineDay: z.enum(["All days", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]).optional(),
  notes: z.string().max(1000).optional(),
  createdAt: z.string().min(1).max(64),
  updatedAt: z.string().min(1).max(64).optional(),
});

const cloudAttendanceInput = z.object({
  recordId: z.string().min(1).max(96),
  classNumber: z.number().int().min(-2).max(10),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  marks: z.record(z.string().min(1).max(96), attendanceStatus),
  proxyAssignments: z.array(proxyAssignment).max(16),
});

const schoolClass = z.number().int().min(-2).max(10);
const timestampText = z.string().datetime({ offset: true });
async function recordSchoolAudit(
  access: { workspace: { id: number }; member: { email: string; role: db.SchoolWorkspaceRole } },
  actorName: string,
  action: string,
  entityType: string,
  summary: string,
  entityId?: string,
) {
  if (typeof db.createSchoolAuditLog !== "function") return;
  try {
    await db.createSchoolAuditLog({
      workspaceId: access.workspace.id,
      actorEmail: access.member.email,
      actorName: actorName || access.member.email,
      actorRole: access.member.role,
      action,
      entityType,
      entityId,
      summary,
    });
  } catch (error) {
    // Audit logging must never turn a successful register save into a failed
    // user operation, but the failure remains visible in server logs.
    console.warn("[School audit] Could not record activity:", error);
  }
}

async function recordLoginActivity(input: { workspaceId: number; email: string; role: db.SchoolWorkspaceRole; displayName: string; loginMethod: string }) {
  if (typeof db.recordSchoolLoginActivity !== "function") return;
  try {
    const result = db.recordSchoolLoginActivity(input);
    if (result && typeof result.catch === "function") await result.catch((error) => console.warn("[Login activity] Could not record sign-in:", error));
  } catch (error) {
    console.warn("[Login activity] Could not record sign-in:", error);
  }
}
const guardianRequestInput = z.object({
  email: z.string().email().max(320),
  requestedStudentName: z.string().trim().max(255).default(""),
  requestedClassNumber: schoolClass.default(-2),
});
const guardianReviewInput = z.object({
  id: z.number().int().positive(),
  status: z.enum(["approved", "rejected"]),
  studentId: z.string().min(1).max(96).optional(),
});
const routineDay = z.enum(["All days", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
const noticeAttachment = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  byteSize: z.number().int().min(1).max(2_500_000),
  base64: z.string().min(4).max(3_500_000),
});
const homeworkAttachment = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  byteSize: z.number().int().min(1).max(2_500_000),
  base64: z.string().min(4).max(3_500_000),
});
const schoolHomeworkCreate = z.object({
  classNumber: schoolClass,
  subject: z.string().trim().min(1).max(160),
  homeworkDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  details: z.string().trim().min(1).max(5000),
  attachment: homeworkAttachment.optional(),
});
const student = z.object({
  id: z.string().min(1).max(96),
  fullName: z.string().min(1).max(255),
  classNumber: schoolClass,
  dateOfBirth: z.string().max(16),
  parentNames: z.string().max(500),
  guardianName: z.string().max(255),
  guardianPhone: z.string().max(64),
  address: z.string().max(1000).optional(),
  notes: z.string().max(1000).optional(),
  isActive: z.boolean().optional(),
  createdAt: timestampText,
  updatedAt: timestampText,
});
const teacher = z.object({
  id: z.string().min(1).max(96),
  fullName: z.string().min(1).max(255),
  subject: z.string().max(255),
  homeClass: schoolClass.optional(),
  loginEmail: z.string().email().max(320).optional(),
  accessRole: z.enum(["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher", "principal"]).optional(),
  isAvailable: z.boolean(),
  notes: z.string().max(1000).optional(),
  createdAt: timestampText,
  updatedAt: timestampText,
});
const routineEntry = z.object({
  id: z.string().min(1).max(96),
  classNumber: schoolClass,
  term: z.string().min(1).max(64),
  day: routineDay,
  period: z.string().min(1).max(16),
  subject: z.string().min(1).max(255),
  teacherIds: z.array(z.string().min(1).max(96)).max(16),
  createdAt: timestampText,
  updatedAt: timestampText,
});
const syncedProxyAssignment = proxyAssignment.extend({ updatedAt: timestampText.optional() });
const attendanceRecord = z.object({
  id: z.string().min(1).max(96),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  classNumber: schoolClass,
  marks: z.record(z.string().min(1).max(96), attendanceStatus),
  absenceReasons: z.record(z.string().min(1).max(96), z.string().max(500)).optional(),
  proxyAssignments: z.array(syncedProxyAssignment).max(16).optional(),
  updatedByName: z.string().trim().max(255).optional(),
  updatedByEmail: z.string().email().max(320).optional(),
  updatedAt: timestampText,
});
const examSubject = z.object({
  id: z.string().min(1).max(96),
  classNumber: schoolClass,
  name: z.string().min(1).max(255),
  fullMarks: z.number().positive().max(1000),
  passMarks: z.number().min(0).max(1000),
  createdAt: timestampText,
  updatedAt: timestampText,
});
const marksPermission = z.object({
  id: z.string().min(1).max(96),
  teacherId: z.string().min(1).max(96),
  classNumber: schoolClass,
  subjectId: z.string().min(1).max(96),
  term: z.enum(["First Term", "Second Term", "Yearly"]),
  createdAt: timestampText,
  updatedAt: timestampText,
});
const examRecord = z.object({
  id: z.string().min(1).max(96),
  studentId: z.string().min(1).max(96),
  classNumber: schoolClass,
  term: z.enum(["First Term", "Second Term", "Yearly"]),
  marks: z.record(z.string().min(1).max(96), z.number().min(0).max(1000)),
  internalMarks: z.record(z.string().min(1).max(96), z.number().min(0).max(1000)).optional(),
  externalMarks: z.record(z.string().min(1).max(96), z.number().min(0).max(1000)).optional(),
  finalMarks: z.record(z.string().min(1).max(96), z.number().min(0).max(1000)).optional(),
  participationMarks: z.record(z.string().min(1).max(96), z.number().min(0).max(1000)).optional(),
  projectMarks: z.record(z.string().min(1).max(96), z.number().min(0).max(1000)).optional(),
  practicalMarks: z.record(z.string().min(1).max(96), z.number().min(0).max(1000)).optional(),
  projectPracticalMarks: z.record(z.string().min(1).max(96), z.number().min(0).max(1000)).optional(),
  internalExamMarks: z.record(z.string().min(1).max(96), z.number().min(0).max(1000)).optional(),
  updatedAt: timestampText,
});
const continuousAssessment = z.object({
  id: z.string().min(1).max(96),
  studentId: z.string().min(1).max(96),
  classNumber: schoolClass,
  framework: z.enum(["grades-1-3", "grades-4-5"]),
  term: z.enum(["First Term", "Second Term", "Yearly"]).optional(),
  lesson: z.string().max(500).optional(),
  area: z.string().min(1).max(255),
  indicator: z.string().min(1).max(1000),
  assessmentMethod: z.string().max(120).optional(),
  rating: z.number().int().min(1).max(4),
  phase: z.enum(["regular", "after_support"]),
  assessedDate: z.string().min(1).max(32),
  evidence: z.string().max(2000).optional(),
  nextStep: z.string().max(2000).optional(),
  createdAt: timestampText,
  updatedAt: timestampText,
});
const assessmentPermission = z.object({
  id: z.string().min(1).max(96),
  teacherId: z.string().min(1).max(96),
  classNumber: schoolClass,
  subject: z.string().min(1).max(255),
  term: z.enum(["First Term", "Second Term", "Yearly"]),
  createdAt: timestampText,
  updatedAt: timestampText,
});
const schoolAssessmentSave = z.object({
  studentId: z.string().min(1).max(96),
  classNumber: schoolClass,
  framework: z.enum(["grades-1-3", "grades-4-5"]),
  term: z.enum(["First Term", "Second Term", "Yearly"]).optional(),
  lesson: z.string().max(500).optional(),
  area: z.string().min(1).max(255),
  indicator: z.string().min(1).max(1000),
  assessmentMethod: z.string().max(120).optional(),
  rating: z.number().int().min(1).max(4),
  phase: z.enum(["regular", "after_support"]),
  assessedDate: z.string().min(1).max(32),
  evidence: z.string().max(2000).optional(),
  nextStep: z.string().max(2000).optional(),
});
const promotionRecord = z.object({
  id: z.string().min(1).max(96),
  fromYear: z.string().min(1).max(64),
  toYear: z.string().min(1).max(64),
  promotedStudentIds: z.array(z.string().min(1).max(96)).max(2000),
  retainedStudentIds: z.array(z.string().min(1).max(96)).max(2000),
  graduatingStudentIds: z.array(z.string().min(1).max(96)).max(2000),
  createdAt: timestampText,
  updatedAt: timestampText,
});
const activityEntry = z.object({
  id: z.string().min(1).max(96),
  category: z.enum(["student", "attendance", "academic-year", "backup", "notice", "proxy", "routine", "teacher", "homework"]),
  message: z.string().min(1).max(1000),
  actorEmail: z.string().email().max(320).optional(),
  createdAt: timestampText,
  updatedAt: timestampText,
});
const syncTombstone = z.object({
  entityType: z.enum(["student", "teacher", "attendance", "proxy", "routine", "exam-subject", "exam-record"]),
  recordId: z.string().min(1).max(96),
  deletedAt: timestampText,
});
const schoolIdentity = z.object({
  name: z.string().trim().min(1).max(255), address: z.string().trim().min(1).max(1000), logoUrl: z.string().url().max(2000).optional(),
  academicYear: z.string().max(64).optional(), examinationDate: z.string().max(32).optional(), principalName: z.string().max(255).optional(), classTeacherName: z.string().max(255).optional(), principalSignatureUrl: z.string().url().max(2000).optional(), classTeacherSignatureUrl: z.string().url().max(2000).optional(),
});
const schoolState = z.object({
  schoolIdentity: schoolIdentity.optional(),
  students: z.array(student).max(2000),
  teachers: z.array(teacher).max(300),
  attendanceRecords: z.array(attendanceRecord).max(6000),
  proxyAssignments: z.array(syncedProxyAssignment).max(5000),
  routineEntries: z.array(routineEntry).max(5000),
  examSubjects: z.array(examSubject).max(500).default([]),
  examRecords: z.array(examRecord).max(10000).default([]),
  continuousAssessments: z.array(continuousAssessment).max(50000).default([]),
  marksPermissions: z.array(marksPermission).max(500).default([]),
  assessmentPermissions: z.array(assessmentPermission).max(2000).default([]),
  academicYear: z.string().max(64).optional(),
  promotionHistory: z.array(promotionRecord).max(100).optional(),
  activityEntries: z.array(activityEntry).max(500).optional(),
  studentImportVersion: z.string().max(64).optional(),
  routineImportVersion: z.string().max(64).optional(),
  examSubjectImportVersion: z.string().max(64).optional(),
  syncTombstones: z.array(syncTombstone).max(10000).optional(),
  feeHeads: z.array(z.object({
    id: z.string().min(1).max(96), name: z.string().trim().min(1).max(120),
    description: z.string().max(500).optional(), isActive: z.boolean(),
    createdAt: timestampText, updatedAt: timestampText,
  })).max(100).default([]),
  classFeeStructures: z.array(z.object({
    id: z.string().min(1).max(96), classNumber: schoolClass, academicYear: z.string().trim().min(1).max(64),
    items: z.array(z.object({ feeHeadId: z.string().min(1).max(96), amount: z.number().int().min(0).max(10000000), frequency: z.enum(["one_time", "monthly", "termly", "yearly"]), periods: z.number().int().min(1).max(24).optional() })).max(100),
    isActive: z.boolean(), createdAt: timestampText, updatedAt: timestampText,
  })).max(200).default([]),
  studentFeeAdjustments: z.array(z.object({
    id: z.string().min(1).max(96), studentId: z.string().min(1).max(96), feeHeadId: z.string().min(1).max(96),
    academicYear: z.string().trim().min(1).max(64), kind: z.enum(["discount", "additional_charge"]),
    amount: z.number().int().min(0).max(10000000), reason: z.string().trim().min(1).max(500),
    approvedBy: z.string().trim().min(1).max(320), createdAt: timestampText, updatedAt: timestampText,
  })).max(20000).default([]),
  feePayments: z.array(z.object({
    id: z.string().min(1).max(96), receiptNumber: z.string().trim().min(1).max(64),
    studentId: z.string().min(1).max(96), academicYear: z.string().trim().min(1).max(64),
    paidAt: timestampText, method: z.enum(["cash", "bank", "online", "cheque"]),
    amount: z.number().int().positive().max(10000000), coveredMonths: z.array(z.enum(["Baisakh", "Jestha", "Asar", "Shrawan", "Bhadau", "Asoj", "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra"])).max(12).optional(), receivedBy: z.string().trim().min(1).max(320),
    note: z.string().max(500).optional(), reversedAt: timestampText.optional(),
    reversedBy: z.string().max(320).optional(), reversalReason: z.string().max(500).optional(),
    updatedAt: timestampText,
  })).max(100000).default([]),
});
const schoolMarksSave = z.object({
  classNumber: schoolClass,
  term: z.enum(["First Term", "Second Term", "Yearly"]),
  subjectId: z.string().min(1).max(96),
  component: z.enum(["internal", "participation", "project", "practical", "projectPractical", "internalExam", "external", "final"]).default("external"),
  marksByStudent: z.record(z.string().min(1).max(96), z.number().min(0).max(1000).nullable()),
});
const schoolAttendanceSave = z.object({
  classNumber: schoolClass,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  term: z.string().min(1).max(64),
  day: routineDay,
  marks: z.record(z.string().min(1).max(96), attendanceStatus),
  absenceReasons: z.record(z.string().min(1).max(96), z.string().trim().max(500)).optional(),
});
const studentDetailsPatch = z.object({
  fullName: z.string().trim().min(1).max(255).optional(),
  dateOfBirth: z.string().max(16).optional(),
  parentNames: z.string().max(500).optional(),
  guardianName: z.string().max(255).optional(),
  guardianPhone: z.string().max(64).optional(),
  address: z.string().max(1000).optional(),
  notes: z.string().max(1000).optional(),
});

type WorkspaceAccess = NonNullable<Awaited<ReturnType<typeof db.getOrBootstrapSchoolWorkspaceAccess>>>;

function projectWorkspaceStateForMember(state: ReturnType<typeof parseSchoolState>, access: WorkspaceAccess) {
  if (access.member.role === "accountant") {
    return {
      ...EMPTY_SCHOOL_STATE,
      schoolIdentity: state.schoolIdentity,
      academicYear: state.academicYear,
      students: state.students.map((student) => ({
        ...student, dateOfBirth: "", parentNames: "", guardianName: student.guardianName ?? "", guardianPhone: "",
        address: undefined, notes: undefined,
      })),
      feeHeads: state.feeHeads ?? [],
      classFeeStructures: state.classFeeStructures ?? [],
      studentFeeAdjustments: state.studentFeeAdjustments ?? [],
      feePayments: state.feePayments ?? [],
    };
  }
  if (access.member.role === "class_teacher" || access.member.role === "attendance_class_teacher") {
    const teacher = state.teachers.find((item) => item.id === access.member.teacherId);
    return projectClassTeacherState(state, access.member.teacherId ?? "", teacher?.homeClass);
  }
  return state;
}

function sharedGuestWorkspaceAccess(workspace: Awaited<ReturnType<typeof db.getSchoolWorkspaceBySlug>>): WorkspaceAccess | undefined {
  if (!workspace) return undefined;
  const now = new Date();
  return {
    workspace,
    member: {
      id: 0,
      workspaceId: workspace.id,
      email: SHARED_GUEST_EMAIL,
      role: "guardian",
      teacherId: null,
      studentId: null,
      createdAt: now,
      updatedAt: now,
    },
  } as WorkspaceAccess;
}

function roleWorkspaceAccess(workspace: Awaited<ReturnType<typeof db.getSchoolWorkspaceBySlug>>, role: "teacher" | "guardian" | "admin", teacherId?: string, teacherAccessRole?: "viewer" | "attendance_teacher" | "class_teacher" | "attendance_class_teacher" | "principal", teacherEmail?: string, accountEmail?: string): WorkspaceAccess | undefined {
  if (!workspace) return undefined;
  const now = new Date();
  const identity = ROLE_IDENTITIES[role];
  return {
    workspace,
    member: {
      id: role === "admin" ? -5 : role === "teacher" ? -4 : -3,
      workspaceId: workspace.id,
      email: role === "teacher" ? teacherEmail ?? identity.email : role === "admin" ? accountEmail ?? identity.email : identity.email,
      role: role === "admin" ? "admin" : role === "guardian" ? "guardian" : teacherAccessRole ?? "viewer",
      teacherId: teacherId ?? null,
      studentId: null,
      createdAt: now,
      updatedAt: now,
    },
  } as WorkspaceAccess;
}

async function requireWorkspaceAccess(ctx: { req: { header: (name: string) => string | undefined }; user: { email: string | null; openId: string } }) {
  const request = ctx.req as { header?: (name: string) => string | undefined; headers?: Record<string, string | string[] | undefined> };
  const headerValue = typeof request.header === "function" ? request.header("x-school-workspace") : request.headers?.["x-school-workspace"];
  const selectedKey = Array.isArray(headerValue) ? headerValue[0] : headerValue;

  // Resolve individual username/password accounts directly to their school
  // workspace member. These accounts use school-account:<id>:<version>
  // identities and do not have a Gmail membership row.
  const schoolAccountMatch = /^school-account:(\d+):(\d+)$/.exec(ctx.user.openId);
  if (schoolAccountMatch) {
    const account = await db.getSchoolLoginAccountForSession(
      Number(schoolAccountMatch[1]),
      Number(schoolAccountMatch[2]),
    );
    if (!account) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "This school account is disabled or its password was reset. Sign in again." });
    }
    if (selectedKey && selectedKey !== db.SCHOOL_WORKSPACE_SLUG) {
      throw new TRPCError({ code: "FORBIDDEN", message: "This school login is limited to the primary school workspace." });
    }
    const workspace = await db.getSchoolWorkspaceBySlug();
    if (!workspace || workspace.id !== account.workspaceId) {
      throw new TRPCError({ code: "FORBIDDEN", message: "This account is not assigned to the active school workspace." });
    }
    const now = new Date();
    return {
      workspace,
      member: {
        id: -100000 - account.id,
        workspaceId: account.workspaceId,
        email: db.schoolLoginAccountEmail(account.id),
        role: account.accountRole === "teacher" ? account.teacherAccessRole ?? "viewer" : "guardian",
        teacherId: account.teacherId ?? null,
        studentId: account.studentId ?? null,
        createdAt: account.createdAt ?? now,
        updatedAt: account.updatedAt ?? now,
      },
    } as WorkspaceAccess;
  }

  const schoolRole = roleForOpenId(ctx.user.openId);
  if (schoolRole) {
    if (selectedKey && selectedKey !== db.SCHOOL_WORKSPACE_SLUG) throw new TRPCError({ code: "FORBIDDEN", message: "This school login is limited to the primary school workspace." });
    const workspace = await db.getSchoolWorkspaceBySlug();
    if (!workspace) throw new TRPCError({ code: "FORBIDDEN", message: "The school workspace is not ready yet." });
    const workspaceState = workspace ? readableWorkspaceState(await db.getSchoolWorkspaceState(workspace.id)) : EMPTY_SCHOOL_STATE;
    const teacherEmail = schoolRole === "teacher" ? ctx.user.email?.trim().toLowerCase() : undefined;
    const assignedMember = teacherEmail ? await db.getSchoolWorkspaceMember(workspace.id, teacherEmail) : undefined;
    const linkedTeacher = schoolRole === "teacher"
      ? assignedMember?.teacherId
        ? workspaceState.teachers.find((teacher) => teacher.id === assignedMember.teacherId)
        : workspaceState.teachers.find((teacher) => teacher.loginEmail?.trim().toLowerCase() === (teacherEmail ?? ROLE_IDENTITIES.teacher.email))
      : undefined;
    const assignedTeacherRole = assignedMember?.role === "attendance_teacher" || assignedMember?.role === "class_teacher" || assignedMember?.role === "attendance_class_teacher" || assignedMember?.role === "viewer"
      ? assignedMember.role
      : linkedTeacher?.accessRole;
    const roleAccess = roleWorkspaceAccess(workspace, schoolRole, linkedTeacher?.id, assignedTeacherRole, teacherEmail, ctx.user.email ?? undefined);
    if (!roleAccess) throw new TRPCError({ code: "FORBIDDEN", message: "The school workspace is not ready yet." });
    return roleAccess;
  }
  if (ctx.user.openId === SHARED_GUEST_OPEN_ID) {
    if (selectedKey && selectedKey !== db.SCHOOL_WORKSPACE_SLUG) {
      throw new TRPCError({ code: "FORBIDDEN", message: "The shared guardian account is limited to the primary school workspace." });
    }
    const guestAccess = sharedGuestWorkspaceAccess(await db.getSchoolWorkspaceBySlug());
    if (!guestAccess) throw new TRPCError({ code: "FORBIDDEN", message: "The school workspace is not ready yet." });
    return guestAccess;
  }
  const access = selectedKey
    ? await db.getSchoolWorkspaceAccessByKey(ctx.user.email, selectedKey)
    : await db.getOrBootstrapSchoolWorkspaceAccess(ctx.user.email);
  if (!access) {
    throw new TRPCError({ code: "FORBIDDEN", message: selectedKey ? "This Gmail has not been invited to the selected school workspace." : "This Gmail has not been added to the school workspace. Ask the administrator to add it in teacher details." });
  }
  return access;
}

function requireAdministrator(access: WorkspaceAccess) {
  if (access.member.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Only the school administrator can manage staff access or edit the school register." });
  }
}

function canManageLmsContent(access: WorkspaceAccess, ownerEmail: string) {
  if (access.member.role === "admin") return true;
  const roleCanEdit = access.member.role === "attendance_teacher" ||
    access.member.role === "class_teacher" ||
    access.member.role === "attendance_class_teacher" ||
    access.member.role === "principal";
  return roleCanEdit && ownerEmail.trim().toLowerCase() === access.member.email.trim().toLowerCase();
}

function readableWorkspaceState(record: { stateJson: string } | undefined) {
  return record ? parseSchoolState(schoolState.parse(parseJson(record.stateJson, {}))) : EMPTY_SCHOOL_STATE;
}

function homeworkClassScope(access: WorkspaceAccess, state: ReturnType<typeof parseSchoolState>): Set<number> | undefined {
  if (access.member.role === "admin" || access.member.role === "viewer" || access.member.role === "principal") return undefined;
  // Guardians may read homework posted for every class; they remain read-only
  // because the create mutation explicitly rejects guardian accounts.
  if (access.member.role === "guardian") return undefined;
  if (!access.member.teacherId) return new Set();
  const teacher = state.teachers.find((item) => item.id === access.member.teacherId);
  if (!teacher) return new Set();
  const classes = new Set<number>();
  if (teacher.homeClass) classes.add(teacher.homeClass);
  state.routineEntries.filter((entry) => entry.teacherIds.includes(teacher.id)).forEach((entry) => classes.add(entry.classNumber));
  return classes;
}

async function listClassHomeworkDevices(workspaceId: number, classNumber: number, state: ReturnType<typeof parseSchoolState>) {
  const members = await db.listSchoolWorkspaceMembers(workspaceId);
  const membersByEmail = new Map(members.map((member) => [member.email.trim().toLowerCase(), member]));
  const studentsById = new Map(state.students.map((student) => [student.id, student]));
  const teachersById = new Map(state.teachers.map((teacher) => [teacher.id, teacher]));
  const classTeacherIds = new Set(state.routineEntries.filter((entry) => entry.classNumber === classNumber).flatMap((entry) => entry.teacherIds));
  const devices = await db.listSchoolNoticeDevices(workspaceId);
  return devices.filter((device) => {
    const member = membersByEmail.get(device.email.trim().toLowerCase());
    if (!member) return false;
    if (member.role === "admin" || member.role === "viewer" || member.role === "principal") return true;
    if (member.role === "guardian") return Boolean(member.studentId && studentsById.get(member.studentId)?.classNumber === classNumber);
    const teacher = member.teacherId ? teachersById.get(member.teacherId) : undefined;
    return Boolean(teacher && (teacher.homeClass === classNumber || classTeacherIds.has(teacher.id)));
  });
}





function assertHomeClassAttendanceAccess(
  access: WorkspaceAccess,
  state: ReturnType<typeof parseSchoolState>,
  classNumber: number,
) {
  if (access.member.role === "admin" || access.member.role === "principal") return;
  const isTeacher =
    access.member.role === "class_teacher" ||
    access.member.role === "attendance_class_teacher" ||
    access.member.role === "attendance_teacher";
  if (!isTeacher || !access.member.teacherId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This account has view-only attendance access." });
  }
  const teacher = state.teachers.find((item) => item.id === access.member.teacherId);
  if (!teacher?.homeClass || teacher.homeClass !== classNumber) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Attendance can be recorded only for your assigned Home Class." });
  }
}

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}


type ExpoPushMessage = {
  to: string;
  title: string;
  body: string;
  sound: "default";
  priority: "high";
  channelId: string;
  data: { screen: string; noticeId?: number; messageId?: number; homeworkId?: number; attendanceDate?: string; classNumber?: number };
};

async function deliverSchoolNoticePush(workspaceId: number, notice: { id: number; title: string; body: string }, audience: db.NoticeAudience) {
  const devices = await db.listSchoolNoticeDevicesForAudience(workspaceId, audience);
  const messages: ExpoPushMessage[] = devices.map((device) => ({
    to: device.expoPushToken,
    title: notice.title,
    body: notice.body.slice(0, 500),
    sound: "default",
    priority: "high",
    channelId: "school-alerts",
    data: { screen: "/notifications", noticeId: notice.id },
  }));
  for (let index = 0; index < messages.length; index += 100) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(messages.slice(index, index + 100)),
      });
      if (!response.ok) console.warn("[Notices] Expo push delivery request failed", response.status);
    } catch (error) {
      console.warn("[Notices] Expo push delivery request failed", error);
    }
  }
}

async function deliverAdminMessagePush(workspaceId: number, message: { id: number; body: string }, recipientEmail?: string) {
  const members = await db.listSchoolWorkspaceMembers(workspaceId);
  const recipientEmails = recipientEmail
    ? new Set([recipientEmail.toLowerCase()])
    : new Set(members.filter((member) => member.role === "admin").map((member) => member.email.toLowerCase()));
  const devices = (await db.listSchoolNoticeDevices(workspaceId)).filter((device) => recipientEmails.has(device.email.toLowerCase()));
  const messages: ExpoPushMessage[] = devices.map((device) => ({
    to: device.expoPushToken,
    title: recipientEmail ? "New message from school admin" : "New message for school admin",
    body: message.body.slice(0, 500),
    sound: "default",
    priority: "high",
    channelId: "school-alerts",
    data: { screen: "/notifications", messageId: message.id },
  }));
  for (let index = 0; index < messages.length; index += 100) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(messages.slice(index, index + 100)) });
      if (!response.ok) console.warn("[Messages] Expo push delivery request failed", response.status);
    } catch (error) {
      console.warn("[Messages] Expo push delivery request failed", error);
    }
  }
}

async function deliverHomeworkPush(workspaceId: number, homework: { id: number; classNumber: number; subject: string; details: string }, state: ReturnType<typeof parseSchoolState>) {
  const devices = await listClassHomeworkDevices(workspaceId, homework.classNumber, state);
  const messages: ExpoPushMessage[] = devices.map((device) => ({
    to: device.expoPushToken,
    title: `New homework · Class ${homework.classNumber}`,
    body: `${homework.subject}: ${homework.details}`.slice(0, 500),
    sound: "default",
    priority: "high",
    channelId: "school-alerts",
    data: { screen: "/notifications", homeworkId: homework.id },
  }));
  for (let index = 0; index < messages.length; index += 100) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(messages.slice(index, index + 100)) });
      if (!response.ok) console.warn("[Homework] Expo push delivery request failed", response.status);
    } catch (error) {
      console.warn("[Homework] Expo push delivery request failed", error);
    }
  }
}
async function deliverAttendanceSavedPush(workspaceId: number, input: { classNumber: number; date: string; present: number; absent: number }, teacherName: string, teacherEmail: string) {
  const members = await db.listSchoolWorkspaceMembers(workspaceId);
  const adminEmails = new Set(members.filter((member) => member.role === "admin").map((member) => member.email.toLowerCase()));
  const devices = (await db.listSchoolNoticeDevices(workspaceId)).filter((device) => adminEmails.has(device.email.toLowerCase()));
  const messages: ExpoPushMessage[] = devices.map((device) => ({
    to: device.expoPushToken,
    title: "Attendance saved",
    body: `${teacherName} (${teacherEmail}) saved Class ${input.classNumber} attendance for ${input.date}: ${input.present} present, ${input.absent} absent.`,
    sound: "default", priority: "high", channelId: "school-alerts",
    data: { screen: "/notifications", attendanceDate: input.date, classNumber: input.classNumber },
  }));
  for (let index = 0; index < messages.length; index += 100) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(messages.slice(index, index + 100)) });
      if (!response.ok) console.warn("[Attendance] Expo push delivery request failed", response.status);
    } catch (error) { console.warn("[Attendance] Expo push delivery failed", error); }
  }
}

export const appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
    guestAuth: router({
      login: publicProcedure
      .input(z.object({ username: z.string().trim().min(1).max(96), password: z.string().min(1).max(200), adminEmail: z.string().email().max(320).optional(), expectedRole: z.enum(["teacher", "principal", "guardian", "admin"]).optional() }))
      .mutation(async ({ ctx, input }) => {
        const schoolWorkspace = await db.getSchoolWorkspaceBySlug();
        if (schoolWorkspace) {
          const account = await db.authenticateSchoolLoginAccount(schoolWorkspace.id, input.username, input.password);
          if (account) {
            const accountRole = account.accountRole === "guardian" ? "guardian" : account.teacherAccessRole === "principal" ? "principal" : "teacher";
            if (input.expectedRole && input.expectedRole !== accountRole) {
              throw new TRPCError({ code: "UNAUTHORIZED", message: `This username does not have ${input.expectedRole} login access.` });
            }
            const openId = `school-account:${account.id}:${account.sessionVersion}`;
            const accountEmail = db.schoolLoginAccountEmail(account.id);
            const sessionToken = await sdk.createSessionToken(openId, { expiresInMs: ROLE_SESSION_MS, name: account.displayName });
            ctx.res.cookie(COOKIE_NAME, sessionToken, getSessionCookieOptions(ctx.req));
            const memberRole: db.SchoolWorkspaceRole = account.accountRole === "guardian" ? "guardian" : account.teacherAccessRole;
            await recordLoginActivity({
              workspaceId: schoolWorkspace.id,
              email: accountEmail,
              role: memberRole,
              displayName: account.displayName,
              loginMethod: "school-username",
            });
            return {
              sessionToken,
              user: {
                id: -100000 - account.id,
                openId,
                name: account.displayName,
                email: accountEmail,
                loginMethod: "school-username",
                lastSignedIn: new Date(),
              },
            };
          }
        }
        const schoolRole = authenticateSchoolRole(input.username, input.password);
        if (schoolRole) {
          if (input.expectedRole && input.expectedRole !== schoolRole) {
            throw new TRPCError({ code: "UNAUTHORIZED", message: `This username does not have ${input.expectedRole} login access.` });
          }
          const identity = ROLE_IDENTITIES[schoolRole];
          const accountEmail = schoolRole === "admin" ? input.adminEmail?.trim().toLowerCase() || db.INITIAL_ADMIN_EMAIL : identity.email;
          const openId = schoolRole === "admin" ? adminOpenIdForEmail(accountEmail) : identity.openId;
          const sessionToken = await sdk.createSessionToken(openId, { expiresInMs: ROLE_SESSION_MS, name: identity.name });
          ctx.res.cookie(COOKIE_NAME, sessionToken, getSessionCookieOptions(ctx.req));
          const workspace = await db.getSchoolWorkspaceBySlug();
          if (workspace && schoolRole !== "teacher") await recordLoginActivity({ workspaceId: workspace.id, email: accountEmail, role: schoolRole === "admin" ? "admin" : "guardian", displayName: identity.name, loginMethod: identity.loginMethod });
          return {
            sessionToken,
            user: {
              id: schoolRole === "admin" ? -5 : schoolRole === "teacher" ? -4 : -3,
              openId,
              name: identity.name,
              email: accountEmail,
              loginMethod: identity.loginMethod,
              lastSignedIn: new Date(),
            },
          };
        }
        if (input.expectedRole && input.expectedRole !== "guardian") {
          throw new TRPCError({ code: "UNAUTHORIZED", message: `This username does not have ${input.expectedRole} login access.` });
        }
        if (!isSharedGuestCredential(input.username, input.password)) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "The shared guardian username or password is incorrect." });
        }
        const sessionToken = await sdk.createSessionToken(SHARED_GUEST_OPEN_ID, { expiresInMs: SHARED_GUEST_SESSION_MS, name: SHARED_GUEST_NAME });
        ctx.res.cookie(COOKIE_NAME, sessionToken, getSessionCookieOptions(ctx.req));
        const workspace = await db.getSchoolWorkspaceBySlug();
        if (workspace) await recordLoginActivity({ workspaceId: workspace.id, email: SHARED_GUEST_EMAIL, role: "guardian", displayName: SHARED_GUEST_NAME, loginMethod: "shared-guardian" });
        return {
          sessionToken,
          user: {
            id: -2,
            openId: SHARED_GUEST_OPEN_ID,
            name: SHARED_GUEST_NAME,
            email: SHARED_GUEST_EMAIL,
            loginMethod: "shared-guardian",
            lastSignedIn: new Date(),
          },
        };
      }),
    bindTeacher: protectedProcedure
      .input(z.object({ email: z.string().email().max(320) }))
      .mutation(async ({ ctx, input }) => {
        if (roleForOpenId(ctx.user.openId) !== "teacher") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only the shared Teacher login can bind a teacher profile." });
        }
        const email = input.email.trim().toLowerCase();
        const workspace = await db.getSchoolWorkspaceBySlug();
        if (!workspace) throw new TRPCError({ code: "FORBIDDEN", message: "The school workspace is not ready yet." });
        const member = await db.getSchoolWorkspaceMember(workspace.id, email);
        const state = readableWorkspaceState(await db.getSchoolWorkspaceState(workspace.id));
        const teacher = member?.teacherId ? state.teachers.find((item) => item.id === member.teacherId) : undefined;
        if (!member || !teacher || member.role === "guardian" || member.role === "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "This Gmail has not been assigned to a teacher profile by the administrator." });
        }
        const identity = { openId: teacherOpenIdForEmail(email), email, name: teacher.fullName, loginMethod: "school-teacher" };
        const sessionToken = await sdk.createSessionToken(identity.openId, { expiresInMs: ROLE_SESSION_MS, name: identity.name });
        ctx.res.cookie(COOKIE_NAME, sessionToken, getSessionCookieOptions(ctx.req));
        await recordLoginActivity({ workspaceId: workspace.id, email, role: member.role, displayName: identity.name, loginMethod: identity.loginMethod });
        return { sessionToken, user: { id: -4, ...identity, lastSignedIn: new Date() } };
      }),
  }),
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  attendance: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const records = await db.listCloudAttendance(ctx.user.openId);
      return {
        records: records.map((record) => ({
          id: record.recordId,
          classNumber: record.classNumber,
          date: record.attendanceDate,
          marks: parseJson<Record<string, z.infer<typeof attendanceStatus>>>(record.marksJson, {}),
          proxyAssignments: parseJson<z.infer<typeof proxyAssignment>[]>(record.proxyAssignmentsJson, []),
          updatedAt: new Date(record.updatedAt).toISOString(),
        })),
      };
    }),
    upsert: protectedProcedure.input(cloudAttendanceInput).mutation(async ({ ctx, input }) => {
      await db.upsertCloudAttendance(ctx.user.openId, {
        recordId: input.recordId,
        classNumber: input.classNumber,
        attendanceDate: input.attendanceDate,
        marksJson: JSON.stringify(input.marks),
        proxyAssignmentsJson: JSON.stringify(input.proxyAssignments),
      });
      return { success: true } as const;
    }),
  }),
  schoolSync: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      const record = await db.getSchoolWorkspaceState(access.workspace.id);
      if (!record && access.member.role === "admin") {
        const legacy = await db.getCloudSchoolState(ctx.user.openId);
        if (legacy) {
          return {
            state: schoolState.parse(parseSchoolState(parseJson(legacy.stateJson, {}))),
            stateUpdatedAt: new Date(legacy.stateUpdatedAt).toISOString(),
          };
        }
      }
      if (record) {
        const parsed = parseSchoolState(parseJson(record.stateJson, {}));
        const visibleState = ctx.user.openId === SHARED_GUEST_OPEN_ID || roleForOpenId(ctx.user.openId) === "guardian"
          ? projectSharedGuardianState(parsed)
          : access.member.role === "guardian"
            ? projectGuardianState(parsed, access.member.studentId ?? "")
            : projectWorkspaceStateForMember(parsed, access);
        return { state: schoolState.parse(visibleState), stateUpdatedAt: new Date(record.stateUpdatedAt).toISOString() };
      }
      return { state: null, stateUpdatedAt: null };
    }),
    upsert: protectedProcedure
      .input(z.object({ state: schoolState, stateUpdatedAt: timestampText }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const incomingState = parseSchoolState(input.state);
        let mergedState: ReturnType<typeof parseSchoolState>;

        if (access.member.role === "admin") {
          mergedState = mergeSchoolStates(incomingState, existingState);
        } else if (access.member.role === "accountant") {
          // Accountants may add fee records, but posted payments and adjustments
          // are immutable. The school register and all personal student details
          // remain server-authoritative.
          const validStudentIds = new Set(existingState.students.filter((student) => student.isActive !== false).map((student) => student.id));
          const validFeeHeadIds = new Set((incomingState.feeHeads ?? existingState.feeHeads ?? []).filter((head) => head.isActive).map((head) => head.id));
          for (const structure of incomingState.classFeeStructures ?? []) {
            if (structure.items.some((item) => !validFeeHeadIds.has(item.feeHeadId))) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "A class fee refers to an inactive or unknown fee head." });
            }
          }
          const existingAdjustments = new Map((existingState.studentFeeAdjustments ?? []).map((item) => [item.id, item]));
          const newAdjustments = (incomingState.studentFeeAdjustments ?? []).filter((item) => !existingAdjustments.has(item.id));
          for (const adjustment of incomingState.studentFeeAdjustments ?? []) {
            const existing = existingAdjustments.get(adjustment.id);
            if (existing && (existing.studentId !== adjustment.studentId || existing.feeHeadId !== adjustment.feeHeadId || existing.academicYear !== adjustment.academicYear || existing.kind !== adjustment.kind || existing.amount !== adjustment.amount || existing.reason !== adjustment.reason || existing.approvedBy !== adjustment.approvedBy || existing.createdAt !== adjustment.createdAt || existing.updatedAt !== adjustment.updatedAt)) {
              throw new TRPCError({ code: "FORBIDDEN", message: "Posted student discounts and additional charges cannot be edited. Create a correcting adjustment instead." });
            }
          }
          for (const adjustment of newAdjustments) {
            if (!validStudentIds.has(adjustment.studentId) || !validFeeHeadIds.has(adjustment.feeHeadId)) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active student and a valid fee head for the adjustment." });
            }
            adjustment.approvedBy = access.member.email;
          }
          const existingPayments = new Map((existingState.feePayments ?? []).map((item) => [item.id, item]));
          const newPayments = (incomingState.feePayments ?? []).filter((item) => !existingPayments.has(item.id));
          for (const payment of incomingState.feePayments ?? []) {
            const existing = existingPayments.get(payment.id);
            if (existing && (existing.receiptNumber !== payment.receiptNumber || existing.studentId !== payment.studentId || existing.academicYear !== payment.academicYear || existing.paidAt !== payment.paidAt || existing.method !== payment.method || existing.amount !== payment.amount || JSON.stringify(existing.coveredMonths ?? []) !== JSON.stringify(payment.coveredMonths ?? []) || existing.receivedBy !== payment.receivedBy || (existing.note ?? "") !== (payment.note ?? "") || (existing.reversedAt ?? "") !== (payment.reversedAt ?? "") || (existing.reversedBy ?? "") !== (payment.reversedBy ?? "") || (existing.reversalReason ?? "") !== (payment.reversalReason ?? "") || existing.updatedAt !== payment.updatedAt)) {
              throw new TRPCError({ code: "FORBIDDEN", message: "A posted receipt cannot be edited or deleted. Contact the administrator for a correction." });
            }
          }
          const paymentsBeingAdded = [...(existingState.feePayments ?? [])];
          for (const payment of newPayments.sort((left, right) => left.paidAt.localeCompare(right.paidAt))) {
            if (!validStudentIds.has(payment.studentId)) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active student before recording a payment." });
            }
            const student = existingState.students.find((item) => item.id === payment.studentId);
            const structure = (incomingState.classFeeStructures ?? existingState.classFeeStructures ?? []).find((item) => item.classNumber === student?.classNumber && item.academicYear === payment.academicYear && item.isActive);
            const accountAdjustments = incomingState.studentFeeAdjustments ?? existingState.studentFeeAdjustments ?? [];
            const accountSummary = summarizeFeeAccount(structure?.items ?? [], accountAdjustments, paymentsBeingAdded, payment.studentId, payment.academicYear);
            try { validateFeePayment(payment.amount, accountSummary); }
            catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "The payment exceeds the outstanding balance." }); }
            payment.receivedBy = access.member.email;
            paymentsBeingAdded.push(payment);
          }
          mergedState = {
            ...existingState,
            feeHeads: incomingState.feeHeads ?? existingState.feeHeads ?? [],
            classFeeStructures: incomingState.classFeeStructures ?? existingState.classFeeStructures ?? [],
            studentFeeAdjustments: incomingState.studentFeeAdjustments ?? existingState.studentFeeAdjustments ?? [],
            feePayments: incomingState.feePayments ?? existingState.feePayments ?? [],
          };
        } else {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only administrators may synchronize the full school register. Accountants may synchronize fee records only." });
        }

        const stored = await db.upsertSchoolWorkspaceState(access.workspace.id, {
          stateJson: JSON.stringify(mergedState),
          stateUpdatedAt: new Date(Math.max(Date.now(), Date.parse(input.stateUpdatedAt))),
        });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "sync", "register", "Synchronized school register.");
        const storedState = parseSchoolState(parseJson(stored.stateJson, {}));
        const visibleState = access.member.role === "accountant"
          ? projectWorkspaceStateForMember(storedState, access)
          : storedState;
        return {
          state: schoolState.parse(visibleState),
          stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString(),
        };
      }),
  }),
  schoolBackups: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return db.listSchoolWorkspaceBackups(access.workspace.id, 50);
    }),
    create: protectedProcedure
      .mutation(async ({ ctx }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        const current = await db.getSchoolWorkspaceState(access.workspace.id);
        if (!current) {
          throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The school register has not reached Cloud yet. Sync the school data first, then create a Cloud backup." });
        }
        const state = parseSchoolState(parseJson(current.stateJson, {}));
        const backup = await db.createSchoolWorkspaceBackup({
          workspaceId: access.workspace.id,
          createdByEmail: access.member.email,
          backupType: "manual",
          stateJson: JSON.stringify(state),
          stateUpdatedAt: current.stateUpdatedAt,
        });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "create", "backup", "Created a manual cloud backup.", String(backup.id));
        return { id: backup.id, createdAt: new Date(backup.createdAt).toISOString(), backupType: backup.backupType };
      }),
    restore: protectedProcedure
      .input(z.object({
        backupId: z.number().int().positive().optional(),
        state: schoolState.optional(),
      }).refine((value) => Boolean(value.backupId || value.state), "Choose a cloud backup or provide a validated backup file."))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        const selectedBackup = input.backupId
          ? await db.getSchoolWorkspaceBackup(access.workspace.id, input.backupId)
          : undefined;
        if (input.backupId && !selectedBackup) throw new TRPCError({ code: "NOT_FOUND", message: "The selected cloud backup was not found." });
        const restoredState = parseSchoolState(input.state ?? parseJson(selectedBackup?.stateJson ?? "null", null));
        const current = await db.getSchoolWorkspaceState(access.workspace.id);
        if (current) {
          await db.createSchoolWorkspaceBackup({
            workspaceId: access.workspace.id,
            createdByEmail: access.member.email,
            backupType: "pre-restore",
            stateJson: current.stateJson,
            stateUpdatedAt: current.stateUpdatedAt,
          });
        }
        const stored = await db.replaceSchoolWorkspaceState(access.workspace.id, {
          stateJson: JSON.stringify(restoredState),
          stateUpdatedAt: new Date(),
        });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "restore", "backup", input.backupId ? "Restored a cloud backup." : "Restored a validated local backup file.", String(input.backupId ?? ""));
        return {
          state: schoolState.parse(parseJson(stored.stateJson, {})),
          stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString(),
        };
      }),
  }),
  schoolAudit: router({
    list: protectedProcedure
      .input(z.object({ limit: z.number().int().min(1).max(250).default(100) }).optional())
      .query(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        return db.listSchoolAuditLogs(access.workspace.id, input?.limit ?? 100);
      }),
  }),
  schoolLeave: router({
    listMine: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      if (access.member.role === "admin" || access.member.role === "guardian" || !access.member.teacherId) {
        throw new TRPCError({ code: "FORBIDDEN", message: "A linked teacher account is required to view personal leave requests." });
      }
      return db.listSchoolLeaveRequests(access.workspace.id, access.member.email);
    }),
    listForAdmin: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return db.listSchoolLeaveRequests(access.workspace.id);
    }),
    create: protectedProcedure
      .input(z.object({
        leaveType: z.enum(["casual", "sick", "personal", "other"]),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        reason: z.string().trim().min(3).max(1000),
      }).refine((value) => value.endDate >= value.startDate, {
        message: "The end date must be on or after the start date.",
        path: ["endDate"],
      }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        if (access.member.role === "admin" || access.member.role === "guardian" || !access.member.teacherId ||
            !["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher"].includes(access.member.role)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only linked school staff can request leave." });
        }
        const state = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const teacher = state.teachers.find((item) => item.id === access.member.teacherId);
        if (!teacher) throw new TRPCError({ code: "FORBIDDEN", message: "The linked teacher profile is no longer active in the staff register." });
        const existing = await db.listSchoolLeaveRequests(access.workspace.id, access.member.email);
        const overlaps = existing.some((item) =>
          (item.status === "pending" || item.status === "approved") &&
          input.startDate <= item.endDate && input.endDate >= item.startDate,
        );
        if (overlaps) throw new TRPCError({ code: "CONFLICT", message: "A pending or approved leave request already overlaps these dates." });
        const request = await db.createSchoolLeaveRequest({
          workspaceId: access.workspace.id,
          teacherId: teacher.id,
          teacherName: teacher.fullName,
          teacherEmail: access.member.email,
          leaveType: input.leaveType,
          startDate: input.startDate,
          endDate: input.endDate,
          reason: input.reason,
        });
        await recordSchoolAudit(access, ctx.user.name ?? teacher.fullName, "request", "leave", `Requested leave from ${input.startDate} to ${input.endDate}.`, String(request.id));
        return request;
      }),
    cancel: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        if (!access.member.teacherId || access.member.role === "admin" || access.member.role === "guardian") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only the requesting teacher can withdraw a pending leave request." });
        }
        const cancelled = await db.cancelSchoolLeaveRequest({ workspaceId: access.workspace.id, id: input.id, teacherEmail: access.member.email });
        if (!cancelled) throw new TRPCError({ code: "CONFLICT", message: "Only your pending leave requests can be withdrawn." });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "withdraw", "leave", "Withdrew a pending leave request.", String(input.id));
        return { success: true } as const;
      }),
    review: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), status: z.enum(["approved", "rejected"]), reviewNote: z.string().trim().max(1000).optional() }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        const existing = await db.getSchoolLeaveRequest(access.workspace.id, input.id);
        if (!existing || existing.status !== "pending") {
          throw new TRPCError({ code: "CONFLICT", message: "This leave request is missing or has already been reviewed." });
        }
        const updated = await db.reviewSchoolLeaveRequest({
          workspaceId: access.workspace.id,
          id: input.id,
          status: input.status,
          reviewerEmail: access.member.email,
          reviewNote: input.reviewNote,
        });
        if (!updated) throw new TRPCError({ code: "CONFLICT", message: "This leave request was already reviewed by another administrator." });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, input.status, "leave", `${input.status === "approved" ? "Approved" : "Rejected"} leave request for ${existing.teacherName}.`, String(input.id));
        return updated;
      }),
  }),
  schoolRoutine: router({
    analyzeImage: protectedProcedure
      .input(z.object({
        mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        base64: z.string().min(100).max(4_800_000),
      }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        const state = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const availableTeachers = state.teachers
          .filter((teacher) => teacher.isAvailable !== false)
          .map((teacher) => ({ id: teacher.id, name: teacher.fullName }))
          .filter((teacher) => teacher.name.trim());

        const teacherRoster = availableTeachers.map((teacher) => teacher.name);
        let response;
        try {
          response = await invokeLLM({
            messages: [
              {
                role: "system",
                content: [
                  "You read school timetable photos and convert them into structured timetable rows.",
                  "Read English and Nepali text. The timetable may have classes as rows and weekdays as columns, or separate class-wise grids.",
                  "Create one entry for every visible class + weekday + period cell. Expand multi-day tables into separate entries. Do not invent subjects, teacher names, classes, days, or periods.",
                  "Use numeric classNumber: Nursery=-2, KG=-1, Class 1..10=their number. Use day exactly one of All days, Sunday, Monday, Tuesday, Wednesday, Thursday, Friday.",
                  "Use period as the period number string 1..8. If a cell is unreadable or blank, omit that entry.",
                  "Return teacherNames using the exact spelling from the available teacher roster when the printed name clearly matches. If a printed name cannot be confidently matched, return the printed name unchanged so it can be manually assigned. Never guess a teacher.",
                  "Return JSON only with shape {term:string, entries:[{classNumber:number,day:string,period:string,subject:string,teacherNames:string[]}]}. If the term is not visible, use Term 1.",
                ].join("\n"),
              },
              {
                role: "user",
                content: [
                  { type: "text", text: "Analyze this timetable image. Available teacher names (match only when clear): " + JSON.stringify(teacherRoster) },
                  { type: "image_url", image_url: { url: `data:${input.mimeType};base64,${input.base64}`, detail: "high" } },
                ],
              },
            ],
            responseFormat: { type: "json_object" },
            maxTokens: 7000,
          });
        } catch (error) {
          console.error("[Routine image analysis] LLM request failed", error);
          throw new TRPCError({
            code: "BAD_GATEWAY",
            message: "Routine image पढ्न सकिएन। स्पष्ट JPEG/PNG फोटो प्रयोग गरेर फेरि प्रयास गर्नुहोस्।",
          });
        }

        const content = response.choices?.[0]?.message?.content;
        const rawText = typeof content === "string"
          ? content
          : Array.isArray(content)
            ? content.map((part) => part.type === "text" ? part.text : "").join("\n")
            : "";
        let parsed: { term?: unknown; entries?: unknown };
        try {
          parsed = JSON.parse(rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim());
        } catch {
          throw new TRPCError({ code: "BAD_GATEWAY", message: "AI ले Routine तालिका बुझ्न सकेन। अझ स्पष्ट फोटो पठाउनुहोस्।" });
        }
        if (!Array.isArray(parsed.entries)) {
          throw new TRPCError({ code: "BAD_GATEWAY", message: "फोटोबाट Routine का विवरण भेटिएन।" });
        }

        const validClasses = new Set([-2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        const validDays = new Set(["All days", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
        const normalizeName = (value: string) => value.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
        const teacherLookup = new Map<string, string>();
        for (const teacher of availableTeachers) {
          const key = normalizeName(teacher.name);
          if (key && !teacherLookup.has(key)) teacherLookup.set(key, teacher.id);
          else if (key) teacherLookup.set(key, "");
        }
        const normalizeDay = (value: unknown) => {
          const raw = String(value ?? "").trim().toLowerCase();
          if (raw.includes("sunday") || raw.includes("आइत")) return "Sunday";
          if (raw.includes("monday") || raw.includes("सोम")) return "Monday";
          if (raw.includes("tuesday") || raw.includes("मंगल")) return "Tuesday";
          if (raw.includes("wednesday") || raw.includes("बुध")) return "Wednesday";
          if (raw.includes("thursday") || raw.includes("बिही") || raw.includes("बृह")) return "Thursday";
          if (raw.includes("friday") || raw.includes("शुक्र")) return "Friday";
          if (raw.includes("all") || raw.includes("every") || raw.includes("दैनिक") || raw.includes("सबै")) return "All days";
          return value;
        };
        const normalizePeriod = (value: unknown) => {
          const raw = String(value ?? "").trim().toLowerCase();
          const numeric = raw.match(/[1-8]/)?.[0];
          if (numeric) return numeric;
          const words: Record<string, string> = { first: "1", one: "1", second: "2", two: "2", third: "3", three: "3", fourth: "4", four: "4", fifth: "5", five: "5", sixth: "6", six: "6", seventh: "7", seven: "7", eighth: "8", eight: "8" };
          return words[raw.replace(/[^a-z]/g, "")];
        };

        const entries = parsed.entries.flatMap((unknownEntry) => {
          if (!unknownEntry || typeof unknownEntry !== "object") return [];
          const item = unknownEntry as Record<string, unknown>;
          const classRaw = String(item.classNumber ?? item.class ?? "").trim().toLowerCase();
          const classNumber = classRaw === "nursery" ? -2 : classRaw === "kg" ? -1 : Number(classRaw.match(/\d+/)?.[0] ?? item.classNumber);
          const day = normalizeDay(item.day);
          const period = normalizePeriod(item.period);
          const subject = String(item.subject ?? "").trim();
          if (!validClasses.has(classNumber) || typeof day !== "string" || !validDays.has(day) || !period || !subject) return [];
          const rawNames = Array.isArray(item.teacherNames)
            ? item.teacherNames.filter((name): name is string => typeof name === "string" && name.trim().length > 0).map((name) => name.trim())
            : typeof item.teacherName === "string" && item.teacherName.trim().length > 0 ? [item.teacherName.trim()] : [];
          const teacherIds: string[] = [];
          const unmatchedTeacherNames: string[] = [];
          for (const name of rawNames) {
            const match = teacherLookup.get(normalizeName(name));
            if (match) {
              if (!teacherIds.includes(match)) teacherIds.push(match);
            } else if (!unmatchedTeacherNames.includes(name)) {
              unmatchedTeacherNames.push(name);
            }
          }
          return [{
            classNumber,
            day,
            period,
            subject,
            teacherIds,
            teacherNames: rawNames,
            unmatchedTeacherNames,
          }];
        });
        if (!entries.length) {
          throw new TRPCError({ code: "BAD_GATEWAY", message: "फोटोबाट मिल्ने कक्षा/दिन/Period भेटिएन। फोटो सिधा, उज्यालो र पूरा तालिका देखिने गरी पठाउनुहोस्।" });
        }
        const term = typeof parsed.term === "string" && parsed.term.trim() ? parsed.term.trim().slice(0, 64) : "Term 1";
        return { term, entries, ignoredRows: parsed.entries.length - entries.length };
      }),
  }),
  schoolProxy: router({
    saveBatch: protectedProcedure
      .input(z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        term: z.string().trim().min(1).max(64),
        day: routineDay,
        absentTeacherId: z.string().min(1).max(96),
        assignments: z.array(z.object({
          classNumber: schoolClass,
          period: z.string().regex(/^[1-8]$/),
          coverTeacherId: z.string().min(1).max(96),
          coverTeacherName: z.string().trim().max(255).optional(),
          manualOverride: z.boolean().default(false),
        })).min(1).max(128),
      }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const isAdmin = access.member.role === "admin";
        const canManageProxy = access.member.role === "principal" || (["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher"].includes(access.member.role) && Boolean(access.member.teacherId));
        if (!isAdmin && !canManageProxy) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This account does not have proxy-management permission." });
        }
        const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const absentTeacher = existingState.teachers.find((teacher) => teacher.id === input.absentTeacherId);
        if (!absentTeacher) throw new TRPCError({ code: "NOT_FOUND", message: "The absent teacher was not found." });
        const scheduledLessons = getRoutineForTermDay(existingState.routineEntries, input.term, input.day)
          .filter((entry) => entry.teacherIds.includes(input.absentTeacherId));
        const lessonBySlot = new Map(scheduledLessons.map((entry) => [`${entry.classNumber}:${entry.period}`, entry]));
        const seenSlots = new Set<string>();
        const nextAssignments = [...existingState.proxyAssignments];
        const timestamp = new Date().toISOString();

        for (const item of input.assignments) {
          const slotKey = `${item.classNumber}:${item.period}`;
          if (seenSlots.has(slotKey)) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "The same class period appears more than once in this proxy batch." });
          }
          seenSlots.add(slotKey);
          const lesson = lessonBySlot.get(slotKey);
          if (!lesson) {
            throw new TRPCError({ code: "FORBIDDEN", message: "A proxy can be created only for a period assigned to the selected absent teacher in this routine." });
          }
          if (item.coverTeacherId === input.absentTeacherId) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "The absent teacher cannot cover their own period." });
          }

          const existingSameSlot = existingState.proxyAssignments.find((assignment) =>
            assignment.date === input.date && assignment.classNumber === item.classNumber && assignment.period === item.period,
          );
          if (existingSameSlot && existingSameSlot.absentTeacherId !== input.absentTeacherId) {
            throw new TRPCError({ code: "CONFLICT", message: "This class period already has a proxy assignment for another absent teacher." });
          }

          let coverTeacherName = item.coverTeacherName?.trim() || undefined;
          if (item.coverTeacherId === "manual-cover") {
            if (!item.manualOverride || !coverTeacherName) {
              throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a manual cover-teacher name and enable Manual override." });
            }
          } else {
            const coverTeacher = existingState.teachers.find((teacher) => teacher.id === item.coverTeacherId && teacher.isAvailable !== false);
            if (!coverTeacher) throw new TRPCError({ code: "NOT_FOUND", message: "A selected cover teacher was not found or is unavailable." });
            coverTeacherName = undefined;

            const alreadyOccupied = nextAssignments.some((assignment) =>
              assignment.date === input.date &&
              assignment.period === item.period &&
              assignment.coverTeacherId === item.coverTeacherId &&
              !(assignment.classNumber === item.classNumber && assignment.absentTeacherId === input.absentTeacherId),
            );
            const scheduledBusy = getRoutineForTermDay(existingState.routineEntries, input.term, input.day).some((entry) =>
              entry.period === item.period && entry.teacherIds.includes(item.coverTeacherId),
            );
            if (!item.manualOverride && (alreadyOccupied || scheduledBusy)) {
              throw new TRPCError({ code: "CONFLICT", message: "The selected cover teacher is already occupied in this period. Use Manual override only after checking with that teacher." });
            }
          }

          const existingIndex = nextAssignments.findIndex((assignment) =>
            assignment.date === input.date && assignment.classNumber === item.classNumber && assignment.period === item.period,
          );
          const existing = existingIndex >= 0 ? nextAssignments[existingIndex] : undefined;
          const nextAssignment = {
            id: existing?.id ?? `proxy-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            date: input.date,
            classNumber: item.classNumber as SchoolClass,
            period: item.period,
            absentTeacherId: input.absentTeacherId,
            coverTeacherId: item.coverTeacherId,
            coverTeacherName,
            routineTerm: input.term,
            routineDay: input.day,
            notes: item.manualOverride ? "Manual override approved by proxy editor." : undefined,
            createdAt: existing?.createdAt ?? timestamp,
            updatedAt: timestamp,
          };
          if (existingIndex >= 0) nextAssignments[existingIndex] = nextAssignment;
          else nextAssignments.push(nextAssignment);
        }

        const nextState = {
          ...existingState,
          proxyAssignments: nextAssignments,
          attendanceRecords: existingState.attendanceRecords.map((record) => {
            if (record.date !== input.date) return record;
            const replacedSlots = new Set(input.assignments
              .filter((item) => item.classNumber === record.classNumber)
              .map((item) => item.period));
            if (!replacedSlots.size) return record;
            const classAssignments = nextAssignments.filter((assignment) =>
              assignment.date === record.date && assignment.classNumber === record.classNumber && replacedSlots.has(assignment.period),
            );
            return {
              ...record,
              proxyAssignments: [
                ...(record.proxyAssignments ?? []).filter((assignment) => !replacedSlots.has(assignment.period)),
                ...classAssignments,
              ],
              updatedAt: timestamp,
            };
          }),
          activityEntries: [{
            id: `activity-proxy-${Date.now()}`,
            category: "proxy" as const,
            message: `${input.assignments.length} proxy period(s) saved for ${absentTeacher.fullName} on ${input.date}.`,
            actorEmail: access.member.email,
            createdAt: timestamp,
            updatedAt: timestamp,
          }, ...(existingState.activityEntries ?? [])].slice(0, 500),
        };
        const stored = await db.upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: new Date() });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "save", "proxy", `Saved ${input.assignments.length} proxy period(s) for ${absentTeacher.fullName} on ${input.date}.`);
        const savedState = parseSchoolState(parseJson(stored.stateJson, {}));
        return {
          state: schoolState.parse(projectWorkspaceStateForMember(savedState, access)),
          stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString(),
          savedCount: input.assignments.length,
        };
      }),
    remove: protectedProcedure
      .input(z.object({ assignmentId: z.string().min(1).max(96) }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const assignment = existingState.proxyAssignments.find((item) => item.id === input.assignmentId);
        if (!assignment) throw new TRPCError({ code: "NOT_FOUND", message: "Proxy assignment was not found." });
        if (access.member.role !== "admin" && access.member.role !== "principal" && (!["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher"].includes(access.member.role) || !access.member.teacherId)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only assigned teachers and the administrator can remove proxy assignments." });
        }
        const timestamp = new Date().toISOString();
        const nextState = {
          ...existingState,
          proxyAssignments: existingState.proxyAssignments.filter((item) => item.id !== input.assignmentId),
          attendanceRecords: existingState.attendanceRecords.map((record) => record.date === assignment.date && record.classNumber === assignment.classNumber
            ? { ...record, proxyAssignments: record.proxyAssignments?.filter((item) => item.id !== input.assignmentId), updatedAt: timestamp }
            : record),
          activityEntries: [{
            id: `activity-proxy-remove-${Date.now()}`,
            category: "proxy" as const,
            message: `Proxy assignment removed for ${assignment.classNumber}, Period ${assignment.period} on ${assignment.date}.`,
            actorEmail: access.member.email,
            createdAt: timestamp,
            updatedAt: timestamp,
          }, ...(existingState.activityEntries ?? [])].slice(0, 500),
        };
        const stored = await db.upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: new Date() });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "remove", "proxy", `Removed proxy for ${assignment.classNumber}, Period ${assignment.period} on ${assignment.date}.`, assignment.id);
        const savedState = parseSchoolState(parseJson(stored.stateJson, {}));
        return {
          state: schoolState.parse(projectWorkspaceStateForMember(savedState, access)),
          stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString(),
        };
      }),
  }),
  schoolAttendance: router({
    absentContacts: protectedProcedure
      .input(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
      .query(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        if (access.member.role === "guardian" || ctx.user.openId === SHARED_GUEST_OPEN_ID) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Guardian accounts cannot access guardian phone contacts." });
        }
        const state = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const absentIds = new Set(state.attendanceRecords
          .filter((record) => record.date === input.date)
          .flatMap((record) => Object.entries(record.marks).filter(([, status]) => status === "absent").map(([studentId]) => studentId)));
        return state.students
          .filter((student) => student.isActive !== false && absentIds.has(student.id))
          .map((student) => ({ studentId: student.id, guardianPhone: student.guardianPhone }));
      }),
    save: protectedProcedure.input(schoolAttendanceSave).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
      assertHomeClassAttendanceAccess(access, existingState, input.classNumber);
      if (access.member.role !== "admin") {
        const allowedStudentIds = new Set(existingState.students
          .filter((student) => student.isActive !== false && student.classNumber === input.classNumber)
          .map((student) => student.id));
        if (Object.keys(input.marks).some((studentId) => !allowedStudentIds.has(studentId)) ||
            Object.keys(input.absenceReasons ?? {}).some((studentId) => !allowedStudentIds.has(studentId))) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Attendance can be recorded only for active students in the assigned class." });
        }
      }
      const current = existingState.attendanceRecords.find(
        (record) => record.classNumber === input.classNumber && record.date === input.date,
      );
      const record = {
        id: current?.id ?? `attendance-${input.classNumber}-${input.date}`,
        classNumber: input.classNumber,
        date: input.date,
        marks: input.marks,
        absenceReasons: Object.fromEntries(Object.entries(input.absenceReasons ?? {}).filter(([studentId, reason]) => input.marks[studentId] === "absent" && reason.trim()).map(([studentId, reason]) => [studentId, reason.trim()])),
        proxyAssignments: current?.proxyAssignments,
        updatedByName: ctx.user.name ?? access.member.email,
        updatedByEmail: access.member.email,
        updatedAt: new Date().toISOString(),
      };
      const nextState = {
        ...existingState,
        attendanceRecords: current
          ? existingState.attendanceRecords.map((item) => (item.id === current.id ? record : item))
          : [...existingState.attendanceRecords, record],
      };
      const stored = await db.upsertSchoolWorkspaceState(access.workspace.id, {
        stateJson: JSON.stringify(nextState),
        stateUpdatedAt: new Date(),
      });
      const presentCount = Object.values(input.marks).filter((status) => status === "present").length;
      const absentCount = Object.values(input.marks).filter((status) => status === "absent").length;
      await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "save", "attendance", `Saved attendance for class ${input.classNumber} on ${input.date}: ${presentCount} present, ${absentCount} absent.`);
      if (access.member.role === "attendance_class_teacher" || access.member.role === "class_teacher" || access.member.role === "attendance_teacher") {
        const present = Object.values(input.marks).filter((status) => status === "present").length;
        const absent = Object.values(input.marks).filter((status) => status === "absent").length;
        const teacher = existingState.teachers.find((item) => item.id === access.member.teacherId);
        void deliverAttendanceSavedPush(access.workspace.id, { classNumber: input.classNumber, date: input.date, present, absent }, teacher?.fullName ?? access.member.email, access.member.email);
      }
      return {
        record,
        state: schoolState.parse(projectWorkspaceStateForMember(parseSchoolState(parseJson(stored.stateJson, {})), access)),
        stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString(),
      };
    }),
  }),
  schoolStudents: router({
    create: protectedProcedure
      .input(student.omit({ id: true, createdAt: true, updatedAt: true }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        if (access.member.role !== "admin") {
          const teacher = existingState.teachers.find((item) => item.id === access.member.teacherId);
          if ((access.member.role !== "class_teacher" && access.member.role !== "attendance_class_teacher") || !teacher?.homeClass || teacher.homeClass !== input.classNumber) {
            throw new TRPCError({ code: "FORBIDDEN", message: "You may add students only to your assigned home class." });
          }
        }
        const duplicate = existingState.students.some((item) => item.isActive !== false && item.classNumber === input.classNumber && item.fullName.trim().toLowerCase() === input.fullName.trim().toLowerCase() && (item.dateOfBirth === input.dateOfBirth || (input.guardianPhone && item.guardianPhone === input.guardianPhone)));
        if (duplicate) throw new TRPCError({ code: "CONFLICT", message: "A similar active student already exists in this class. Check the register before adding again." });
        const timestamp = new Date().toISOString();
        const nextStudent = { ...input, id: `student-${crypto.randomUUID()}`, createdAt: timestamp, updatedAt: timestamp, isActive: true };
        const nextState = { ...existingState, students: [...existingState.students, nextStudent] };
        const stored = await db.upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: new Date() });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "create", "student", `Added ${nextStudent.fullName} in Class ${nextStudent.classNumber}.`, nextStudent.id);
        return { student: nextStudent, state: schoolState.parse(projectWorkspaceStateForMember(parseSchoolState(parseJson(stored.stateJson, {})), access)), stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString() };
      }),
    archive: protectedProcedure
      .input(z.object({ studentId: z.string().min(1).max(96) }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const existingStudent = existingState.students.find((item) => item.id === input.studentId);
        if (!existingStudent) throw new TRPCError({ code: "NOT_FOUND", message: "The student was not found in this school." });
        if (access.member.role !== "admin") {
          const teacher = existingState.teachers.find((item) => item.id === access.member.teacherId);
          if ((access.member.role !== "class_teacher" && access.member.role !== "attendance_class_teacher") || !teacher?.homeClass || teacher.homeClass !== existingStudent.classNumber) {
            throw new TRPCError({ code: "FORBIDDEN", message: "You may remove students only from your assigned home class." });
          }
        }
        const timestamp = new Date().toISOString();
        const nextState = { ...existingState, students: existingState.students.map((item) => item.id === input.studentId ? { ...item, isActive: false, updatedAt: timestamp } : item) };
        const stored = await db.upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: new Date() });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "archive", "student", `Archived ${existingStudent.fullName} in Class ${existingStudent.classNumber}.`, existingStudent.id);
        return { state: schoolState.parse(projectWorkspaceStateForMember(parseSchoolState(parseJson(stored.stateJson, {})), access)), stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString() };
      }),
    updateDetails: protectedProcedure
      .input(z.object({ studentId: z.string().min(1).max(96), patch: studentDetailsPatch }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const student = existingState.students.find((item) => item.id === input.studentId);
        if (!student) throw new TRPCError({ code: "NOT_FOUND", message: "The student was not found in this school." });
        if (access.member.role !== "admin") {
          const teacher = existingState.teachers.find((item) => item.id === access.member.teacherId);
          if (access.member.role !== "class_teacher" && access.member.role !== "attendance_class_teacher" || !teacher?.homeClass || teacher.homeClass !== student.classNumber) {
            throw new TRPCError({ code: "FORBIDDEN", message: "You may update student details only for your assigned home class." });
          }
        }
        const nextStudent = { ...student, ...input.patch, updatedAt: new Date().toISOString() };
        const nextState = { ...existingState, students: existingState.students.map((item) => item.id === student.id ? nextStudent : item) };
        const stored = await db.upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: new Date() });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "update", "student", `Updated student details for ${student.fullName}.`, student.id);
        return { state: schoolState.parse(projectWorkspaceStateForMember(parseSchoolState(parseJson(stored.stateJson, {})), access)), stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString() };
      }),
    bulkUpdateDetails: protectedProcedure
      .input(z.object({ studentIds: z.array(z.string().min(1).max(96)).min(1).max(2000), patch: studentDetailsPatch }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const selectedIds = new Set(input.studentIds);
        const selectedStudents = existingState.students.filter((student) => selectedIds.has(student.id));
        if (selectedStudents.length !== selectedIds.size) throw new TRPCError({ code: "NOT_FOUND", message: "One or more selected students were not found in this school." });
        if (access.member.role !== "admin") {
          const teacher = existingState.teachers.find((item) => item.id === access.member.teacherId);
          if (access.member.role !== "class_teacher" && access.member.role !== "attendance_class_teacher" || !teacher?.homeClass || selectedStudents.some((student) => student.classNumber !== teacher.homeClass)) {
            throw new TRPCError({ code: "FORBIDDEN", message: "You may update student details only for your assigned home class." });
          }
        }
        const timestamp = new Date().toISOString();
        const nextState = { ...existingState, students: existingState.students.map((student) => selectedIds.has(student.id) ? { ...student, ...input.patch, updatedAt: timestamp } : student) };
        const stored = await db.upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: new Date() });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "bulk-update", "student", `Bulk updated details for ${selectedStudents.length} students.`);
        return { state: schoolState.parse(projectWorkspaceStateForMember(parseSchoolState(parseJson(stored.stateJson, {})), access)), stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString() };
      }),
  }),
  schoolMarks: router({
    save: protectedProcedure.input(schoolMarksSave).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
      const subject = existingState.examSubjects.find((item) => item.id === input.subjectId && item.classNumber === input.classNumber);
      if (!subject) throw new TRPCError({ code: "NOT_FOUND", message: "The selected class subject was not found." });
      if (access.member.role !== "admin") {
        const teacher = existingState.teachers.find((item) => item.id === access.member.teacherId);
        const explicitlyAssigned = Boolean(teacher && existingState.marksPermissions?.some((permission) => permission.teacherId === teacher.id && permission.classNumber === input.classNumber && permission.subjectId === input.subjectId && permission.term === input.term));
        const teacherSubjects = (teacher?.subject ?? "").split(/[,;/|]+/).map((value) => value.trim().toLocaleLowerCase().replace(/\s+/g, " ")).filter(Boolean);
        const ownHomeClassSubject = Boolean(
          teacher?.homeClass === input.classNumber &&
          teacherSubjects.includes(subject.name.trim().toLocaleLowerCase().replace(/\s+/g, " ")),
        );
        if (!explicitlyAssigned && !ownHomeClassSubject) throw new TRPCError({ code: "FORBIDDEN", message: "You may enter marks only for your own subject in your Home Class or a subject explicitly assigned by the administrator." });
      }
      const componentMax = getExamComponentMax(input.classNumber as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10, input.component, subject.name);
      if (componentMax <= 0) throw new TRPCError({ code: "BAD_REQUEST", message: "This marks component is not available for the selected class." });
      Object.values(input.marksByStudent).forEach((mark) => {
        if (mark !== null && mark > componentMax) throw new TRPCError({ code: "BAD_REQUEST", message: `Marks cannot exceed ${componentMax} for ${input.component}.` });
      });
      const classStudentIds = new Set(existingState.students.filter((student) => student.classNumber === input.classNumber).map((student) => student.id));
      const classNumber = input.classNumber as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
      const nextRecords = existingState.examRecords.map((record) => {
        if (record.classNumber !== input.classNumber || record.term !== input.term || !classStudentIds.has(record.studentId) || !(record.studentId in input.marksByStudent)) return record;
        const mark = input.marksByStudent[record.studentId];
        const field = input.component === "internal" ? "internalMarks" : input.component === "participation" ? "participationMarks" : input.component === "project" ? "projectMarks" : input.component === "practical" ? "practicalMarks" : input.component === "projectPractical" ? "projectPracticalMarks" : input.component === "internalExam" ? "internalExamMarks" : input.component === "final" ? "finalMarks" : "externalMarks";
        const nextComponent = { ...(record[field] ?? {}) };
        if (mark === null) delete nextComponent[input.subjectId]; else nextComponent[input.subjectId] = mark;
        const nextRecord = { ...record, [field]: nextComponent, ...(input.component === "external" ? { marks: { ...record.marks, ...(mark === null ? {} : { [input.subjectId]: mark }) } } : {}), updatedAt: new Date().toISOString() };
        if (["participation", "project", "practical", "projectPractical", "internalExam"].includes(input.component)) {
          const combined = nextRecord.projectPracticalMarks?.[input.subjectId];
          const activityParts = input.classNumber <= 8 && Number.isFinite(combined)
            ? [nextRecord.participationMarks?.[input.subjectId], combined, nextRecord.internalExamMarks?.[input.subjectId]]
            : input.classNumber <= 8
              ? [nextRecord.participationMarks?.[input.subjectId], nextRecord.practicalMarks?.[input.subjectId], nextRecord.projectMarks?.[input.subjectId], nextRecord.internalExamMarks?.[input.subjectId]]
              : [nextRecord.participationMarks?.[input.subjectId], nextRecord.projectMarks?.[input.subjectId], nextRecord.internalExamMarks?.[input.subjectId]];
          const internalMarks = { ...(nextRecord.internalMarks ?? {}) };
          delete internalMarks[input.subjectId];
          if (activityParts.every((value) => Number.isFinite(value))) internalMarks[input.subjectId] = activityParts.reduce<number>((a, b) => a + (b ?? 0), 0);
          nextRecord.internalMarks = internalMarks;
        }
        return nextRecord;
      });
      const existingIds = new Set(nextRecords.filter((record) => record.classNumber === input.classNumber && record.term === input.term).map((record) => record.studentId));
      Object.entries(input.marksByStudent).forEach(([studentId, mark]) => {
        if (!classStudentIds.has(studentId) || existingIds.has(studentId) || mark === null) return;
        const field = input.component === "internal" ? "internalMarks" : input.component === "participation" ? "participationMarks" : input.component === "project" ? "projectMarks" : input.component === "practical" ? "practicalMarks" : input.component === "projectPractical" ? "projectPracticalMarks" : input.component === "internalExam" ? "internalExamMarks" : input.component === "final" ? "finalMarks" : "externalMarks";
        nextRecords.push({ id: `exam-record-${crypto.randomUUID()}`, studentId, classNumber, term: input.term, marks: input.component === "external" ? { [input.subjectId]: mark } : {}, [field]: { [input.subjectId]: mark }, updatedAt: new Date().toISOString() });
      });
      const nextState = { ...existingState, examRecords: nextRecords };
      const stored = await db.upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: new Date() });
      await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "save", "exam-marks", `Saved ${input.component} marks for Class ${input.classNumber}, ${subject.name}, ${input.term}.`);
      return { state: schoolState.parse(projectWorkspaceStateForMember(parseSchoolState(parseJson(stored.stateJson, {})), access)), stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString() };
    }),
  }),
  schoolAssessment: router({
    save: protectedProcedure.input(schoolAssessmentSave).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
      if (access.member.role === "guardian" || ctx.user.openId === SHARED_GUEST_OPEN_ID) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Guardian accounts cannot save continuous assessment." });
      }
      if (access.member.role !== "admin") {
        const allowed = Boolean(access.member.teacherId && existingState.assessmentPermissions?.some((permission) => permission.teacherId === access.member.teacherId && permission.classNumber === input.classNumber && permission.subject === input.area && permission.term === (input.term ?? "Yearly")));
        if (!allowed) throw new TRPCError({ code: "FORBIDDEN", message: "You are not assigned to enter assessment for this class, subject, and examination term." });
      }
      const timestamp = new Date().toISOString();
      const existing = existingState.continuousAssessments?.find((record) => record.studentId === input.studentId && record.classNumber === input.classNumber && record.framework === input.framework && record.area === input.area && (record.lesson ?? "") === (input.lesson ?? "") && record.indicator === input.indicator && record.phase === input.phase && record.assessedDate === input.assessedDate && (record.term ?? "Yearly") === (input.term ?? "Yearly"));
      const record = { ...input, id: existing?.id ?? `assessment-${crypto.randomUUID()}`, createdAt: existing?.createdAt ?? timestamp, updatedAt: timestamp };
      const nextState = { ...existingState, continuousAssessments: existing ? (existingState.continuousAssessments ?? []).map((item) => item.id === existing.id ? record : item) : [...(existingState.continuousAssessments ?? []), record] };
      const stored = await db.upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: new Date() });
      await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "save", "assessment", `Saved assessment for Class ${input.classNumber}, ${input.area}, ${input.term ?? "Yearly"}.`, record.id);
      return { record, state: schoolState.parse(projectWorkspaceStateForMember(parseSchoolState(parseJson(stored.stateJson, {})), access)), stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString() };
    }),
  }),
  schoolNotices: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      return db.listSchoolNotices(access.workspace.id, access.member.role);
    }),
    create: protectedProcedure
      .input(z.object({ title: z.string().trim().min(2).max(180), body: z.string().trim().min(2).max(3000), audience: z.enum(["all", "teachers", "guardians"]).default("all"), attachment: noticeAttachment.optional() }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        if (access.member.role === "guardian") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Guardian accounts can send messages to the administrator but cannot publish school-wide notices." });
        }
        let uploadedAttachment: { key: string; fileName: string; mimeType: string; byteSize: number } | undefined;
        if (input.attachment) {
          const bytes = Buffer.from(input.attachment.base64, "base64");
          if (!bytes.length || bytes.length > 2_500_000 || Math.abs(bytes.length - input.attachment.byteSize) > 2) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "The photo or PDF attachment is invalid or exceeds 2.5 MB." });
          }
          const safeFileName = input.attachment.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
          const stored = await storagePut(
            `school-notices/${access.workspace.id}/${crypto.randomUUID()}-${safeFileName}`,
            bytes,
            input.attachment.mimeType,
          );
          uploadedAttachment = { key: stored.key, fileName: input.attachment.fileName, mimeType: input.attachment.mimeType, byteSize: bytes.length };
        }
        const notice = await db.createSchoolNotice({
          workspaceId: access.workspace.id,
          title: input.title,
          body: input.body,
          authorEmail: access.member.email,
          audience: input.audience,
        });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "publish", "notice", `Published a school notice: ${notice.title}.`, String(notice.id));
        const attachment = uploadedAttachment ? await db.createSchoolNoticeAttachment({
          workspaceId: access.workspace.id,
          noticeId: notice.id,
          storageKey: uploadedAttachment.key,
          fileName: uploadedAttachment.fileName,
          mimeType: uploadedAttachment.mimeType,
          byteSize: uploadedAttachment.byteSize,
        }) : null;
        void deliverSchoolNoticePush(access.workspace.id, notice, input.audience);
        return { ...notice, attachment };
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        await db.deleteSchoolNotice(access.workspace.id, input.id);
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "delete", "notice", "Deleted a school notice.", String(input.id));
        return { success: true } as const;
      }),
    attachmentUrl: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const attachment = await db.getSchoolNoticeAttachment(access.workspace.id, input.id);
        if (!attachment) throw new TRPCError({ code: "NOT_FOUND", message: "Notice attachment was not found." });
        const visibleNotices = await db.listSchoolNotices(access.workspace.id, access.member.role);
        if (!visibleNotices.some((notice) => notice.attachment?.id === attachment.id)) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This notice attachment is not visible to your account." });
        }
        return {
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          byteSize: attachment.byteSize,
          url: await storageGetSignedUrl(attachment.storageKey),
        };
      }),
    registerDevice: protectedProcedure
      .input(z.object({ expoPushToken: z.string().regex(/^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/).max(255), platform: z.enum(["ios", "android"]) }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        return db.upsertSchoolNoticeDevice({
          workspaceId: access.workspace.id,
          email: access.member.email,
          expoPushToken: input.expoPushToken,
          platform: input.platform,
        });
      }),
    testPush: protectedProcedure.mutation(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      const devices = (await db.listSchoolNoticeDevices(access.workspace.id)).filter(
        (device) => device.email.toLowerCase() === access.member.email.toLowerCase(),
      );
      if (!devices.length) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This device is not registered for push notifications. Reopen the installed Android app and allow notifications first." });
      }
      const messages: ExpoPushMessage[] = devices.map((device) => ({
        to: device.expoPushToken,
        title: "School push test",
        body: "Push notifications are working on this Android device.",
        sound: "default",
        priority: "high",
        channelId: "school-alerts",
        data: { screen: "/notifications" },
      }));
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(messages),
      });
      const payload = await response.json().catch(() => null) as { data?: Array<{ status?: string; message?: string }> } | null;
      if (!response.ok) {
        throw new TRPCError({ code: "BAD_GATEWAY", message: `Expo push service rejected the test notification (${response.status}).` });
      }
      const tickets = payload?.data ?? [];
      const errors = tickets.filter((ticket) => ticket.status !== "ok");
      if (errors.length) {
        throw new TRPCError({ code: "BAD_GATEWAY", message: errors[0]?.message ?? "Expo could not deliver the test notification to this device." });
      }
      return { devices: devices.length, tickets: tickets.length } as const;
    }),
  }),
  schoolMessages: router({
    listForAdmin: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return db.listSchoolAdminMessages(access.workspace.id);
    }),
    listForMe: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      if (access.member.role === "admin" || access.member.role === "guardian") return [];
      return db.listSchoolMessagesForTeacher(access.workspace.id, access.member.email);
    }),
    sendToAdmin: protectedProcedure
      .input(z.object({ body: z.string().trim().min(2).max(3000) }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        if (access.member.role !== "guardian" && access.member.role !== "viewer" && access.member.role !== "attendance_teacher" && access.member.role !== "class_teacher" && access.member.role !== "attendance_class_teacher") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only a linked guardian, assigned teacher, or viewer can message the school administrator." });
        }
        let messageBody = input.body;
        if (access.member.role === "guardian") {
          const state = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
          const child = state.students.find((student) => student.id === access.member.studentId);
          if (!child) throw new TRPCError({ code: "FORBIDDEN", message: "This guardian account is not linked to an active student." });
          messageBody = `Guardian message for: ${child.fullName} (Class ${child.classNumber})\n\n${input.body}`;
        }
        const message = await db.createSchoolAdminMessage({ workspaceId: access.workspace.id, senderEmail: access.member.email, body: messageBody });
        void deliverAdminMessagePush(access.workspace.id, message);
        return message;
      }),
    sendToTeacher: protectedProcedure
      .input(z.object({ recipientEmail: z.string().email().max(320), body: z.string().trim().min(2).max(3000) }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        const recipient = await db.getSchoolWorkspaceMember(access.workspace.id, input.recipientEmail);
        if (!recipient || recipient.role === "admin" || recipient.role === "guardian" || !recipient.teacherId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Select an assigned teacher Gmail from Staff Management." });
        }
        const message = await db.createSchoolAdminMessage({ workspaceId: access.workspace.id, senderEmail: access.member.email, recipientEmail: recipient.email, body: input.body });
        void deliverAdminMessagePush(access.workspace.id, message, recipient.email);
        return message;
      }),
    markRead: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        if (access.member.role !== "admin" && access.member.role !== "viewer" && access.member.role !== "attendance_teacher" && access.member.role !== "class_teacher" && access.member.role !== "attendance_class_teacher") {
          throw new TRPCError({ code: "FORBIDDEN", message: "You do not have access to this message." });
        }
        await db.markSchoolAdminMessageRead(access.workspace.id, input.id, access.member.role === "admin" ? undefined : access.member.email);
        return { success: true } as const;
      }),
  }),
  schoolGuardian: router({
    overview: protectedProcedure
      .input(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
      .query(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        if (access.member.role !== "guardian" || !access.member.studentId) {
          throw new TRPCError({ code: "FORBIDDEN", message: "A linked guardian account is required." });
        }
        const state = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        return CLASS_NUMBERS.map((classNumber) => {
          const roster = state.students.filter((item) => item.classNumber === classNumber && item.isActive !== false);
          const record = state.attendanceRecords.find((item) => item.classNumber === classNumber && item.date === input.date);
          const present = roster.filter((item) => record?.marks[item.id] === "present").length;
          const absent = roster.filter((item) => record?.marks[item.id] === "absent").length;
          const late = roster.filter((item) => record?.marks[item.id] === "late").length;
          return { classNumber, total: roster.length, recorded: Boolean(record), present, absent, late };
        });
      }),
  }),
  lms: router({
    courses: router({
      list: protectedProcedure
        .query(async ({ ctx }) => {
          const access = await requireWorkspaceAccess(ctx);
          if (access.member.role === "guardian") {
            if (!access.member.studentId) return [];
            return lmsDb.listCourses({ workspaceId: access.workspace.id, studentId: access.member.studentId, publishedOnly: true });
          }
          if (access.member.role === "admin") return lmsDb.listCourses({ workspaceId: access.workspace.id });
          if (access.member.role === "viewer" || access.member.role === "principal") return lmsDb.listCourses({ workspaceId: access.workspace.id, publishedOnly: true });
          if (access.member.role === "accountant") return [];
          return lmsDb.listCourses({ workspaceId: access.workspace.id, teacherEmail: access.member.email, publishedOnly: true });
        }),
      create: protectedProcedure
        .input(z.object({
          academicYear: z.string().trim().min(1).max(32),
          classLevel: z.string().regex(/^(nursery|kg|[1-9]|10)$/),
          subject: z.string().trim().min(1).max(160),
          title: z.string().trim().min(1).max(200),
          description: z.string().max(5000).optional(),
          teacherEmail: z.string().email().max(320),
        }))
        .mutation(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          if (!canManageLmsContent(access, access.member.email)) {
            throw new TRPCError({ code: "FORBIDDEN", message: "Only an assigned teacher or administrator can create LMS courses." });
          }
          const teacherEmail = access.member.role === "admin" ? input.teacherEmail : access.member.email;
          return lmsDb.createCourse({
            workspaceId: access.workspace.id, ...input, teacherEmail,
            createdByEmail: access.member.email,
          });
        }),
      publish: protectedProcedure
        .input(z.object({ courseId: z.number().int().positive(), status: z.enum(["draft", "published", "archived"]) }))
        .mutation(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          requireAdministrator(access);
          const course = await lmsDb.getCourse(access.workspace.id, input.courseId);
          if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "LMS course not found." });
          return lmsDb.setCourseStatus(access.workspace.id, input.courseId, input.status);
        }),
    }),
    units: router({
      list: protectedProcedure
        .input(z.object({ courseId: z.number().int().positive() }))
        .query(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          const course = await lmsDb.getCourse(access.workspace.id, input.courseId);
          if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "LMS course not found." });
          if (access.member.role === "guardian") {
            const assigned = access.member.studentId
              ? await lmsDb.listCourses({ workspaceId: access.workspace.id, studentId: access.member.studentId, publishedOnly: true })
              : [];
            if (!assigned.some((item) => item.id === course.id)) throw new TRPCError({ code: "FORBIDDEN", message: "This course is not assigned to the linked student." });
          } else if (access.member.role !== "admin" && access.member.role !== "viewer" && access.member.role !== "principal" && course.teacherEmail !== access.member.email) {
            throw new TRPCError({ code: "FORBIDDEN", message: "This course is not assigned to your account." });
          }
          return lmsDb.listUnits(access.workspace.id, input.courseId);
        }),
      create: protectedProcedure
        .input(z.object({ courseId: z.number().int().positive(), title: z.string().trim().min(1).max(200), description: z.string().max(3000).optional(), sortOrder: z.number().int().min(0).max(10000).optional() }))
        .mutation(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          const course = await lmsDb.getCourse(access.workspace.id, input.courseId);
          if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "LMS course not found." });
          if (!canManageLmsContent(access, course.teacherEmail)) throw new TRPCError({ code: "FORBIDDEN", message: "Only the assigned teacher can edit this course." });
          return lmsDb.createUnit({ workspaceId: access.workspace.id, ...input });
        }),
    }),
    lessons: router({
      list: protectedProcedure
        .input(z.object({ courseId: z.number().int().positive(), unitId: z.number().int().positive().optional() }))
        .query(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          const course = await lmsDb.getCourse(access.workspace.id, input.courseId);
          if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "LMS course not found." });
          const isGuardian = access.member.role === "guardian";
          if (isGuardian) {
            const assigned = access.member.studentId
              ? await lmsDb.listCourses({ workspaceId: access.workspace.id, studentId: access.member.studentId, publishedOnly: true })
              : [];
            if (!assigned.some((item) => item.id === course.id)) throw new TRPCError({ code: "FORBIDDEN", message: "This course is not assigned to the linked student." });
          } else if (access.member.role !== "admin" && access.member.role !== "viewer" && access.member.role !== "principal" && course.teacherEmail !== access.member.email) {
            throw new TRPCError({ code: "FORBIDDEN", message: "This course is not assigned to your account." });
          }
          return lmsDb.listLessons(access.workspace.id, input.courseId, input.unitId, isGuardian || access.member.role !== "admin");
        }),
      create: protectedProcedure
        .input(z.object({
          courseId: z.number().int().positive(), unitId: z.number().int().positive(),
          title: z.string().trim().min(1).max(200), lessonType: z.enum(["text", "activity", "video", "link"]),
          body: z.string().max(50000).optional(), sortOrder: z.number().int().min(0).max(10000).optional(),
          estimatedMinutes: z.number().int().min(1).max(600).optional(),
        }))
        .mutation(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          const course = await lmsDb.getCourse(access.workspace.id, input.courseId);
          if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "LMS course not found." });
          if (!canManageLmsContent(access, course.teacherEmail)) {
            throw new TRPCError({ code: "FORBIDDEN", message: "Only the course teacher or administrator can add lessons." });
          }
          const units = await lmsDb.listUnits(access.workspace.id, input.courseId);
          if (!units.some((unit) => unit.id === input.unitId)) throw new TRPCError({ code: "BAD_REQUEST", message: "Select a unit belonging to this course." });
          return lmsDb.createLesson({ workspaceId: access.workspace.id, ...input });
        }),
      publish: protectedProcedure
        .input(z.object({ courseId: z.number().int().positive(), lessonId: z.number().int().positive(), published: z.boolean() }))
        .mutation(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          const course = await lmsDb.getCourse(access.workspace.id, input.courseId);
          if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "LMS course not found." });
          if (!canManageLmsContent(access, course.teacherEmail)) throw new TRPCError({ code: "FORBIDDEN", message: "Only the course teacher or administrator can publish lessons." });
          return lmsDb.setLessonPublished(access.workspace.id, input.courseId, input.lessonId, input.published);
        }),
    }),
    resources: router({
      list: protectedProcedure
        .input(z.object({ courseId: z.number().int().positive(), lessonId: z.number().int().positive() }))
        .query(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          const course = await lmsDb.getCourse(access.workspace.id, input.courseId);
          if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "LMS course not found." });
          const isGuardian = access.member.role === "guardian";
          if (isGuardian) {
            const assigned = access.member.studentId
              ? await lmsDb.listCourses({ workspaceId: access.workspace.id, studentId: access.member.studentId, publishedOnly: true })
              : [];
            if (!assigned.some((item) => item.id === course.id)) throw new TRPCError({ code: "FORBIDDEN", message: "This course is not assigned to the linked student." });
          } else if (access.member.role !== "admin" && access.member.role !== "viewer" && access.member.role !== "principal" && course.teacherEmail !== access.member.email) {
            throw new TRPCError({ code: "FORBIDDEN", message: "This course is not assigned to your account." });
          }
          const lessons = await lmsDb.listLessons(access.workspace.id, input.courseId);
          if (!lessons.some((lesson) => lesson.id === input.lessonId)) throw new TRPCError({ code: "BAD_REQUEST", message: "Select a lesson belonging to this course." });
          return lmsDb.listResources(access.workspace.id, input.lessonId, isGuardian || access.member.role !== "admin");
        }),
      addExternal: protectedProcedure
        .input(z.object({
          courseId: z.number().int().positive(), lessonId: z.number().int().positive(),
          resourceType: z.enum(["link", "video"]), title: z.string().trim().min(1).max(200),
          externalUrl: z.string().url().max(2000), sourceProvider: z.enum(["youtube", "external"]),
          sourcePublisher: z.string().max(200).optional(), language: z.string().max(24).optional(), topic: z.string().max(240).optional(),
        }))
        .mutation(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          const course = await lmsDb.getCourse(access.workspace.id, input.courseId);
          if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "LMS course not found." });
          if (!canManageLmsContent(access, course.teacherEmail)) {
            throw new TRPCError({ code: "FORBIDDEN", message: "Only the course teacher or administrator can add resources." });
          }
          const lessons = await lmsDb.listLessons(access.workspace.id, input.courseId);
          if (!lessons.some((lesson) => lesson.id === input.lessonId)) throw new TRPCError({ code: "BAD_REQUEST", message: "Select a lesson belonging to this course." });
          const parsed = new URL(input.externalUrl);
          if (parsed.protocol !== "https:") throw new TRPCError({ code: "BAD_REQUEST", message: "Only secure HTTPS resource links are allowed." });
          const host = parsed.hostname.toLowerCase();
          const youtubeHost = host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be";
          if (input.resourceType === "video" && input.sourceProvider === "youtube" && !youtubeHost) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "The selected YouTube source must use a YouTube link." });
          }
          return lmsDb.createResource({ workspaceId: access.workspace.id, ...input, createdByEmail: access.member.email });
        }),
      review: protectedProcedure
        .input(z.object({ resourceId: z.number().int().positive(), status: z.enum(["approved", "rejected"]) }))
        .mutation(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          requireAdministrator(access);
          return lmsDb.reviewResource({ workspaceId: access.workspace.id, resourceId: input.resourceId, status: input.status, reviewerEmail: access.member.email });
        }),
    }),
    memberships: router({
      assign: protectedProcedure
        .input(z.object({ courseId: z.number().int().positive(), memberType: z.enum(["student", "teacher"]), memberId: z.string().trim().min(1).max(96), memberEmail: z.string().email().max(320).optional() }))
        .mutation(async ({ ctx, input }) => {
          const access = await requireWorkspaceAccess(ctx);
          requireAdministrator(access);
          const course = await lmsDb.getCourse(access.workspace.id, input.courseId);
          if (!course) throw new TRPCError({ code: "NOT_FOUND", message: "LMS course not found." });
          return lmsDb.assignMember({ workspaceId: access.workspace.id, ...input });
        }),
    }),
    progress: router({
      child: protectedProcedure
        .query(async ({ ctx }) => {
          const access = await requireWorkspaceAccess(ctx);
          if (access.member.role !== "guardian" || !access.member.studentId) {
            throw new TRPCError({ code: "FORBIDDEN", message: "Only a linked guardian can view a child's LMS progress." });
          }
          return lmsDb.listStudentProgress(access.workspace.id, access.member.studentId);
        }),
    }),
  }),
  schoolHomework: router({
    list: protectedProcedure
      .input(z.object({ classNumber: schoolClass.optional() }).optional())
      .query(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const state = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const scopedClasses = homeworkClassScope(access, state);
        const requestedClass = input?.classNumber;
        if (requestedClass !== undefined && scopedClasses && !scopedClasses.has(requestedClass)) return [];
        const homework = await db.listSchoolHomework(access.workspace.id, requestedClass);
        return scopedClasses ? homework.filter((item) => scopedClasses.has(item.classNumber)) : homework;
      }),
    create: protectedProcedure
      .input(schoolHomeworkCreate)
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const existingState = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        if (access.member.role === "guardian") {
          throw new TRPCError({ code: "FORBIDDEN", message: "The shared guardian account has read-only access." });
        }
        let uploadedAttachment: { key: string; fileName: string; mimeType: string; byteSize: number } | undefined;
        if (input.attachment) {
          const bytes = Buffer.from(input.attachment.base64, "base64");
          if (!bytes.length || bytes.length > 2_500_000 || Math.abs(bytes.length - input.attachment.byteSize) > 2) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "The homework photo is invalid or exceeds 2.5 MB." });
          }
          const safeFileName = input.attachment.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
          const stored = await storagePut(`school-homework/${access.workspace.id}/${crypto.randomUUID()}-${safeFileName}`, bytes, input.attachment.mimeType);
          uploadedAttachment = { key: stored.key, fileName: input.attachment.fileName, mimeType: input.attachment.mimeType, byteSize: bytes.length };
        }
        const homework = await db.createSchoolHomework({
          workspaceId: access.workspace.id,
          classNumber: input.classNumber,
          subject: input.subject,
          homeworkDate: input.homeworkDate,
          dueDate: input.dueDate,
          details: input.details,
          authorEmail: ctx.user.email ?? "unknown@school.local",
        });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "publish", "homework", `Published homework for Class ${input.classNumber}, ${input.subject}.`, String(homework.id));
        let attachment = null;
        if (uploadedAttachment) {
          attachment = await db.createSchoolHomeworkAttachment({ workspaceId: access.workspace.id, homeworkId: homework.id, storageKey: uploadedAttachment.key, fileName: uploadedAttachment.fileName, mimeType: uploadedAttachment.mimeType, byteSize: uploadedAttachment.byteSize });
        }
        await deliverHomeworkPush(access.workspace.id, homework, existingState);
        return { ...homework, attachment };
      }),
    attachmentUrl: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        const attachment = await db.getSchoolHomeworkAttachment(access.workspace.id, input.id);
        if (!attachment) throw new TRPCError({ code: "NOT_FOUND", message: "Homework photo was not found." });
        const state = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const scopedClasses = homeworkClassScope(access, state);
        const visibleHomework = await db.listSchoolHomework(access.workspace.id);
        const isVisible = visibleHomework.some((item) =>
          item.attachment?.id === attachment.id &&
          (scopedClasses === undefined || scopedClasses.has(item.classNumber)),
        );
        if (!isVisible) throw new TRPCError({ code: "FORBIDDEN", message: "This homework attachment is not visible to your account." });
        return { fileName: attachment.fileName, mimeType: attachment.mimeType, byteSize: attachment.byteSize, url: await storageGetSignedUrl(attachment.storageKey) };
      }),
  }),
  schoolWorkspaces: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user.email) return [];
      if (ctx.user.openId === SHARED_GUEST_OPEN_ID) return [];
      return db.listSchoolWorkspacesForEmail(ctx.user.email);
    }),
    create: protectedProcedure
      .input(z.object({ workspaceKey: z.string().trim().min(3).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), schoolName: z.string().trim().min(2).max(255), address: z.string().trim().max(1000).optional(), logoUrl: z.string().url().max(2000).optional(), adminEmail: z.string().email().max(320) }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        const workspace = await db.createSchoolWorkspaceWithAdmin(input);
        if (ctx.user.email?.trim().toLowerCase() !== input.adminEmail.trim().toLowerCase()) {
          await db.upsertSchoolWorkspaceMember({ workspaceId: workspace.id, email: ctx.user.email ?? "", role: "admin" });
        }
        return workspace;
      }),
    updateIdentity: protectedProcedure
      .input(z.object({ schoolName: z.string().trim().min(2).max(255), address: z.string().trim().max(1000).optional(), logoUrl: z.string().url().max(2000).optional() }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        return db.updateSchoolWorkspaceIdentity(access.workspace.id, input);
      }),
  }),
  schoolAccess: router({
    me: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      await recordLoginActivity({ workspaceId: access.workspace.id, email: ctx.user.email ?? access.member.email, role: access.member.role, displayName: ctx.user.name ?? "School account", loginMethod: ctx.user.loginMethod ?? "Gmail / OAuth" });
      return {
        workspaceKey: access.workspace.workspaceKey,
        workspaceName: access.workspace.schoolName,
        workspaceAddress: access.workspace.address,
        workspaceLogoUrl: access.workspace.logoUrl,
        role: access.member.role,
        teacherId: access.member.teacherId,
        studentId: access.member.studentId,
        email: access.member.email,
        sharedGuest: ctx.user.openId === SHARED_GUEST_OPEN_ID,
      };
    }),
    members: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return db.listSchoolWorkspaceMembers(access.workspace.id);
    }),
    loginAccounts: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return db.listSchoolLoginAccounts(access.workspace.id);
    }),
    createLoginAccount: protectedProcedure
      .input(z.object({
        username: z.string().trim().min(3).max(40),
        password: z.string().min(8).max(200),
        displayName: z.string().trim().min(2).max(255),
        accountRole: z.enum(["teacher", "guardian"]),
        teacherId: z.string().min(1).max(96).optional(),
        studentId: z.string().min(1).max(96).optional(),
        teacherAccessRole: z.enum(["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher", "principal"]).default("viewer"),
      }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        const state = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        if (input.accountRole === "teacher") {
          if (!input.teacherId || !state.teachers.some((teacher) => teacher.id === input.teacherId)) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an existing teacher profile for this account." });
          }
        } else if (!input.studentId || !state.students.some((student) => student.id === input.studentId && student.isActive !== false)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active student for this guardian account." });
        }
        const account = await db.createSchoolLoginAccount({
          workspaceId: access.workspace.id,
          ...input,
        });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "create", "account", `Created a ${input.accountRole} login for ${input.displayName} with ${input.accountRole === "teacher" ? input.teacherAccessRole : "guardian"} access.`, String(account.id));
        return account;
      }),
    createAllGuardianAccounts: protectedProcedure
      .mutation(async ({ ctx }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        const state = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
        const existingAccounts = await db.listSchoolLoginAccounts(access.workspace.id);
        const linkedStudentIds = new Set(existingAccounts.filter((account) => account.accountRole === "guardian" && account.studentId).map((account) => account.studentId as string));
        const usedUsernames = new Set(existingAccounts.map((account) => account.username.trim().toLocaleLowerCase()));
        let created = 0;
        let alreadyHadAccount = 0;
        const failedNames: string[] = [];
        for (const student of state.students.filter((item) => item.isActive !== false)) {
          if (linkedStudentIds.has(student.id)) { alreadyHadAccount += 1; continue; }
          const baseName = student.fullName.trim().split(/\\s+/).join(" ").slice(0, 40).trim();
          if (baseName.length < 3) { failedNames.push(student.fullName); continue; }
          let suffix = 1;
          let accountCreated = false;
          while (suffix <= 50 && !accountCreated) {
            const tail = suffix === 1 ? "" : ` ${suffix}`;
            const username = `${baseName.slice(0, 40 - tail.length).trimEnd()}${tail}`.toLocaleLowerCase();
            suffix += 1;
            if (usedUsernames.has(username)) continue;
            try {
              await db.createSchoolLoginAccount({
                workspaceId: access.workspace.id,
                username,
                password: "12345678",
                displayName: student.fullName,
                accountRole: "guardian",
                studentId: student.id,
              });
              usedUsernames.add(username);
              linkedStudentIds.add(student.id);
              created += 1;
              accountCreated = true;
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              const duplicate = message.includes("ER_DUP_ENTRY") || message.includes("already in use") || message.includes("Duplicate entry");
              if (!duplicate) {
                console.error("[Guardian accounts] Account creation failed for one student:", message);
                break;
              }
              // Database collation may treat names as equal even when JavaScript does not.
              // Try the next numbered username instead of aborting the whole batch.
            }
          }
          if (!accountCreated) failedNames.push(student.fullName);
        }
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "bulk-create", "guardian-account", `Created ${created} individual guardian login accounts.`);
        return { created, alreadyHadAccount, failedNames };
      }),
    updateLoginAccount: protectedProcedure
      .input(z.object({
        id: z.number().int().positive(),
        username: z.string().trim().min(3).max(40),
        password: z.string().min(8).max(200).optional(),
        teacherAccessRole: z.enum(["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher", "principal"]).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        const updated = await db.updateSchoolLoginAccount({ workspaceId: access.workspace.id, ...input });
        if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Account not found." });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, input.password ? "reset-password" : "update", "account", `Updated the login details for ${updated.displayName}.`, String(updated.id));
        return updated;
      }),
    setLoginAccountActive: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), active: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        const updated = await db.setSchoolLoginAccountActive(access.workspace.id, input.id, input.active);
        if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Account not found." });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, input.active ? "enable" : "disable", "account", `${input.active ? "Enabled" : "Disabled"} login for ${updated.displayName}.`, String(updated.id));
        return updated;
      }),
    loginActivity: protectedProcedure
      .input(z.object({ limit: z.number().int().min(1).max(250).default(100) }).optional())
      .query(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        return db.listSchoolLoginActivities(access.workspace.id, input?.limit ?? 100);
      }),
    assignTeacher: protectedProcedure
      .input(z.object({ email: z.string().email().max(320), role: z.enum(["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher", "principal", "accountant"]), teacherId: z.string().min(1).max(96).optional() }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        if ((input.role === "attendance_teacher" || input.role === "class_teacher" || input.role === "attendance_class_teacher") && !input.teacherId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Choose the linked teacher for this access." });
        }
        if (input.email.trim().toLowerCase() === db.INITIAL_ADMIN_EMAIL) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "The initial administrator role cannot be changed." });
        }
        const member = await db.upsertSchoolWorkspaceMember({
          workspaceId: access.workspace.id,
          email: input.email,
          role: input.role,
          teacherId: input.role === "attendance_teacher" || input.role === "class_teacher" || input.role === "attendance_class_teacher" ? input.teacherId : undefined,
        });
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "assign", "staff-access", `Assigned ${input.role} access to ${member.email}.`, String(member.id));
        return member;
      }),
    removeTeacher: protectedProcedure
      .input(z.object({ email: z.string().email().max(320) }))
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        if (input.email.trim().toLowerCase() === db.INITIAL_ADMIN_EMAIL) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "The initial administrator cannot be removed." });
        }
        await db.removeSchoolWorkspaceMember(access.workspace.id, input.email);
        await recordSchoolAudit(access, ctx.user.name ?? access.member.email, "remove", "staff-access", `Removed school access for ${input.email.trim().toLowerCase()}.`);
        return { success: true } as const;
      }),
    guardianRequests: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return db.listSchoolGuardianRequests(access.workspace.id);
    }),
    requestGuardianAccess: protectedProcedure
      .input(guardianRequestInput)
      .mutation(async ({ ctx, input }) => {
        const normalized = ctx.user.email?.trim().toLowerCase();
        if (!normalized || normalized !== input.email.trim().toLowerCase()) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Use the Gmail account currently signed in on this device." });
        }
        const existingAccess = await db.getOrBootstrapSchoolWorkspaceAccess(normalized);
        if (existingAccess) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "This Gmail already has access to the school workspace." });
        }
        const workspace = await db.getSchoolWorkspaceBySlug();
        if (!workspace) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The school workspace is not ready yet." });
        return db.createSchoolGuardianRequest({ workspaceId: workspace.id, email: normalized, requestedStudentName: input.requestedStudentName, requestedClassNumber: input.requestedClassNumber });
      }),
    reviewGuardianRequest: protectedProcedure
      .input(guardianReviewInput)
      .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceAccess(ctx);
        requireAdministrator(access);
        if (input.status === "approved" && !input.studentId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Select the exact student before approving guardian access." });
        }
        if (input.status === "approved") {
          const state = readableWorkspaceState(await db.getSchoolWorkspaceState(access.workspace.id));
          const studentRecord = state.students.find((student) => student.id === input.studentId);
          if (!studentRecord) throw new TRPCError({ code: "BAD_REQUEST", message: "The selected student was not found in this school register." });
          const requests = await db.listSchoolGuardianRequests(access.workspace.id);
          const request = requests.find((item) => item.id === input.id);
          if (!request) throw new TRPCError({ code: "NOT_FOUND", message: "Guardian request not found." });
          await db.upsertSchoolWorkspaceMember({ workspaceId: access.workspace.id, email: request.email, role: "guardian", studentId: studentRecord.id });
        }
        return db.updateSchoolGuardianRequest({ workspaceId: access.workspace.id, id: input.id, status: input.status, studentId: input.status === "approved" ? input.studentId : undefined });
      }),
  }),
});

export type AppRouter = typeof appRouter;
