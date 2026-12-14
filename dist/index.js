// server/_core/index.ts
import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import path from "path";
import { createExpressMiddleware } from "@trpc/server/adapters/express";

// shared/const.ts
var COOKIE_NAME = "app_session_id";
var ONE_YEAR_MS = 1e3 * 60 * 60 * 24 * 365;
var AXIOS_TIMEOUT_MS = 3e4;
var UNAUTHED_ERR_MSG = "Please login (10001)";
var NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";

// server/db.ts
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";

// drizzle/schema.ts
import { index, int, mediumtext, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
var users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull()
});
var attendanceCloudRecords = mysqlTable(
  "attendance_cloud_records",
  {
    id: int("id").autoincrement().primaryKey(),
    ownerOpenId: varchar("owner_open_id", { length: 64 }).notNull(),
    recordId: varchar("record_id", { length: 96 }).notNull(),
    classNumber: int("class_number").notNull(),
    attendanceDate: varchar("attendance_date", { length: 16 }).notNull(),
    marksJson: text("marks_json").notNull(),
    proxyAssignmentsJson: text("proxy_assignments_json").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [
    uniqueIndex("attendance_cloud_owner_date_class_unique").on(
      table.ownerOpenId,
      table.attendanceDate,
      table.classNumber
    )
  ]
);
var schoolCloudStates = mysqlTable(
  "school_cloud_states",
  {
    id: int("id").autoincrement().primaryKey(),
    ownerOpenId: varchar("owner_open_id", { length: 64 }).notNull(),
    stateJson: mediumtext("state_json").notNull(),
    stateUpdatedAt: timestamp("state_updated_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [uniqueIndex("school_cloud_state_owner_unique").on(table.ownerOpenId)]
);
var schoolWorkspaces = mysqlTable(
  "school_workspaces",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceKey: varchar("workspace_key", { length: 96 }).notNull(),
    schoolName: varchar("school_name", { length: 255 }).notNull(),
    address: varchar("address", { length: 1e3 }),
    logoUrl: varchar("logo_url", { length: 2e3 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [uniqueIndex("school_workspace_slug_unique").on(table.workspaceKey)]
);
var schoolWorkspaceMembers = mysqlTable(
  "school_workspace_members",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    role: mysqlEnum("role", ["admin", "viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher", "guardian"]).notNull(),
    teacherId: varchar("teacher_id", { length: 96 }),
    studentId: varchar("student_id", { length: 96 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [uniqueIndex("school_workspace_member_email_unique").on(table.workspaceId, table.email)]
);
var schoolLoginActivities = mysqlTable(
  "school_login_activities",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    role: mysqlEnum("role", ["admin", "viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher", "guardian"]).notNull(),
    displayName: varchar("display_name", { length: 255 }),
    loginMethod: varchar("login_method", { length: 64 }),
    createdAt: timestamp("created_at").defaultNow().notNull()
  },
  (table) => [index("school_login_activity_workspace_created_index").on(table.workspaceId, table.createdAt)]
);
var schoolWorkspaceStates = mysqlTable(
  "school_workspace_states",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    stateJson: mediumtext("state_json").notNull(),
    stateUpdatedAt: timestamp("state_updated_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [uniqueIndex("school_workspace_state_unique").on(table.workspaceId)]
);
var schoolNotices = mysqlTable(
  "school_notices",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    title: varchar("title", { length: 180 }).notNull(),
    body: text("body").notNull(),
    authorEmail: varchar("author_email", { length: 320 }).notNull(),
    audience: mysqlEnum("audience", ["all", "teachers", "guardians"]).default("all").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [index("school_notice_workspace_created_index").on(table.workspaceId, table.createdAt)]
);
var schoolNoticeAttachments = mysqlTable(
  "school_notice_attachments",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    noticeId: int("notice_id").notNull(),
    storageKey: varchar("storage_key", { length: 512 }).notNull(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 128 }).notNull(),
    byteSize: int("byte_size").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [
    uniqueIndex("school_notice_attachment_notice_unique").on(table.noticeId),
    index("school_notice_attachment_workspace_index").on(table.workspaceId)
  ]
);
var schoolHomework = mysqlTable(
  "school_homework",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    classNumber: int("class_number").notNull(),
    subject: varchar("subject", { length: 160 }).notNull(),
    homeworkDate: varchar("homework_date", { length: 16 }).notNull(),
    dueDate: varchar("due_date", { length: 16 }),
    details: text("details").notNull(),
    authorEmail: varchar("author_email", { length: 320 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [index("school_homework_workspace_date_index").on(table.workspaceId, table.homeworkDate)]
);
var schoolHomeworkAttachments = mysqlTable(
  "school_homework_attachments",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    homeworkId: int("homework_id").notNull(),
    storageKey: varchar("storage_key", { length: 512 }).notNull(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 128 }).notNull(),
    byteSize: int("byte_size").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [
    uniqueIndex("school_homework_attachment_homework_unique").on(table.homeworkId),
    index("school_homework_attachment_workspace_index").on(table.workspaceId)
  ]
);
var schoolNoticeDevices = mysqlTable(
  "school_notice_devices",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    expoPushToken: varchar("expo_push_token", { length: 255 }).notNull(),
    platform: varchar("platform", { length: 16 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [
    uniqueIndex("school_notice_device_token_unique").on(table.workspaceId, table.expoPushToken),
    index("school_notice_device_workspace_index").on(table.workspaceId)
  ]
);
var schoolGuardianRequests = mysqlTable(
  "school_guardian_requests",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    requestedStudentName: varchar("requested_student_name", { length: 255 }).notNull(),
    requestedClassNumber: int("requested_class_number").notNull(),
    studentId: varchar("student_id", { length: 96 }),
    status: mysqlEnum("status", ["pending", "approved", "rejected"]).notNull().default("pending"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [
    index("school_guardian_request_workspace_index").on(table.workspaceId, table.status),
    uniqueIndex("school_guardian_request_email_student_unique").on(table.workspaceId, table.email, table.studentId)
  ]
);
var schoolAdminMessages = mysqlTable(
  "school_admin_messages",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    senderEmail: varchar("sender_email", { length: 320 }).notNull(),
    recipientEmail: varchar("recipient_email", { length: 320 }),
    body: text("body").notNull(),
    status: mysqlEnum("status", ["unread", "read"]).default("unread").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull()
  },
  (table) => [index("school_admin_message_workspace_created_index").on(table.workspaceId, table.createdAt)]
);

// server/_core/env.ts
var ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  sharedGuestUsername: process.env.SHARED_GUARDIAN_USERNAME ?? "",
  sharedGuestPassword: process.env.SHARED_GUARDIAN_PASSWORD ?? "",
  teacherUsername: process.env.SCHOOL_TEACHER_USERNAME ?? "",
  teacherPassword: process.env.SCHOOL_TEACHER_PASSWORD ?? "",
  guardianUsername: process.env.SCHOOL_GUARDIAN_USERNAME ?? "",
  guardianPassword: process.env.SCHOOL_GUARDIAN_PASSWORD ?? "",
  adminUsername: process.env.SCHOOL_ADMIN_USERNAME ?? "",
  adminPassword: process.env.SCHOOL_ADMIN_PASSWORD ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? ""
};

// server/db.ts
var _db = null;
var SCHOOL_WORKSPACE_SLUG = "shree-saraswati-secondary-school";
var SCHOOL_WORKSPACE_NAME = "Shree Saraswati Secondary School";
var INITIAL_ADMIN_EMAIL = "saraswati3910@gmail.com";
var normalizeEmail = (email) => email.trim().toLowerCase();
async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}
async function upsertUser(user) {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }
  try {
    const values = {
      openId: user.openId
    };
    const updateSet = {};
    const textFields = ["name", "email", "loginMethod"];
    const assignNullable = (field) => {
      const value = user[field];
      if (value === void 0) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== void 0) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== void 0) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }
    if (!values.lastSignedIn) {
      values.lastSignedIn = /* @__PURE__ */ new Date();
    }
    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = /* @__PURE__ */ new Date();
    }
    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}
async function getUserByOpenId(openId) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return void 0;
  }
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : void 0;
}
async function listCloudAttendance(ownerOpenId) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(attendanceCloudRecords).where(eq(attendanceCloudRecords.ownerOpenId, ownerOpenId));
}
async function upsertCloudAttendance(ownerOpenId, input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const values = {
    ownerOpenId,
    recordId: input.recordId,
    classNumber: input.classNumber,
    attendanceDate: input.attendanceDate,
    marksJson: input.marksJson,
    proxyAssignmentsJson: input.proxyAssignmentsJson
  };
  await db.insert(attendanceCloudRecords).values(values).onDuplicateKeyUpdate({
    set: {
      recordId: values.recordId,
      marksJson: values.marksJson,
      proxyAssignmentsJson: values.proxyAssignmentsJson,
      updatedAt: /* @__PURE__ */ new Date()
    }
  });
}
async function getCloudSchoolState(ownerOpenId) {
  const db = await getDb();
  if (!db) return void 0;
  const result = await db.select().from(schoolCloudStates).where(eq(schoolCloudStates.ownerOpenId, ownerOpenId)).limit(1);
  return result[0];
}
async function listSchoolWorkspacesForEmail(email) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ workspace: schoolWorkspaces, member: schoolWorkspaceMembers }).from(schoolWorkspaceMembers).innerJoin(schoolWorkspaces, eq(schoolWorkspaceMembers.workspaceId, schoolWorkspaces.id)).where(eq(schoolWorkspaceMembers.email, normalizeEmail(email)));
  return rows;
}
async function getSchoolWorkspaceAccessByKey(email, workspaceKey) {
  if (!email || !workspaceKey) return void 0;
  const workspace = await getSchoolWorkspaceBySlug(workspaceKey);
  if (!workspace) return void 0;
  const member = await getSchoolWorkspaceMember(workspace.id, email);
  return member ? { workspace, member } : void 0;
}
async function createSchoolWorkspaceWithAdmin(input) {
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
async function updateSchoolWorkspaceIdentity(workspaceId, input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.update(schoolWorkspaces).set({ schoolName: input.schoolName.trim(), address: input.address?.trim() || null, logoUrl: input.logoUrl?.trim() || null, updatedAt: /* @__PURE__ */ new Date() }).where(eq(schoolWorkspaces.id, workspaceId));
  const rows = await db.select().from(schoolWorkspaces).where(eq(schoolWorkspaces.id, workspaceId)).limit(1);
  if (!rows[0]) throw new Error("School workspace could not be updated");
  return rows[0];
}
async function getSchoolWorkspaceBySlug(slug = SCHOOL_WORKSPACE_SLUG) {
  const db = await getDb();
  if (!db) return void 0;
  const records = await db.select().from(schoolWorkspaces).where(eq(schoolWorkspaces.workspaceKey, slug)).limit(1);
  return records[0];
}
async function createSchoolWorkspace() {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const existing = await getSchoolWorkspaceBySlug();
  if (existing) return existing;
  await db.insert(schoolWorkspaces).values({ workspaceKey: SCHOOL_WORKSPACE_SLUG, schoolName: SCHOOL_WORKSPACE_NAME });
  const workspace = await getSchoolWorkspaceBySlug();
  if (!workspace) throw new Error("School workspace could not be created");
  return workspace;
}
async function getSchoolWorkspaceMember(workspaceId, email) {
  const db = await getDb();
  if (!db) return void 0;
  const records = await db.select().from(schoolWorkspaceMembers).where(and(eq(schoolWorkspaceMembers.workspaceId, workspaceId), eq(schoolWorkspaceMembers.email, normalizeEmail(email)))).limit(1);
  return records[0];
}
async function getOrBootstrapSchoolWorkspaceAccess(email) {
  if (!email) return void 0;
  const normalizedEmail = normalizeEmail(email);
  let workspace = await getSchoolWorkspaceBySlug();
  if (!workspace && normalizedEmail === INITIAL_ADMIN_EMAIL) workspace = await createSchoolWorkspace();
  if (!workspace) return void 0;
  let member = await getSchoolWorkspaceMember(workspace.id, normalizedEmail);
  if (!member && normalizedEmail === INITIAL_ADMIN_EMAIL) {
    const db = await getDb();
    if (!db) return void 0;
    await db.insert(schoolWorkspaceMembers).values({ workspaceId: workspace.id, email: normalizedEmail, role: "admin" }).onDuplicateKeyUpdate({ set: { role: "admin", updatedAt: /* @__PURE__ */ new Date() } });
    member = await getSchoolWorkspaceMember(workspace.id, normalizedEmail);
  }
  return member ? { workspace, member } : void 0;
}
async function listSchoolWorkspaceMembers(workspaceId) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolWorkspaceMembers).where(eq(schoolWorkspaceMembers.workspaceId, workspaceId));
}
async function recordSchoolLoginActivity(input) {
  const db = await getDb();
  if (!db) return;
  const email = normalizeEmail(input.email);
  const recent = await db.select({ createdAt: schoolLoginActivities.createdAt }).from(schoolLoginActivities).where(and(eq(schoolLoginActivities.workspaceId, input.workspaceId), eq(schoolLoginActivities.email, email))).orderBy(desc(schoolLoginActivities.createdAt)).limit(1);
  if (recent[0] && Date.now() - recent[0].createdAt.getTime() < 2 * 60 * 1e3) return;
  await db.insert(schoolLoginActivities).values({
    workspaceId: input.workspaceId,
    email,
    role: input.role,
    displayName: input.displayName?.trim() || null,
    loginMethod: input.loginMethod?.trim() || null
  });
}
async function listSchoolLoginActivities(workspaceId, limit = 100) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolLoginActivities).where(eq(schoolLoginActivities.workspaceId, workspaceId)).orderBy(desc(schoolLoginActivities.createdAt)).limit(Math.min(Math.max(limit, 1), 250));
}
async function upsertSchoolWorkspaceMember(input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const email = normalizeEmail(input.email);
  await db.insert(schoolWorkspaceMembers).values({ workspaceId: input.workspaceId, email, role: input.role, teacherId: input.teacherId ?? null, studentId: input.studentId ?? null }).onDuplicateKeyUpdate({ set: { role: input.role, teacherId: input.teacherId ?? null, studentId: input.studentId ?? null, updatedAt: /* @__PURE__ */ new Date() } });
  const member = await getSchoolWorkspaceMember(input.workspaceId, email);
  if (!member) throw new Error("School member could not be saved");
  return member;
}
async function removeSchoolWorkspaceMember(workspaceId, email) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.delete(schoolWorkspaceMembers).where(and(eq(schoolWorkspaceMembers.workspaceId, workspaceId), eq(schoolWorkspaceMembers.email, normalizeEmail(email))));
}
async function getSchoolWorkspaceState(workspaceId) {
  const db = await getDb();
  if (!db) return void 0;
  const records = await db.select().from(schoolWorkspaceStates).where(eq(schoolWorkspaceStates.workspaceId, workspaceId)).limit(1);
  return records[0];
}
async function upsertSchoolWorkspaceState(workspaceId, input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const existing = await getSchoolWorkspaceState(workspaceId);
  if (existing) {
    await db.update(schoolWorkspaceStates).set({ stateJson: input.stateJson, stateUpdatedAt: input.stateUpdatedAt, updatedAt: /* @__PURE__ */ new Date() }).where(eq(schoolWorkspaceStates.workspaceId, workspaceId));
  } else {
    await db.insert(schoolWorkspaceStates).values({ workspaceId, stateJson: input.stateJson, stateUpdatedAt: input.stateUpdatedAt });
  }
  const stored = await getSchoolWorkspaceState(workspaceId);
  if (!stored) throw new Error("School workspace state could not be saved");
  return stored;
}
async function listSchoolGuardianRequests(workspaceId) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolGuardianRequests).where(eq(schoolGuardianRequests.workspaceId, workspaceId)).orderBy(desc(schoolGuardianRequests.createdAt)).limit(100);
}
async function createSchoolGuardianRequest(input) {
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
async function updateSchoolGuardianRequest(input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.update(schoolGuardianRequests).set({ status: input.status, studentId: input.studentId ?? null, updatedAt: /* @__PURE__ */ new Date() }).where(and(eq(schoolGuardianRequests.id, input.id), eq(schoolGuardianRequests.workspaceId, input.workspaceId)));
  const rows = await db.select().from(schoolGuardianRequests).where(and(eq(schoolGuardianRequests.id, input.id), eq(schoolGuardianRequests.workspaceId, input.workspaceId))).limit(1);
  if (!rows[0]) throw new Error("Guardian request could not be updated");
  return rows[0];
}
async function listSchoolNotices(workspaceId, recipientRole) {
  const db = await getDb();
  if (!db) return [];
  const audienceFilter = recipientRole === "admin" ? void 0 : recipientRole === "guardian" ? inArray(schoolNotices.audience, ["all", "guardians"]) : inArray(schoolNotices.audience, ["all", "teachers"]);
  const rows = await db.select({ notice: schoolNotices, attachment: schoolNoticeAttachments }).from(schoolNotices).leftJoin(
    schoolNoticeAttachments,
    and(
      eq(schoolNoticeAttachments.noticeId, schoolNotices.id),
      eq(schoolNoticeAttachments.workspaceId, schoolNotices.workspaceId)
    )
  ).where(audienceFilter ? and(eq(schoolNotices.workspaceId, workspaceId), audienceFilter) : eq(schoolNotices.workspaceId, workspaceId)).orderBy(desc(schoolNotices.createdAt)).limit(100);
  return rows.map(({ notice, attachment }) => ({ ...notice, attachment }));
}
async function createSchoolNotice(input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const values = {
    workspaceId: input.workspaceId,
    title: input.title.trim(),
    body: input.body.trim(),
    authorEmail: normalizeEmail(input.authorEmail),
    audience: input.audience
  };
  const result = await db.insert(schoolNotices).values(values);
  const records = await db.select().from(schoolNotices).where(eq(schoolNotices.id, Number(result[0].insertId))).limit(1);
  if (!records[0]) throw new Error("School notice could not be saved");
  return records[0];
}
async function listSchoolHomework(workspaceId, classNumber) {
  const db = await getDb();
  if (!db) return [];
  const filters = classNumber === void 0 ? eq(schoolHomework.workspaceId, workspaceId) : and(eq(schoolHomework.workspaceId, workspaceId), eq(schoolHomework.classNumber, classNumber));
  const rows = await db.select({ homework: schoolHomework, attachment: schoolHomeworkAttachments }).from(schoolHomework).leftJoin(schoolHomeworkAttachments, and(eq(schoolHomeworkAttachments.homeworkId, schoolHomework.id), eq(schoolHomeworkAttachments.workspaceId, schoolHomework.workspaceId))).where(filters).orderBy(desc(schoolHomework.homeworkDate), desc(schoolHomework.createdAt)).limit(200);
  return rows.map(({ homework, attachment }) => ({ ...homework, attachment }));
}
async function createSchoolHomework(input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const values = { ...input, subject: input.subject.trim(), homeworkDate: input.homeworkDate.trim(), dueDate: input.dueDate?.trim() || null, details: input.details.trim(), authorEmail: normalizeEmail(input.authorEmail) };
  const result = await db.insert(schoolHomework).values(values);
  const records = await db.select().from(schoolHomework).where(eq(schoolHomework.id, Number(result[0].insertId))).limit(1);
  if (!records[0]) throw new Error("Homework could not be saved");
  return records[0];
}
async function createSchoolHomeworkAttachment(input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.insert(schoolHomeworkAttachments).values(input);
  const records = await db.select().from(schoolHomeworkAttachments).where(and(eq(schoolHomeworkAttachments.workspaceId, input.workspaceId), eq(schoolHomeworkAttachments.homeworkId, input.homeworkId))).limit(1);
  if (!records[0]) throw new Error("Homework photo could not be saved");
  return records[0];
}
async function getSchoolHomeworkAttachment(workspaceId, attachmentId) {
  const db = await getDb();
  if (!db) return void 0;
  const records = await db.select().from(schoolHomeworkAttachments).where(and(eq(schoolHomeworkAttachments.workspaceId, workspaceId), eq(schoolHomeworkAttachments.id, attachmentId))).limit(1);
  return records[0];
}
async function deleteSchoolNotice(workspaceId, noticeId) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.delete(schoolNotices).where(and(eq(schoolNotices.workspaceId, workspaceId), eq(schoolNotices.id, noticeId)));
}
async function createSchoolNoticeAttachment(input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  await db.insert(schoolNoticeAttachments).values(input);
  const records = await db.select().from(schoolNoticeAttachments).where(and(eq(schoolNoticeAttachments.workspaceId, input.workspaceId), eq(schoolNoticeAttachments.noticeId, input.noticeId))).limit(1);
  if (!records[0]) throw new Error("Notice attachment could not be saved");
  return records[0];
}
async function getSchoolNoticeAttachment(workspaceId, attachmentId) {
  const db = await getDb();
  if (!db) return void 0;
  const records = await db.select().from(schoolNoticeAttachments).where(and(eq(schoolNoticeAttachments.workspaceId, workspaceId), eq(schoolNoticeAttachments.id, attachmentId))).limit(1);
  return records[0];
}
async function upsertSchoolNoticeDevice(input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const values = {
    workspaceId: input.workspaceId,
    email: normalizeEmail(input.email),
    expoPushToken: input.expoPushToken,
    platform: input.platform
  };
  await db.insert(schoolNoticeDevices).values(values).onDuplicateKeyUpdate({
    set: { email: values.email, platform: values.platform, updatedAt: /* @__PURE__ */ new Date() }
  });
  const records = await db.select().from(schoolNoticeDevices).where(and(eq(schoolNoticeDevices.workspaceId, values.workspaceId), eq(schoolNoticeDevices.expoPushToken, values.expoPushToken))).limit(1);
  if (!records[0]) throw new Error("Notice device could not be registered");
  return records[0];
}
async function listSchoolNoticeDevices(workspaceId) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolNoticeDevices).where(eq(schoolNoticeDevices.workspaceId, workspaceId));
}
async function listSchoolNoticeDevicesForAudience(workspaceId, audience) {
  const devices = await listSchoolNoticeDevices(workspaceId);
  if (audience === "all") return devices;
  const members = await listSchoolWorkspaceMembers(workspaceId);
  const memberRoles = new Map(members.map((member) => [normalizeEmail(member.email), member.role]));
  return devices.filter((device) => {
    const role = memberRoles.get(normalizeEmail(device.email));
    if (audience === "guardians") return role === "guardian" || normalizeEmail(device.email) === "guardian@school.local";
    return role === "admin" || role === "viewer" || role === "attendance_teacher" || role === "class_teacher" || role === "attendance_class_teacher";
  });
}
async function createSchoolAdminMessage(input) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const result = await db.insert(schoolAdminMessages).values({ workspaceId: input.workspaceId, senderEmail: normalizeEmail(input.senderEmail), recipientEmail: input.recipientEmail ? normalizeEmail(input.recipientEmail) : null, body: input.body.trim(), status: "unread" });
  const rows = await db.select().from(schoolAdminMessages).where(eq(schoolAdminMessages.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Message could not be saved");
  return rows[0];
}
async function listSchoolAdminMessages(workspaceId) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolAdminMessages).where(and(eq(schoolAdminMessages.workspaceId, workspaceId), isNull(schoolAdminMessages.recipientEmail))).orderBy(desc(schoolAdminMessages.createdAt)).limit(200);
}
async function listSchoolMessagesForTeacher(workspaceId, email) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(schoolAdminMessages).where(and(eq(schoolAdminMessages.workspaceId, workspaceId), eq(schoolAdminMessages.recipientEmail, normalizeEmail(email)))).orderBy(desc(schoolAdminMessages.createdAt)).limit(200);
}
async function markSchoolAdminMessageRead(workspaceId, id, recipientEmail) {
  const db = await getDb();
  if (!db) throw new Error("Cloud database is not available");
  const recipientFilter = recipientEmail ? eq(schoolAdminMessages.recipientEmail, normalizeEmail(recipientEmail)) : isNull(schoolAdminMessages.recipientEmail);
  await db.update(schoolAdminMessages).set({ status: "read", updatedAt: /* @__PURE__ */ new Date() }).where(and(eq(schoolAdminMessages.workspaceId, workspaceId), eq(schoolAdminMessages.id, id), recipientFilter));
}

// server/_core/cookies.ts
var LOCAL_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "::1"]);
function isIpAddress(host) {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  return host.includes(":");
}
function isSecureRequest(req) {
  if (req.protocol === "https") return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (!forwardedProto) return false;
  const protoList = Array.isArray(forwardedProto) ? forwardedProto : forwardedProto.split(",");
  return protoList.some((proto) => proto.trim().toLowerCase() === "https");
}
function getParentDomain(hostname) {
  if (LOCAL_HOSTS.has(hostname) || isIpAddress(hostname)) {
    return void 0;
  }
  const parts = hostname.split(".");
  if (parts.length < 3) {
    return void 0;
  }
  return "." + parts.slice(-2).join(".");
}
function getSessionCookieOptions(req) {
  const hostname = req.hostname;
  const domain = getParentDomain(hostname);
  return {
    domain,
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: isSecureRequest(req)
  };
}

// shared/_core/errors.ts
var HttpError = class extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = "HttpError";
  }
};
var ForbiddenError = (msg) => new HttpError(403, msg);

// server/_core/sdk.ts
import axios from "axios";
import { parse as parseCookieHeader } from "cookie";
import { SignJWT, jwtVerify } from "jose";

// server/_core/shared-guest.ts
import { timingSafeEqual } from "node:crypto";
var SHARED_GUEST_OPEN_ID = "shared-guardian";
var SHARED_GUEST_EMAIL = "guardian@school.local";
var SHARED_GUEST_NAME = "Shared Guardian";
var SHARED_GUEST_SESSION_MS = 1e3 * 60 * 60 * 24 * 30;
function safeSecretEqual(left, right) {
  const leftBytes = Buffer.from(left, "utf8");
  const rightBytes = Buffer.from(right, "utf8");
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}
function sharedGuestCredentialsConfigured() {
  return Boolean(ENV.sharedGuestUsername && ENV.sharedGuestPassword);
}
function isSharedGuestCredential(username, password) {
  return Boolean(
    sharedGuestCredentialsConfigured() && safeSecretEqual(username.trim(), ENV.sharedGuestUsername) && safeSecretEqual(password, ENV.sharedGuestPassword)
  );
}

// server/_core/role-auth.ts
import { timingSafeEqual as timingSafeEqual2 } from "node:crypto";
var ROLE_SESSION_MS = 1e3 * 60 * 60 * 24 * 30;
var ROLE_IDENTITIES = {
  teacher: { openId: "school-role-teacher", email: "teacher@school.local", name: "Teacher", loginMethod: "school-teacher" },
  guardian: { openId: "school-role-guardian", email: "guardian@school.local", name: "Shared Guardian", loginMethod: "school-guardian" },
  admin: { openId: "school-role-admin", email: "admin@school.local", name: "School Administrator", loginMethod: "school-admin" }
};
function teacherOpenIdForEmail(email) {
  return `school-role-teacher:${email.trim().toLowerCase()}`;
}
function adminOpenIdForEmail(email) {
  return `school-role-admin:${email.trim().toLowerCase()}`;
}
function roleEmailForOpenId(openId, role) {
  const prefix = role === "admin" ? "school-role-admin:" : role === "teacher" ? "school-role-teacher:" : "";
  return prefix && openId.startsWith(prefix) ? openId.slice(prefix.length) : ROLE_IDENTITIES[role].email;
}
function safeSecretEqual2(left, right) {
  const leftBytes = Buffer.from(left, "utf8");
  const rightBytes = Buffer.from(right, "utf8");
  return leftBytes.length === rightBytes.length && timingSafeEqual2(leftBytes, rightBytes);
}
var credentials = {
  teacher: { username: ENV.teacherUsername, password: ENV.teacherPassword },
  guardian: { username: ENV.guardianUsername, password: ENV.guardianPassword },
  admin: { username: ENV.adminUsername, password: ENV.adminPassword }
};
function roleCredentialConfigured(role) {
  return Boolean(credentials[role].username && credentials[role].password);
}
function authenticateSchoolRole(username, password) {
  const trimmedUsername = username.trim();
  for (const role of ["teacher", "guardian", "admin"]) {
    const expected = credentials[role];
    if (roleCredentialConfigured(role) && safeSecretEqual2(trimmedUsername, expected.username) && safeSecretEqual2(password, expected.password)) return role;
  }
  return void 0;
}
function roleForOpenId(openId) {
  if (openId.startsWith("school-role-admin:")) return "admin";
  if (openId.startsWith("school-role-teacher:")) return "teacher";
  return Object.keys(ROLE_IDENTITIES).find((role) => ROLE_IDENTITIES[role].openId === openId);
}

// server/_core/sdk.ts
var isNonEmptyString = (value) => typeof value === "string" && value.length > 0;
var EXCHANGE_TOKEN_PATH = `/webdev.v1.WebDevAuthPublicService/ExchangeToken`;
var GET_USER_INFO_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfo`;
var GET_USER_INFO_WITH_JWT_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`;
var OAuthService = class {
  constructor(client) {
    this.client = client;
    console.log("[OAuth] Initialized with baseURL:", ENV.oAuthServerUrl);
    if (!ENV.oAuthServerUrl) {
      console.error(
        "[OAuth] ERROR: OAUTH_SERVER_URL is not configured! Set OAUTH_SERVER_URL environment variable."
      );
    }
  }
  decodeState(state) {
    const redirectUri = atob(state);
    return redirectUri;
  }
  async getTokenByCode(code, state) {
    const payload = {
      clientId: ENV.appId,
      grantType: "authorization_code",
      code,
      redirectUri: this.decodeState(state)
    };
    const { data } = await this.client.post(EXCHANGE_TOKEN_PATH, payload);
    return data;
  }
  async getUserInfoByToken(token) {
    const { data } = await this.client.post(GET_USER_INFO_PATH, {
      accessToken: token.accessToken
    });
    return data;
  }
};
var createOAuthHttpClient = () => axios.create({
  baseURL: ENV.oAuthServerUrl,
  timeout: AXIOS_TIMEOUT_MS
});
var SDKServer = class {
  client;
  oauthService;
  constructor(client = createOAuthHttpClient()) {
    this.client = client;
    this.oauthService = new OAuthService(this.client);
  }
  deriveLoginMethod(platforms, fallback) {
    if (fallback && fallback.length > 0) return fallback;
    if (!Array.isArray(platforms) || platforms.length === 0) return null;
    const set = new Set(platforms.filter((p) => typeof p === "string"));
    if (set.has("REGISTERED_PLATFORM_EMAIL")) return "email";
    if (set.has("REGISTERED_PLATFORM_GOOGLE")) return "google";
    if (set.has("REGISTERED_PLATFORM_APPLE")) return "apple";
    if (set.has("REGISTERED_PLATFORM_MICROSOFT") || set.has("REGISTERED_PLATFORM_AZURE"))
      return "microsoft";
    if (set.has("REGISTERED_PLATFORM_GITHUB")) return "github";
    const first = Array.from(set)[0];
    return first ? first.toLowerCase() : null;
  }
  /**
   * Exchange OAuth authorization code for access token
   * @example
   * const tokenResponse = await sdk.exchangeCodeForToken(code, state);
   */
  async exchangeCodeForToken(code, state) {
    return this.oauthService.getTokenByCode(code, state);
  }
  /**
   * Get user information using access token
   * @example
   * const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
   */
  async getUserInfo(accessToken) {
    const data = await this.oauthService.getUserInfoByToken({
      accessToken
    });
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  parseCookies(cookieHeader) {
    if (!cookieHeader) {
      return /* @__PURE__ */ new Map();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }
  getSessionSecret() {
    const secret = ENV.cookieSecret;
    return new TextEncoder().encode(secret);
  }
  /**
   * Create a session token for a Manus user openId
   * @example
   * const sessionToken = await sdk.createSessionToken(userInfo.openId);
   */
  async createSessionToken(openId, options = {}) {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || ""
      },
      options
    );
  }
  async signSession(payload, options = {}) {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1e3);
    const secretKey = this.getSessionSecret();
    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name
    }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setExpirationTime(expirationSeconds).sign(secretKey);
  }
  async verifySession(cookieValue) {
    if (!cookieValue) {
      console.warn("[Auth] Missing session cookie");
      return null;
    }
    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"]
      });
      const { openId, appId, name } = payload;
      if (!isNonEmptyString(openId) || !isNonEmptyString(appId) || !isNonEmptyString(name)) {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }
      return {
        openId,
        appId,
        name
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }
  async getUserInfoWithJwt(jwtToken) {
    const payload = {
      jwtToken,
      projectId: ENV.appId
    };
    const { data } = await this.client.post(
      GET_USER_INFO_WITH_JWT_PATH,
      payload
    );
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  async authenticateRequest(req) {
    const authHeader = req.headers.authorization || req.headers.Authorization;
    let token;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice("Bearer ".length).trim();
    }
    const cookies = this.parseCookies(req.headers.cookie);
    const sessionCookie = token || cookies.get(COOKIE_NAME);
    const session = await this.verifySession(sessionCookie);
    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }
    if (session.openId.startsWith(CRON_OPEN_ID_PREFIX)) {
      const userInfo = await this.getUserInfoWithJwt(sessionCookie ?? "");
      const taskUid = userInfo.taskUid ?? null;
      if (!taskUid) {
        throw ForbiddenError("Cron session missing task_uid");
      }
      return buildCronUser(userInfo);
    }
    if (session.openId === SHARED_GUEST_OPEN_ID || roleForOpenId(session.openId)) {
      if (roleForOpenId(session.openId)) return buildSchoolRoleUser(roleForOpenId(session.openId), session.openId);
      return buildSharedGuestUser();
    }
    const sessionUserId = session.openId;
    const signedInAt = /* @__PURE__ */ new Date();
    let user = await getUserByOpenId(sessionUserId);
    if (!user) {
      try {
        const userInfo = await this.getUserInfoWithJwt(sessionCookie ?? "");
        await upsertUser({
          openId: userInfo.openId,
          name: userInfo.name || null,
          email: userInfo.email ?? null,
          loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
          lastSignedIn: signedInAt
        });
        user = await getUserByOpenId(userInfo.openId);
      } catch (error) {
        console.error("[Auth] Failed to sync user from OAuth:", error);
        throw ForbiddenError("Failed to sync user info");
      }
    }
    if (!user) {
      throw ForbiddenError("User not found");
    }
    await upsertUser({
      openId: user.openId,
      lastSignedIn: signedInAt
    });
    return user;
  }
};
var CRON_OPEN_ID_PREFIX = "cron_";
function buildCronUser(userInfo) {
  const now = /* @__PURE__ */ new Date();
  return {
    id: -1,
    openId: userInfo.openId,
    name: userInfo.name || "Manus Scheduled Task",
    email: null,
    loginMethod: null,
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
    taskUid: userInfo.taskUid ?? void 0,
    isCron: true
  };
}
function buildSharedGuestUser() {
  const now = /* @__PURE__ */ new Date();
  return {
    id: -2,
    openId: SHARED_GUEST_OPEN_ID,
    name: SHARED_GUEST_NAME,
    email: SHARED_GUEST_EMAIL,
    loginMethod: "shared-guardian",
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now
  };
}
function buildSchoolRoleUser(role, openId = ROLE_IDENTITIES[role].openId) {
  const identity = ROLE_IDENTITIES[role];
  const now = /* @__PURE__ */ new Date();
  return {
    id: role === "admin" ? -5 : role === "teacher" ? -4 : -3,
    openId,
    name: identity.name,
    email: roleEmailForOpenId(openId, role),
    loginMethod: identity.loginMethod,
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now
  };
}
var sdk = new SDKServer();

// server/_core/oauth.ts
function getQueryParam(req, key) {
  const value = req.query[key];
  return typeof value === "string" ? value : void 0;
}
async function syncUser(userInfo) {
  if (!userInfo.openId) {
    throw new Error("openId missing from user info");
  }
  const lastSignedIn = /* @__PURE__ */ new Date();
  await upsertUser({
    openId: userInfo.openId,
    name: userInfo.name || null,
    email: userInfo.email ?? null,
    loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
    lastSignedIn
  });
  const saved = await getUserByOpenId(userInfo.openId);
  return saved ?? {
    openId: userInfo.openId,
    name: userInfo.name,
    email: userInfo.email,
    loginMethod: userInfo.loginMethod ?? null,
    lastSignedIn
  };
}
function buildUserResponse(user) {
  return {
    id: user?.id ?? null,
    openId: user?.openId ?? null,
    name: user?.name ?? null,
    email: user?.email ?? null,
    loginMethod: user?.loginMethod ?? null,
    lastSignedIn: (user?.lastSignedIn ?? /* @__PURE__ */ new Date()).toISOString()
  };
}
function registerOAuthRoutes(app) {
  app.get("/api/oauth/callback", async (req, res) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      await syncUser(userInfo);
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS
      });
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      const frontendUrl = process.env.EXPO_WEB_PREVIEW_URL || process.env.EXPO_PACKAGER_PROXY_URL || "http://localhost:8081";
      res.redirect(302, frontendUrl);
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
  app.get("/api/oauth/mobile", async (req, res) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      const user = await syncUser(userInfo);
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS
      });
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      res.json({
        app_session_id: sessionToken,
        user: buildUserResponse(user)
      });
    } catch (error) {
      console.error("[OAuth] Mobile exchange failed", error);
      res.status(500).json({ error: "OAuth mobile exchange failed" });
    }
  });
  app.post("/api/auth/logout", (req, res) => {
    const cookieOptions = getSessionCookieOptions(req);
    res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    res.json({ success: true });
  });
  app.get("/api/auth/me", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      res.json({ user: buildUserResponse(user) });
    } catch (error) {
      console.error("[Auth] /api/auth/me failed:", error);
      res.status(401).json({ error: "Not authenticated", user: null });
    }
  });
  app.post("/api/auth/session", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      const authHeader = req.headers.authorization || req.headers.Authorization;
      if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
        res.status(400).json({ error: "Bearer token required" });
        return;
      }
      const token = authHeader.slice("Bearer ".length).trim();
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      res.json({ success: true, user: buildUserResponse(user) });
    } catch (error) {
      console.error("[Auth] /api/auth/session failed:", error);
      res.status(401).json({ error: "Invalid token" });
    }
  });
}

// server/_core/storageProxy.ts
function registerStorageProxy(app) {
  app.get("/manus-storage/*", async (req, res) => {
    const key = req.params[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }
    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
      res.status(500).send("Storage proxy not configured");
      return;
    }
    try {
      const forgeUrl = new URL(
        "v1/storage/presign/get",
        ENV.forgeApiUrl.replace(/\/+$/, "") + "/"
      );
      forgeUrl.searchParams.set("path", key);
      const forgeResp = await fetch(forgeUrl, {
        headers: { Authorization: `Bearer ${ENV.forgeApiKey}` }
      });
      if (!forgeResp.ok) {
        const body = await forgeResp.text().catch(() => "");
        console.error(`[StorageProxy] forge error: ${forgeResp.status} ${body}`);
        res.status(502).send("Storage backend error");
        return;
      }
      const { url } = await forgeResp.json();
      if (!url) {
        res.status(502).send("Empty signed URL from backend");
        return;
      }
      res.set("Cache-Control", "no-store");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}

// server/routers.ts
import { TRPCError as TRPCError3 } from "@trpc/server";
import { z as z2 } from "zod";

// lib/bs-date.ts
import NepaliDate from "nepali-date-converter";

// constants/school.ts
var SCHOOL = {
  name: "Shree Saraswati Secondary School",
  address: "Kanakai-2, Jamunabari, Jhapa"
};

// lib/school-data.ts
var DEFAULT_SCHOOL_IDENTITY = {
  name: SCHOOL.name,
  address: SCHOOL.address
};
var EMPTY_SCHOOL_STATE = {
  students: [],
  teachers: [],
  attendanceRecords: [],
  proxyAssignments: [],
  routineEntries: [],
  examSubjects: [],
  examRecords: [],
  continuousAssessments: [],
  assessmentPermissions: []
};
var LEGACY_ROUTINE_TEACHER_TIMESTAMP = "2083-05-11T00:00:00.000+05:45";
var NORMALIZED_ROUTINE_TEACHER_TIMESTAMP = "2026-08-27T00:00:00.000Z";
var normalizeTeacherTimestamp = (value) => value === LEGACY_ROUTINE_TEACHER_TIMESTAMP ? NORMALIZED_ROUTINE_TEACHER_TIMESTAMP : typeof value === "string" ? value : (/* @__PURE__ */ new Date(0)).toISOString();
function parseSchoolState(value) {
  if (!value || typeof value !== "object") return EMPTY_SCHOOL_STATE;
  const candidate = value;
  const proxyAssignments = Array.isArray(candidate.proxyAssignments) ? candidate.proxyAssignments.map((assignment) => {
    const fallbackTimestamp = typeof assignment.createdAt === "string" ? assignment.createdAt : (/* @__PURE__ */ new Date(0)).toISOString();
    return {
      ...assignment,
      updatedAt: typeof assignment.updatedAt === "string" ? assignment.updatedAt : fallbackTimestamp
    };
  }) : [];
  const identity = candidate.schoolIdentity && typeof candidate.schoolIdentity === "object" ? {
    name: typeof candidate.schoolIdentity.name === "string" && candidate.schoolIdentity.name.trim() ? candidate.schoolIdentity.name : DEFAULT_SCHOOL_IDENTITY.name,
    address: typeof candidate.schoolIdentity.address === "string" ? candidate.schoolIdentity.address : DEFAULT_SCHOOL_IDENTITY.address,
    logoUrl: typeof candidate.schoolIdentity.logoUrl === "string" && candidate.schoolIdentity.logoUrl.trim() ? candidate.schoolIdentity.logoUrl : void 0,
    academicYear: typeof candidate.schoolIdentity.academicYear === "string" ? candidate.schoolIdentity.academicYear : void 0,
    examinationDate: typeof candidate.schoolIdentity.examinationDate === "string" ? candidate.schoolIdentity.examinationDate : void 0,
    principalName: typeof candidate.schoolIdentity.principalName === "string" ? candidate.schoolIdentity.principalName : void 0,
    classTeacherName: typeof candidate.schoolIdentity.classTeacherName === "string" ? candidate.schoolIdentity.classTeacherName : void 0,
    principalSignatureUrl: typeof candidate.schoolIdentity.principalSignatureUrl === "string" ? candidate.schoolIdentity.principalSignatureUrl : void 0,
    classTeacherSignatureUrl: typeof candidate.schoolIdentity.classTeacherSignatureUrl === "string" ? candidate.schoolIdentity.classTeacherSignatureUrl : void 0
  } : DEFAULT_SCHOOL_IDENTITY;
  return {
    schoolIdentity: identity,
    marksPermissions: Array.isArray(candidate.marksPermissions) ? candidate.marksPermissions : [],
    assessmentPermissions: Array.isArray(candidate.assessmentPermissions) ? candidate.assessmentPermissions : [],
    students: Array.isArray(candidate.students) ? candidate.students : [],
    teachers: Array.isArray(candidate.teachers) ? candidate.teachers.map((teacher2) => ({
      ...teacher2,
      createdAt: normalizeTeacherTimestamp(teacher2.createdAt),
      updatedAt: normalizeTeacherTimestamp(teacher2.updatedAt)
    })) : [],
    attendanceRecords: Array.isArray(candidate.attendanceRecords) ? candidate.attendanceRecords : [],
    proxyAssignments,
    routineEntries: Array.isArray(candidate.routineEntries) ? candidate.routineEntries : [],
    examSubjects: Array.isArray(candidate.examSubjects) ? candidate.examSubjects : [],
    examRecords: Array.isArray(candidate.examRecords) ? candidate.examRecords : [],
    continuousAssessments: Array.isArray(candidate.continuousAssessments) ? candidate.continuousAssessments : [],
    academicYear: typeof candidate.academicYear === "string" ? candidate.academicYear : void 0,
    promotionHistory: Array.isArray(candidate.promotionHistory) ? candidate.promotionHistory : void 0,
    activityEntries: Array.isArray(candidate.activityEntries) ? candidate.activityEntries : void 0,
    studentImportVersion: typeof candidate.studentImportVersion === "string" ? candidate.studentImportVersion : void 0,
    routineImportVersion: typeof candidate.routineImportVersion === "string" ? candidate.routineImportVersion : void 0,
    examSubjectImportVersion: typeof candidate.examSubjectImportVersion === "string" ? candidate.examSubjectImportVersion : void 0,
    syncTombstones: Array.isArray(candidate.syncTombstones) ? candidate.syncTombstones : void 0
  };
}
function revisionTime(record) {
  const parsed = Date.parse(record.updatedAt ?? record.createdAt ?? "");
  return Number.isNaN(parsed) ? 0 : parsed;
}
function mergeLatestRecords(localRecords, cloudRecords, recordKey) {
  const records = /* @__PURE__ */ new Map();
  [...localRecords, ...cloudRecords].forEach((record) => {
    const key = recordKey(record);
    const existing = records.get(key);
    if (!existing || revisionTime(record) >= revisionTime(existing)) records.set(key, record);
  });
  return [...records.values()];
}
function mergeTombstones(local, cloud) {
  const tombstones = /* @__PURE__ */ new Map();
  [...local, ...cloud].forEach((tombstone) => {
    const key = `${tombstone.entityType}:${tombstone.recordId}`;
    const existing = tombstones.get(key);
    if (!existing || Date.parse(tombstone.deletedAt) >= Date.parse(existing.deletedAt)) {
      tombstones.set(key, tombstone);
    }
  });
  return [...tombstones.values()];
}
function removeDeletedRecords(records, entityType, tombstones) {
  const deletions = new Map(
    tombstones.filter((tombstone) => tombstone.entityType === entityType).map((tombstone) => [tombstone.recordId, Date.parse(tombstone.deletedAt)])
  );
  return records.filter((record) => (deletions.get(record.id) ?? -1) < revisionTime(record));
}
function mergeSchoolStates(localState, cloudState) {
  const local = parseSchoolState(localState);
  const cloud = parseSchoolState(cloudState);
  const tombstones = mergeTombstones(local.syncTombstones ?? [], cloud.syncTombstones ?? []);
  const embeddedProxyAssignments = [
    ...local.attendanceRecords.flatMap((record) => record.proxyAssignments ?? []),
    ...cloud.attendanceRecords.flatMap((record) => record.proxyAssignments ?? [])
  ].map((assignment) => ({
    ...assignment,
    updatedAt: assignment.updatedAt ?? assignment.createdAt
  }));
  const students = removeDeletedRecords(
    mergeLatestRecords(local.students, cloud.students, (record) => record.id),
    "student",
    tombstones
  );
  const teachers = removeDeletedRecords(
    mergeLatestRecords(local.teachers, cloud.teachers, (record) => record.id),
    "teacher",
    tombstones
  );
  const routineEntries = removeDeletedRecords(
    mergeLatestRecords(local.routineEntries, cloud.routineEntries, (record) => record.id),
    "routine",
    tombstones
  );
  const examSubjects = removeDeletedRecords(
    mergeLatestRecords(local.examSubjects, cloud.examSubjects, (record) => record.id),
    "exam-subject",
    tombstones
  );
  const examRecords = removeDeletedRecords(
    mergeLatestRecords(local.examRecords, cloud.examRecords, (record) => `${record.studentId}:${record.term}`),
    "exam-record",
    tombstones
  );
  const continuousAssessments = mergeLatestRecords(
    local.continuousAssessments ?? [],
    cloud.continuousAssessments ?? [],
    (record) => `${record.studentId}:${record.area}:${record.indicator}:${record.phase}:${record.assessedDate}:${record.term ?? "Yearly"}`
  );
  const promotionHistory = mergeLatestRecords(
    local.promotionHistory ?? [],
    cloud.promotionHistory ?? [],
    (record) => record.id
  );
  const marksPermissions = mergeLatestRecords(
    local.marksPermissions ?? [],
    cloud.marksPermissions ?? [],
    (record) => `${record.teacherId}:${record.classNumber}:${record.subjectId}:${record.term}`
  );
  const assessmentPermissions = mergeLatestRecords(
    local.assessmentPermissions ?? [],
    cloud.assessmentPermissions ?? [],
    (record) => `${record.teacherId}:${record.classNumber}:${record.subject}:${record.term}`
  );
  const activityEntries = mergeLatestRecords(
    local.activityEntries ?? [],
    cloud.activityEntries ?? [],
    (record) => record.id
  ).sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)).slice(0, 500);
  const proxyAssignments = removeDeletedRecords(
    mergeLatestRecords(
      [...local.proxyAssignments, ...embeddedProxyAssignments],
      cloud.proxyAssignments,
      (record) => record.id
    ),
    "proxy",
    tombstones
  );
  const attendanceRecords = removeDeletedRecords(
    mergeLatestRecords(
      local.attendanceRecords,
      cloud.attendanceRecords,
      (record) => `${record.classNumber}:${record.date}`
    ),
    "attendance",
    tombstones
  ).map((record) => ({
    ...record,
    proxyAssignments: proxyAssignments.filter(
      (assignment) => assignment.classNumber === record.classNumber && assignment.date === record.date
    )
  }));
  return {
    students,
    teachers,
    attendanceRecords,
    proxyAssignments,
    routineEntries,
    examSubjects,
    examRecords,
    continuousAssessments,
    marksPermissions,
    assessmentPermissions,
    schoolIdentity: cloud.schoolIdentity ?? local.schoolIdentity,
    academicYear: cloud.academicYear ?? local.academicYear,
    promotionHistory: promotionHistory.length ? promotionHistory : void 0,
    activityEntries: activityEntries.length ? activityEntries : void 0,
    studentImportVersion: cloud.studentImportVersion ?? local.studentImportVersion,
    routineImportVersion: cloud.routineImportVersion ?? local.routineImportVersion,
    examSubjectImportVersion: cloud.examSubjectImportVersion ?? local.examSubjectImportVersion,
    syncTombstones: tombstones.length ? tombstones : void 0
  };
}

// lib/class-routine.ts
var ROUTINE_SEED_TIMESTAMP = "2026-08-27T00:00:00.000Z";
var ROUTINE_STAFF = [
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
  ["routine-narayan", "Narayan"]
];
var INITIAL_ROUTINE_TEACHERS = ROUTINE_STAFF.map(([id, fullName]) => ({
  id,
  fullName,
  subject: "Routine 2083 staff",
  isAvailable: true,
  createdAt: "2083-05-11T00:00:00.000+05:45",
  updatedAt: "2083-05-11T00:00:00.000+05:45"
}));
var lesson = (classNumber, period, subject, teacherIds) => ({
  id: `routine-term-1-all-${classNumber}-${period}`,
  classNumber,
  term: "Term 1",
  day: "All days",
  period,
  subject,
  teacherIds,
  createdAt: ROUTINE_SEED_TIMESTAMP,
  updatedAt: ROUTINE_SEED_TIMESTAMP
});
var CLASS_ROUTINE = [
  lesson(1, "1", "Nepali", ["routine-chandra"]),
  lesson(1, "2", "Science", ["routine-basanta"]),
  lesson(1, "3", "English", ["routine-sumanta"]),
  lesson(1, "4", "Serophero", ["routine-tiji"]),
  lesson(1, "5", "Optional English", ["routine-chandra"]),
  lesson(1, "6", "Local Studies (Classes 2\u20134) / Serophero (Classes 5\u20136)", ["routine-home", "routine-bhawana"]),
  lesson(1, "7", "Science", ["routine-basanta"]),
  lesson(2, "1", "Mathematics", ["routine-paras"]),
  lesson(2, "2", "Optional English", ["routine-vishnu"]),
  lesson(2, "3", "Local Studies (Classes 2\u20134) / Serophero (Classes 5\u20136)", ["routine-basanta", "routine-suwas"]),
  lesson(2, "4", "Serophero", ["routine-suwas"]),
  lesson(2, "5", "Science", ["routine-home"]),
  lesson(2, "6", "Optional English", ["routine-kanchan"]),
  lesson(2, "7", "Nepali", ["routine-chandra"]),
  lesson(3, "1", "Nepali", ["routine-bhawana"]),
  lesson(3, "2", "Science", ["routine-sumanta"]),
  lesson(3, "3", "English", ["routine-nirmal-nepal"]),
  lesson(3, "4", "Optional English", ["routine-nirmal-khanal"]),
  lesson(3, "5", "Local Studies (Classes 2\u20134) / Serophero (Classes 5\u20136)", ["routine-bhawana", "routine-kanchan"]),
  lesson(3, "6", "Mathematics", ["routine-basanta"]),
  lesson(3, "7", "Serophero", ["routine-kanchan"]),
  lesson(4, "1", "English", ["routine-sumanta"]),
  lesson(4, "2", "Mathematics", ["routine-tiji"]),
  lesson(4, "3", "Computer", ["routine-bhawana"]),
  lesson(4, "4", "Social Studies", ["routine-chandra"]),
  lesson(4, "5", "Health (Classes 2\u20133) / Local Studies (Classes 4\u20136)", ["routine-sumanta", "routine-suwas"]),
  lesson(4, "6", "Nepali", ["routine-chandra"]),
  lesson(4, "7", "Health (Classes 5\u20136) / Optional English (Classes 2\u20134)", ["routine-sumanta", "routine-nirmal-nepal"]),
  lesson(4, "8", "Science", ["routine-basanta"]),
  lesson(5, "1", "Nepali", ["routine-mitra"]),
  lesson(5, "2", "Social Studies", ["routine-suwas"]),
  lesson(5, "3", "Mathematics", ["routine-sandip"]),
  lesson(5, "4", "Computer", ["routine-kanchan"]),
  lesson(5, "5", "Science", ["routine-basanta"]),
  lesson(5, "6", "Health (Classes 5\u20136) / Local Studies (Classes 2\u20134)", ["routine-sumanta", "routine-suwas"]),
  lesson(5, "7", "English", ["routine-vishnu"]),
  lesson(5, "8", "Health (Classes 2\u20133) / Optional English (Classes 4\u20136)", ["routine-sumanta"]),
  lesson(6, "1", "English", ["routine-kanchan"]),
  lesson(6, "2", "Social Studies", ["routine-bhawana"]),
  lesson(6, "3", "Mathematics", ["routine-poojan"]),
  lesson(6, "4", "Nepali", ["routine-bhawana"]),
  lesson(6, "5", "Science", ["routine-poojan"]),
  lesson(6, "6", "Computer", ["routine-nirmal-nepal"]),
  lesson(6, "7", "Health", ["routine-paras"]),
  lesson(6, "8", "Local Studies (Classes 4\u20136) / Mathematics (Classes 2\u20133)", ["routine-suwas", "routine-tiji"]),
  lesson(7, "1", "Science", ["routine-poojan"]),
  lesson(7, "2", "Mathematics", ["routine-home"]),
  lesson(7, "3", "Nepali", ["routine-surya"]),
  lesson(7, "4", "Social Studies", ["routine-paras"]),
  lesson(7, "5", "Computer", ["routine-mitra"]),
  lesson(7, "6", "Local Studies (Classes 2\u20134) / Mathematics (Classes 5\u20136)", ["routine-surya", "routine-home"]),
  lesson(7, "7", "Health", ["routine-poojan"]),
  lesson(7, "8", "English", ["routine-kanchan"]),
  lesson(8, "1", "Mathematics", ["routine-tiji"]),
  lesson(8, "2", "Social Studies", ["routine-surya"]),
  lesson(8, "3", "Nepali", ["routine-mitra"]),
  lesson(8, "4", "Science", ["routine-basanta"]),
  lesson(8, "5", "English", ["routine-vishnu"]),
  lesson(8, "6", "Health", ["routine-paras"]),
  lesson(8, "7", "Computer", ["routine-home"]),
  lesson(8, "8", "Local Studies (Classes 4\u20136) / Mathematics (Classes 2\u20133)", ["routine-paras", "routine-tiji"]),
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
  lesson(10, "8", "Social Studies / Nepali / Education", ["routine-nirmal-nepal", "routine-surya", "routine-mitra"])
];
function getRoutineForTermDay(entries, term, day) {
  const termEntries = entries.filter((entry) => entry.term === term && (day === "All days" ? entry.day === "All days" : entry.day === "All days" || entry.day === day));
  const effectiveEntries = /* @__PURE__ */ new Map();
  termEntries.forEach((entry) => {
    const key = `${entry.classNumber}-${entry.period}`;
    const existing = effectiveEntries.get(key);
    if (!existing || entry.day === day && existing.day === "All days") effectiveEntries.set(key, entry);
  });
  return [...effectiveEntries.values()].sort((left, right) => left.classNumber - right.classNumber || Number(left.period) - Number(right.period));
}
var getRoutineForClass = (entries, classNumber, term, day) => getRoutineForTermDay(entries, term, day).filter((entry) => entry.classNumber === classNumber);
var getRoutineEntry = (entries, classNumber, period, term, day) => getRoutineForClass(entries, classNumber, term, day).find((entry) => entry.period === period);

// server/_core/systemRouter.ts
import { z } from "zod";

// server/_core/notification.ts
import { TRPCError } from "@trpc/server";
var TITLE_MAX_LENGTH = 1200;
var CONTENT_MAX_LENGTH = 2e4;
var trimValue = (value) => value.trim();
var isNonEmptyString2 = (value) => typeof value === "string" && value.trim().length > 0;
var buildEndpointUrl = (baseUrl) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL("webdevtoken.v1.WebDevService/SendNotification", normalizedBase).toString();
};
var validatePayload = (input) => {
  if (!isNonEmptyString2(input.title)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification title is required."
    });
  }
  if (!isNonEmptyString2(input.content)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification content is required."
    });
  }
  const title = trimValue(input.title);
  const content = trimValue(input.content);
  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`
    });
  }
  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`
    });
  }
  return { title, content };
};
async function notifyOwner(payload) {
  const { title, content } = validatePayload(payload);
  if (!ENV.forgeApiUrl) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service URL is not configured."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service API key is not configured."
    });
  }
  const endpoint = buildEndpointUrl(ENV.forgeApiUrl);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${ENV.forgeApiKey}`,
        "content-type": "application/json",
        "connect-protocol-version": "1"
      },
      body: JSON.stringify({ title, content })
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        `[Notification] Failed to notify owner (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`
      );
      return false;
    }
    return true;
  } catch (error) {
    console.warn("[Notification] Error calling notification service:", error);
    return false;
  }
}

// server/_core/trpc.ts
import { initTRPC, TRPCError as TRPCError2 } from "@trpc/server";
import superjson from "superjson";
var t = initTRPC.context().create({
  transformer: superjson
});
var router = t.router;
var publicProcedure = t.procedure;
var requireUser = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  if (!ctx.user) {
    throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user
    }
  });
});
var protectedProcedure = t.procedure.use(requireUser);
var adminProcedure = t.procedure.use(
  t.middleware(async (opts) => {
    const { ctx, next } = opts;
    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError2({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }
    return next({
      ctx: {
        ...ctx,
        user: ctx.user
      }
    });
  })
);

// server/_core/systemRouter.ts
var systemRouter = router({
  health: publicProcedure.input(
    z.object({
      timestamp: z.number().min(0, "timestamp cannot be negative")
    })
  ).query(() => ({
    ok: true
  })),
  notifyOwner: adminProcedure.input(
    z.object({
      title: z.string().min(1, "title is required"),
      content: z.string().min(1, "content is required")
    })
  ).mutation(async ({ input }) => {
    const delivered = await notifyOwner(input);
    return {
      success: delivered
    };
  })
});

// server/storage.ts
function getForgeConfig() {
  const forgeUrl = ENV.forgeApiUrl;
  const forgeKey = ENV.forgeApiKey;
  if (!forgeUrl || !forgeKey) {
    throw new Error(
      "Storage config missing: set BUILT_IN_FORGE_API_URL and BUILT_IN_FORGE_API_KEY"
    );
  }
  return { forgeUrl: forgeUrl.replace(/\/+$/, ""), forgeKey };
}
function normalizeKey(relKey) {
  return relKey.replace(/^\/+/, "");
}
function appendHashSuffix(relKey) {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}
async function storagePut(relKey, data, contentType = "application/octet-stream") {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const key = appendHashSuffix(normalizeKey(relKey));
  const presignUrl = new URL("v1/storage/presign/put", forgeUrl + "/");
  presignUrl.searchParams.set("path", key);
  const presignResp = await fetch(presignUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` }
  });
  if (!presignResp.ok) {
    const msg = await presignResp.text().catch(() => presignResp.statusText);
    throw new Error(`Storage presign failed (${presignResp.status}): ${msg}`);
  }
  const { url: s3Url } = await presignResp.json();
  if (!s3Url) throw new Error("Forge returned empty presign URL");
  const blob = typeof data === "string" ? new Blob([data], { type: contentType }) : new Blob([data], { type: contentType });
  const uploadResp = await fetch(s3Url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob
  });
  if (!uploadResp.ok) {
    throw new Error(`Storage upload to S3 failed (${uploadResp.status})`);
  }
  return { key, url: `/manus-storage/${key}` };
}
async function storageGetSignedUrl(relKey) {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const key = normalizeKey(relKey);
  const getUrl = new URL("v1/storage/presign/get", forgeUrl + "/");
  getUrl.searchParams.set("path", key);
  const resp = await fetch(getUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` }
  });
  if (!resp.ok) {
    const msg = await resp.text().catch(() => resp.statusText);
    throw new Error(`Storage signed URL failed (${resp.status}): ${msg}`);
  }
  const { url } = await resp.json();
  return url;
}

// server/routers.ts
var attendanceStatus = z2.enum(["present", "absent", "late"]);
var proxyAssignment = z2.object({
  id: z2.string().min(1).max(96),
  date: z2.string().min(1).max(16),
  classNumber: z2.number().int().min(-2).max(10),
  period: z2.string().min(1).max(16),
  absentTeacherId: z2.string().min(1).max(96),
  coverTeacherId: z2.string().min(1).max(96),
  coverTeacherName: z2.string().trim().max(255).optional(),
  routineTerm: z2.string().min(1).max(64).optional(),
  routineDay: z2.enum(["All days", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]).optional(),
  notes: z2.string().max(1e3).optional(),
  createdAt: z2.string().min(1).max(64),
  updatedAt: z2.string().min(1).max(64).optional()
});
var cloudAttendanceInput = z2.object({
  recordId: z2.string().min(1).max(96),
  classNumber: z2.number().int().min(-2).max(10),
  attendanceDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  marks: z2.record(z2.string().min(1).max(96), attendanceStatus),
  proxyAssignments: z2.array(proxyAssignment).max(16)
});
var schoolClass = z2.number().int().min(-2).max(10);
var timestampText = z2.string().datetime({ offset: true });
async function recordLoginActivity(input) {
  if (typeof recordSchoolLoginActivity !== "function") return;
  try {
    const result = recordSchoolLoginActivity(input);
    if (result && typeof result.catch === "function") await result.catch((error) => console.warn("[Login activity] Could not record sign-in:", error));
  } catch (error) {
    console.warn("[Login activity] Could not record sign-in:", error);
  }
}
var guardianRequestInput = z2.object({
  email: z2.string().email().max(320),
  requestedStudentName: z2.string().trim().max(255).default(""),
  requestedClassNumber: schoolClass.default(-2)
});
var guardianReviewInput = z2.object({
  id: z2.number().int().positive(),
  status: z2.enum(["approved", "rejected"]),
  studentId: z2.string().min(1).max(96).optional()
});
var routineDay = z2.enum(["All days", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
var noticeAttachment = z2.object({
  fileName: z2.string().trim().min(1).max(255),
  mimeType: z2.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  byteSize: z2.number().int().min(1).max(25e5),
  base64: z2.string().min(4).max(35e5)
});
var homeworkAttachment = z2.object({
  fileName: z2.string().trim().min(1).max(255),
  mimeType: z2.enum(["image/jpeg", "image/png", "image/webp"]),
  byteSize: z2.number().int().min(1).max(25e5),
  base64: z2.string().min(4).max(35e5)
});
var schoolHomeworkCreate = z2.object({
  classNumber: schoolClass,
  subject: z2.string().trim().min(1).max(160),
  homeworkDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  details: z2.string().trim().min(1).max(5e3),
  attachment: homeworkAttachment.optional()
});
var student = z2.object({
  id: z2.string().min(1).max(96),
  fullName: z2.string().min(1).max(255),
  classNumber: schoolClass,
  dateOfBirth: z2.string().max(16),
  parentNames: z2.string().max(500),
  guardianName: z2.string().max(255),
  guardianPhone: z2.string().max(64),
  address: z2.string().max(1e3).optional(),
  notes: z2.string().max(1e3).optional(),
  isActive: z2.boolean().optional(),
  createdAt: timestampText,
  updatedAt: timestampText
});
var teacher = z2.object({
  id: z2.string().min(1).max(96),
  fullName: z2.string().min(1).max(255),
  subject: z2.string().max(255),
  homeClass: schoolClass.optional(),
  loginEmail: z2.string().email().max(320).optional(),
  accessRole: z2.enum(["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher"]).optional(),
  isAvailable: z2.boolean(),
  notes: z2.string().max(1e3).optional(),
  createdAt: timestampText,
  updatedAt: timestampText
});
var routineEntry = z2.object({
  id: z2.string().min(1).max(96),
  classNumber: schoolClass,
  term: z2.string().min(1).max(64),
  day: routineDay,
  period: z2.string().min(1).max(16),
  subject: z2.string().min(1).max(255),
  teacherIds: z2.array(z2.string().min(1).max(96)).max(16),
  createdAt: timestampText,
  updatedAt: timestampText
});
var syncedProxyAssignment = proxyAssignment.extend({ updatedAt: timestampText.optional() });
var attendanceRecord = z2.object({
  id: z2.string().min(1).max(96),
  date: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  classNumber: schoolClass,
  marks: z2.record(z2.string().min(1).max(96), attendanceStatus),
  proxyAssignments: z2.array(syncedProxyAssignment).max(16).optional(),
  updatedAt: timestampText
});
var examSubject = z2.object({
  id: z2.string().min(1).max(96),
  classNumber: schoolClass,
  name: z2.string().min(1).max(255),
  fullMarks: z2.number().positive().max(1e3),
  passMarks: z2.number().min(0).max(1e3),
  createdAt: timestampText,
  updatedAt: timestampText
});
var marksPermission = z2.object({
  id: z2.string().min(1).max(96),
  teacherId: z2.string().min(1).max(96),
  classNumber: schoolClass,
  subjectId: z2.string().min(1).max(96),
  term: z2.enum(["First Term", "Second Term", "Yearly"]),
  createdAt: timestampText,
  updatedAt: timestampText
});
var examRecord = z2.object({
  id: z2.string().min(1).max(96),
  studentId: z2.string().min(1).max(96),
  classNumber: schoolClass,
  term: z2.enum(["First Term", "Second Term", "Yearly"]),
  marks: z2.record(z2.string().min(1).max(96), z2.number().min(0).max(1e3)),
  internalMarks: z2.record(z2.string().min(1).max(96), z2.number().min(0).max(1e3)).optional(),
  externalMarks: z2.record(z2.string().min(1).max(96), z2.number().min(0).max(1e3)).optional(),
  finalMarks: z2.record(z2.string().min(1).max(96), z2.number().min(0).max(1e3)).optional(),
  participationMarks: z2.record(z2.string().min(1).max(96), z2.number().min(0).max(1e3)).optional(),
  projectMarks: z2.record(z2.string().min(1).max(96), z2.number().min(0).max(1e3)).optional(),
  practicalMarks: z2.record(z2.string().min(1).max(96), z2.number().min(0).max(1e3)).optional(),
  updatedAt: timestampText
});
var continuousAssessment = z2.object({
  id: z2.string().min(1).max(96),
  studentId: z2.string().min(1).max(96),
  classNumber: schoolClass,
  framework: z2.enum(["grades-1-3", "grades-4-5"]),
  term: z2.enum(["First Term", "Second Term", "Yearly"]).optional(),
  lesson: z2.string().max(500).optional(),
  area: z2.string().min(1).max(255),
  indicator: z2.string().min(1).max(1e3),
  rating: z2.number().int().min(1).max(4),
  phase: z2.enum(["regular", "after_support"]),
  assessedDate: z2.string().min(1).max(32),
  evidence: z2.string().max(2e3).optional(),
  nextStep: z2.string().max(2e3).optional(),
  createdAt: timestampText,
  updatedAt: timestampText
});
var assessmentPermission = z2.object({
  id: z2.string().min(1).max(96),
  teacherId: z2.string().min(1).max(96),
  classNumber: schoolClass,
  subject: z2.string().min(1).max(255),
  term: z2.enum(["First Term", "Second Term", "Yearly"]),
  createdAt: timestampText,
  updatedAt: timestampText
});
var schoolAssessmentSave = z2.object({
  studentId: z2.string().min(1).max(96),
  classNumber: schoolClass,
  framework: z2.enum(["grades-1-3", "grades-4-5"]),
  term: z2.enum(["First Term", "Second Term", "Yearly"]).optional(),
  lesson: z2.string().max(500).optional(),
  area: z2.string().min(1).max(255),
  indicator: z2.string().min(1).max(1e3),
  rating: z2.number().int().min(1).max(4),
  phase: z2.enum(["regular", "after_support"]),
  assessedDate: z2.string().min(1).max(32),
  evidence: z2.string().max(2e3).optional(),
  nextStep: z2.string().max(2e3).optional()
});
var promotionRecord = z2.object({
  id: z2.string().min(1).max(96),
  fromYear: z2.string().min(1).max(64),
  toYear: z2.string().min(1).max(64),
  promotedStudentIds: z2.array(z2.string().min(1).max(96)).max(2e3),
  retainedStudentIds: z2.array(z2.string().min(1).max(96)).max(2e3),
  graduatingStudentIds: z2.array(z2.string().min(1).max(96)).max(2e3),
  createdAt: timestampText,
  updatedAt: timestampText
});
var activityEntry = z2.object({
  id: z2.string().min(1).max(96),
  category: z2.enum(["student", "attendance", "academic-year", "backup", "notice", "proxy", "routine", "teacher", "homework"]),
  message: z2.string().min(1).max(1e3),
  actorEmail: z2.string().email().max(320).optional(),
  createdAt: timestampText,
  updatedAt: timestampText
});
var syncTombstone = z2.object({
  entityType: z2.enum(["student", "teacher", "attendance", "proxy", "routine", "exam-subject", "exam-record"]),
  recordId: z2.string().min(1).max(96),
  deletedAt: timestampText
});
var schoolIdentity = z2.object({
  name: z2.string().trim().min(1).max(255),
  address: z2.string().trim().min(1).max(1e3),
  logoUrl: z2.string().url().max(2e3).optional(),
  academicYear: z2.string().max(64).optional(),
  examinationDate: z2.string().max(32).optional(),
  principalName: z2.string().max(255).optional(),
  classTeacherName: z2.string().max(255).optional(),
  principalSignatureUrl: z2.string().url().max(2e3).optional(),
  classTeacherSignatureUrl: z2.string().url().max(2e3).optional()
});
var schoolState = z2.object({
  schoolIdentity: schoolIdentity.optional(),
  students: z2.array(student).max(2e3),
  teachers: z2.array(teacher).max(300),
  attendanceRecords: z2.array(attendanceRecord).max(6e3),
  proxyAssignments: z2.array(syncedProxyAssignment).max(5e3),
  routineEntries: z2.array(routineEntry).max(5e3),
  examSubjects: z2.array(examSubject).max(500).default([]),
  examRecords: z2.array(examRecord).max(1e4).default([]),
  continuousAssessments: z2.array(continuousAssessment).max(5e4).default([]),
  marksPermissions: z2.array(marksPermission).max(500).default([]),
  assessmentPermissions: z2.array(assessmentPermission).max(2e3).default([]),
  academicYear: z2.string().max(64).optional(),
  promotionHistory: z2.array(promotionRecord).max(100).optional(),
  activityEntries: z2.array(activityEntry).max(500).optional(),
  studentImportVersion: z2.string().max(64).optional(),
  routineImportVersion: z2.string().max(64).optional(),
  examSubjectImportVersion: z2.string().max(64).optional(),
  syncTombstones: z2.array(syncTombstone).max(1e4).optional()
});
var schoolMarksSave = z2.object({
  classNumber: schoolClass,
  term: z2.enum(["First Term", "Second Term", "Yearly"]),
  subjectId: z2.string().min(1).max(96),
  component: z2.enum(["internal", "participation", "project", "practical", "external", "final"]).default("external"),
  marksByStudent: z2.record(z2.string().min(1).max(96), z2.number().min(0).max(1e3).nullable())
});
var schoolAttendanceSave = z2.object({
  classNumber: schoolClass,
  date: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  term: z2.string().min(1).max(64),
  day: routineDay,
  marks: z2.record(z2.string().min(1).max(96), attendanceStatus),
  absenceReasons: z2.record(z2.string().min(1).max(96), z2.string().trim().max(500)).optional()
});
var studentDetailsPatch = z2.object({
  fullName: z2.string().trim().min(1).max(255).optional(),
  dateOfBirth: z2.string().max(16).optional(),
  parentNames: z2.string().max(500).optional(),
  guardianName: z2.string().max(255).optional(),
  guardianPhone: z2.string().max(64).optional(),
  address: z2.string().max(1e3).optional(),
  notes: z2.string().max(1e3).optional()
});
function sharedGuestWorkspaceAccess(workspace) {
  if (!workspace) return void 0;
  const now = /* @__PURE__ */ new Date();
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
      updatedAt: now
    }
  };
}
function roleWorkspaceAccess(workspace, role, teacherId, teacherAccessRole, teacherEmail, accountEmail) {
  if (!workspace) return void 0;
  const now = /* @__PURE__ */ new Date();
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
      updatedAt: now
    }
  };
}
async function requireWorkspaceAccess(ctx) {
  const request = ctx.req;
  const headerValue = typeof request.header === "function" ? request.header("x-school-workspace") : request.headers?.["x-school-workspace"];
  const selectedKey = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  const schoolRole = roleForOpenId(ctx.user.openId);
  if (schoolRole) {
    if (selectedKey && selectedKey !== SCHOOL_WORKSPACE_SLUG) throw new TRPCError3({ code: "FORBIDDEN", message: "This school login is limited to the primary school workspace." });
    const workspace = await getSchoolWorkspaceBySlug();
    if (!workspace) throw new TRPCError3({ code: "FORBIDDEN", message: "The school workspace is not ready yet." });
    const workspaceState = workspace ? readableWorkspaceState(await getSchoolWorkspaceState(workspace.id)) : EMPTY_SCHOOL_STATE;
    const teacherEmail = schoolRole === "teacher" ? ctx.user.email?.trim().toLowerCase() : void 0;
    const assignedMember = teacherEmail ? await getSchoolWorkspaceMember(workspace.id, teacherEmail) : void 0;
    const linkedTeacher = schoolRole === "teacher" ? assignedMember?.teacherId ? workspaceState.teachers.find((teacher2) => teacher2.id === assignedMember.teacherId) : workspaceState.teachers.find((teacher2) => teacher2.loginEmail?.trim().toLowerCase() === (teacherEmail ?? ROLE_IDENTITIES.teacher.email)) : void 0;
    const assignedTeacherRole = assignedMember?.role === "attendance_teacher" || assignedMember?.role === "class_teacher" || assignedMember?.role === "attendance_class_teacher" || assignedMember?.role === "viewer" ? assignedMember.role : linkedTeacher?.accessRole;
    const roleAccess = roleWorkspaceAccess(workspace, schoolRole, linkedTeacher?.id, assignedTeacherRole, teacherEmail, ctx.user.email ?? void 0);
    if (!roleAccess) throw new TRPCError3({ code: "FORBIDDEN", message: "The school workspace is not ready yet." });
    return roleAccess;
  }
  if (ctx.user.openId === SHARED_GUEST_OPEN_ID) {
    if (selectedKey && selectedKey !== SCHOOL_WORKSPACE_SLUG) {
      throw new TRPCError3({ code: "FORBIDDEN", message: "The shared guardian account is limited to the primary school workspace." });
    }
    const guestAccess = sharedGuestWorkspaceAccess(await getSchoolWorkspaceBySlug());
    if (!guestAccess) throw new TRPCError3({ code: "FORBIDDEN", message: "The school workspace is not ready yet." });
    return guestAccess;
  }
  const access = selectedKey ? await getSchoolWorkspaceAccessByKey(ctx.user.email, selectedKey) : await getOrBootstrapSchoolWorkspaceAccess(ctx.user.email);
  if (!access) {
    throw new TRPCError3({ code: "FORBIDDEN", message: selectedKey ? "This Gmail has not been invited to the selected school workspace." : "This Gmail has not been added to the school workspace. Ask the administrator to add it in teacher details." });
  }
  return access;
}
function requireAdministrator(access) {
  if (access.member.role !== "admin") {
    throw new TRPCError3({ code: "FORBIDDEN", message: "Only the school administrator can manage staff access or edit the school register." });
  }
}
function readableWorkspaceState(record) {
  return record ? parseSchoolState(schoolState.parse(parseJson(record.stateJson, {}))) : EMPTY_SCHOOL_STATE;
}
function homeworkClassScope(access, state) {
  if (access.member.role === "admin" || access.member.role === "viewer" || !access.member.studentId && !access.member.teacherId) return void 0;
  if (access.member.role === "guardian") {
    const student2 = state.students.find((item) => item.id === access.member.studentId);
    return student2 ? /* @__PURE__ */ new Set([student2.classNumber]) : void 0;
  }
  const teacher2 = state.teachers.find((item) => item.id === access.member.teacherId);
  if (!teacher2) return void 0;
  const classes = /* @__PURE__ */ new Set();
  if (teacher2.homeClass) classes.add(teacher2.homeClass);
  state.routineEntries.filter((entry) => entry.teacherIds.includes(teacher2.id)).forEach((entry) => classes.add(entry.classNumber));
  return classes;
}
async function listClassHomeworkDevices(workspaceId, classNumber, state) {
  const members = await listSchoolWorkspaceMembers(workspaceId);
  const membersByEmail = new Map(members.map((member) => [member.email.trim().toLowerCase(), member]));
  const studentsById = new Map(state.students.map((student2) => [student2.id, student2]));
  const teachersById = new Map(state.teachers.map((teacher2) => [teacher2.id, teacher2]));
  const classTeacherIds = new Set(state.routineEntries.filter((entry) => entry.classNumber === classNumber).flatMap((entry) => entry.teacherIds));
  const devices = await listSchoolNoticeDevices(workspaceId);
  return devices.filter((device) => {
    const member = membersByEmail.get(device.email.trim().toLowerCase());
    if (!member) return false;
    if (member.role === "admin" || member.role === "viewer") return true;
    if (member.role === "guardian") return Boolean(member.studentId && studentsById.get(member.studentId)?.classNumber === classNumber);
    const teacher2 = member.teacherId ? teachersById.get(member.teacherId) : void 0;
    return Boolean(teacher2 && (teacher2.homeClass === classNumber || classTeacherIds.has(teacher2.id)));
  });
}
function guardianStateProjection(state, studentId) {
  const student2 = state.students.find((item) => item.id === studentId);
  if (!student2) return { ...EMPTY_SCHOOL_STATE, schoolIdentity: state.schoolIdentity };
  const classTeachers = new Set(state.routineEntries.filter((entry) => entry.classNumber === student2.classNumber).flatMap((entry) => entry.teacherIds));
  return {
    ...state,
    students: [student2],
    teachers: state.teachers.filter((teacher2) => classTeachers.has(teacher2.id)),
    attendanceRecords: state.attendanceRecords.filter((record) => record.classNumber === student2.classNumber).map((record) => ({ ...record, marks: record.marks[studentId] ? { [studentId]: record.marks[studentId] } : {}, absenceReasons: record.absenceReasons?.[studentId] ? { [studentId]: record.absenceReasons[studentId] } : void 0 })),
    routineEntries: state.routineEntries.filter((entry) => entry.classNumber === student2.classNumber),
    proxyAssignments: state.proxyAssignments.filter((assignment) => assignment.classNumber === student2.classNumber),
    examSubjects: [],
    examRecords: [],
    marksPermissions: [],
    assessmentPermissions: [],
    activityEntries: []
  };
}
function sharedGuestStateProjection(state) {
  return {
    ...state,
    students: state.students.map((student2) => ({
      ...student2,
      dateOfBirth: "",
      parentNames: "",
      guardianName: "",
      guardianPhone: "",
      address: void 0,
      notes: void 0
    })),
    teachers: state.teachers.map((teacher2) => ({
      ...teacher2,
      loginEmail: void 0,
      accessRole: void 0,
      notes: void 0
    })),
    examSubjects: [],
    examRecords: [],
    marksPermissions: [],
    assessmentPermissions: [],
    activityEntries: []
  };
}
function assertFirstPeriodAttendanceAccess(access, state, classNumber, term, day) {
  if (access.member.role === "admin") return;
  if (access.member.role !== "attendance_teacher" && access.member.role !== "attendance_class_teacher" || !access.member.teacherId) {
    throw new TRPCError3({ code: "FORBIDDEN", message: "This account has view-only access." });
  }
  const firstPeriod = getRoutineEntry(
    state.routineEntries,
    classNumber,
    "1",
    term,
    day
  );
  if (!firstPeriod?.teacherIds.includes(access.member.teacherId)) {
    throw new TRPCError3({
      code: "FORBIDDEN",
      message: "This teacher may record attendance only for a class assigned to them in the first period routine."
    });
  }
}
function parseJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}
async function deliverSchoolNoticePush(workspaceId, notice, audience) {
  const devices = await listSchoolNoticeDevicesForAudience(workspaceId, audience);
  const messages = devices.map((device) => ({
    to: device.expoPushToken,
    title: notice.title,
    body: notice.body.slice(0, 500),
    sound: "default",
    priority: "high",
    channelId: "school-alerts",
    data: { screen: "/notifications", noticeId: notice.id }
  }));
  for (let index2 = 0; index2 < messages.length; index2 += 100) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(messages.slice(index2, index2 + 100))
      });
      if (!response.ok) console.warn("[Notices] Expo push delivery request failed", response.status);
    } catch (error) {
      console.warn("[Notices] Expo push delivery request failed", error);
    }
  }
}
async function deliverAdminMessagePush(workspaceId, message, recipientEmail) {
  const members = await listSchoolWorkspaceMembers(workspaceId);
  const recipientEmails = recipientEmail ? /* @__PURE__ */ new Set([recipientEmail.toLowerCase()]) : new Set(members.filter((member) => member.role === "admin").map((member) => member.email.toLowerCase()));
  const devices = (await listSchoolNoticeDevices(workspaceId)).filter((device) => recipientEmails.has(device.email.toLowerCase()));
  const messages = devices.map((device) => ({
    to: device.expoPushToken,
    title: recipientEmail ? "New message from school admin" : "New message for school admin",
    body: message.body.slice(0, 500),
    sound: "default",
    priority: "high",
    channelId: "school-alerts",
    data: { screen: "/notifications", messageId: message.id }
  }));
  for (let index2 = 0; index2 < messages.length; index2 += 100) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(messages.slice(index2, index2 + 100)) });
      if (!response.ok) console.warn("[Messages] Expo push delivery request failed", response.status);
    } catch (error) {
      console.warn("[Messages] Expo push delivery request failed", error);
    }
  }
}
async function deliverHomeworkPush(workspaceId, homework, state) {
  const devices = await listClassHomeworkDevices(workspaceId, homework.classNumber, state);
  const messages = devices.map((device) => ({
    to: device.expoPushToken,
    title: `New homework \xB7 Class ${homework.classNumber}`,
    body: `${homework.subject}: ${homework.details}`.slice(0, 500),
    sound: "default",
    priority: "high",
    channelId: "school-alerts",
    data: { screen: "/notifications", homeworkId: homework.id }
  }));
  for (let index2 = 0; index2 < messages.length; index2 += 100) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(messages.slice(index2, index2 + 100)) });
      if (!response.ok) console.warn("[Homework] Expo push delivery request failed", response.status);
    } catch (error) {
      console.warn("[Homework] Expo push delivery request failed", error);
    }
  }
}
async function deliverAttendanceSavedPush(workspaceId, input, teacherName, teacherEmail) {
  const members = await listSchoolWorkspaceMembers(workspaceId);
  const adminEmails = new Set(members.filter((member) => member.role === "admin").map((member) => member.email.toLowerCase()));
  const devices = (await listSchoolNoticeDevices(workspaceId)).filter((device) => adminEmails.has(device.email.toLowerCase()));
  const messages = devices.map((device) => ({
    to: device.expoPushToken,
    title: "Attendance saved",
    body: `${teacherName} (${teacherEmail}) saved Class ${input.classNumber} attendance for ${input.date}: ${input.present} present, ${input.absent} absent.`,
    sound: "default",
    priority: "high",
    channelId: "school-alerts",
    data: { screen: "/notifications", attendanceDate: input.date, classNumber: input.classNumber }
  }));
  for (let index2 = 0; index2 < messages.length; index2 += 100) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(messages.slice(index2, index2 + 100)) });
      if (!response.ok) console.warn("[Attendance] Expo push delivery request failed", response.status);
    } catch (error) {
      console.warn("[Attendance] Expo push delivery failed", error);
    }
  }
}
var appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  guestAuth: router({
    login: publicProcedure.input(z2.object({ username: z2.string().trim().min(1).max(96), password: z2.string().min(1).max(200), adminEmail: z2.string().email().max(320).optional() })).mutation(async ({ ctx, input }) => {
      const schoolRole = authenticateSchoolRole(input.username, input.password);
      if (schoolRole) {
        const identity = ROLE_IDENTITIES[schoolRole];
        const accountEmail = schoolRole === "admin" ? input.adminEmail?.trim().toLowerCase() || INITIAL_ADMIN_EMAIL : identity.email;
        const openId = schoolRole === "admin" ? adminOpenIdForEmail(accountEmail) : identity.openId;
        const sessionToken2 = await sdk.createSessionToken(openId, { expiresInMs: ROLE_SESSION_MS, name: identity.name });
        ctx.res.cookie(COOKIE_NAME, sessionToken2, getSessionCookieOptions(ctx.req));
        const workspace2 = await getSchoolWorkspaceBySlug();
        if (workspace2 && schoolRole !== "teacher") await recordLoginActivity({ workspaceId: workspace2.id, email: accountEmail, role: schoolRole === "admin" ? "admin" : "guardian", displayName: identity.name, loginMethod: identity.loginMethod });
        return {
          sessionToken: sessionToken2,
          user: {
            id: schoolRole === "admin" ? -5 : schoolRole === "teacher" ? -4 : -3,
            openId,
            name: identity.name,
            email: accountEmail,
            loginMethod: identity.loginMethod,
            lastSignedIn: /* @__PURE__ */ new Date()
          }
        };
      }
      if (!isSharedGuestCredential(input.username, input.password)) {
        throw new TRPCError3({ code: "UNAUTHORIZED", message: "The shared guardian username or password is incorrect." });
      }
      const sessionToken = await sdk.createSessionToken(SHARED_GUEST_OPEN_ID, { expiresInMs: SHARED_GUEST_SESSION_MS, name: SHARED_GUEST_NAME });
      ctx.res.cookie(COOKIE_NAME, sessionToken, getSessionCookieOptions(ctx.req));
      const workspace = await getSchoolWorkspaceBySlug();
      if (workspace) await recordLoginActivity({ workspaceId: workspace.id, email: SHARED_GUEST_EMAIL, role: "guardian", displayName: SHARED_GUEST_NAME, loginMethod: "shared-guardian" });
      return {
        sessionToken,
        user: {
          id: -2,
          openId: SHARED_GUEST_OPEN_ID,
          name: SHARED_GUEST_NAME,
          email: SHARED_GUEST_EMAIL,
          loginMethod: "shared-guardian",
          lastSignedIn: /* @__PURE__ */ new Date()
        }
      };
    }),
    bindTeacher: protectedProcedure.input(z2.object({ email: z2.string().email().max(320) })).mutation(async ({ ctx, input }) => {
      if (roleForOpenId(ctx.user.openId) !== "teacher") {
        throw new TRPCError3({ code: "FORBIDDEN", message: "Only the shared Teacher login can bind a teacher profile." });
      }
      const email = input.email.trim().toLowerCase();
      const workspace = await getSchoolWorkspaceBySlug();
      if (!workspace) throw new TRPCError3({ code: "FORBIDDEN", message: "The school workspace is not ready yet." });
      const member = await getSchoolWorkspaceMember(workspace.id, email);
      const state = readableWorkspaceState(await getSchoolWorkspaceState(workspace.id));
      const teacher2 = member?.teacherId ? state.teachers.find((item) => item.id === member.teacherId) : void 0;
      if (!member || !teacher2 || member.role === "guardian" || member.role === "admin") {
        throw new TRPCError3({ code: "FORBIDDEN", message: "This Gmail has not been assigned to a teacher profile by the administrator." });
      }
      const identity = { openId: teacherOpenIdForEmail(email), email, name: teacher2.fullName, loginMethod: "school-teacher" };
      const sessionToken = await sdk.createSessionToken(identity.openId, { expiresInMs: ROLE_SESSION_MS, name: identity.name });
      ctx.res.cookie(COOKIE_NAME, sessionToken, getSessionCookieOptions(ctx.req));
      await recordLoginActivity({ workspaceId: workspace.id, email, role: member.role, displayName: identity.name, loginMethod: identity.loginMethod });
      return { sessionToken, user: { id: -4, ...identity, lastSignedIn: /* @__PURE__ */ new Date() } };
    })
  }),
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true
      };
    })
  }),
  attendance: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const records = await listCloudAttendance(ctx.user.openId);
      return {
        records: records.map((record) => ({
          id: record.recordId,
          classNumber: record.classNumber,
          date: record.attendanceDate,
          marks: parseJson(record.marksJson, {}),
          proxyAssignments: parseJson(record.proxyAssignmentsJson, []),
          updatedAt: new Date(record.updatedAt).toISOString()
        }))
      };
    }),
    upsert: protectedProcedure.input(cloudAttendanceInput).mutation(async ({ ctx, input }) => {
      await upsertCloudAttendance(ctx.user.openId, {
        recordId: input.recordId,
        classNumber: input.classNumber,
        attendanceDate: input.attendanceDate,
        marksJson: JSON.stringify(input.marks),
        proxyAssignmentsJson: JSON.stringify(input.proxyAssignments)
      });
      return { success: true };
    })
  }),
  schoolSync: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      const record = await getSchoolWorkspaceState(access.workspace.id);
      if (!record && access.member.role === "admin") {
        const legacy = await getCloudSchoolState(ctx.user.openId);
        if (legacy) {
          return {
            state: schoolState.parse(parseSchoolState(parseJson(legacy.stateJson, {}))),
            stateUpdatedAt: new Date(legacy.stateUpdatedAt).toISOString()
          };
        }
      }
      if (record) {
        const parsed = parseSchoolState(parseJson(record.stateJson, {}));
        const visibleState = ctx.user.openId === SHARED_GUEST_OPEN_ID || roleForOpenId(ctx.user.openId) === "guardian" ? sharedGuestStateProjection(parsed) : access.member.role === "guardian" && access.member.studentId ? guardianStateProjection(parsed, access.member.studentId) : parsed;
        return { state: schoolState.parse(visibleState), stateUpdatedAt: new Date(record.stateUpdatedAt).toISOString() };
      }
      return { state: null, stateUpdatedAt: null };
    }),
    upsert: protectedProcedure.input(z2.object({ state: schoolState, stateUpdatedAt: timestampText })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const existingState = readableWorkspaceState(await getSchoolWorkspaceState(access.workspace.id));
      const incomingState = parseSchoolState(input.state);
      let mergedState;
      if (access.member.role === "admin") {
        mergedState = mergeSchoolStates(incomingState, existingState);
      } else {
        throw new TRPCError3({ code: "FORBIDDEN", message: "Only administrators may synchronize the full school register. Attendance teachers must use the attendance register." });
      }
      const stored = await upsertSchoolWorkspaceState(access.workspace.id, {
        stateJson: JSON.stringify(mergedState),
        stateUpdatedAt: new Date(Math.max(Date.now(), Date.parse(input.stateUpdatedAt)))
      });
      return {
        state: schoolState.parse(parseJson(stored.stateJson, {})),
        stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString()
      };
    })
  }),
  schoolAttendance: router({
    absentContacts: protectedProcedure.input(z2.object({ date: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/) })).query(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      if (access.member.role === "guardian" || ctx.user.openId === SHARED_GUEST_OPEN_ID) {
        throw new TRPCError3({ code: "FORBIDDEN", message: "Guardian accounts cannot access guardian phone contacts." });
      }
      const state = readableWorkspaceState(await getSchoolWorkspaceState(access.workspace.id));
      const absentIds = new Set(state.attendanceRecords.filter((record) => record.date === input.date).flatMap((record) => Object.entries(record.marks).filter(([, status]) => status === "absent").map(([studentId]) => studentId)));
      return state.students.filter((student2) => absentIds.has(student2.id)).map((student2) => ({ studentId: student2.id, guardianPhone: student2.guardianPhone }));
    }),
    save: protectedProcedure.input(schoolAttendanceSave).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const existingState = readableWorkspaceState(await getSchoolWorkspaceState(access.workspace.id));
      assertFirstPeriodAttendanceAccess(access, existingState, input.classNumber, input.term, input.day);
      const current = existingState.attendanceRecords.find(
        (record2) => record2.classNumber === input.classNumber && record2.date === input.date
      );
      const record = {
        id: current?.id ?? `attendance-${input.classNumber}-${input.date}`,
        classNumber: input.classNumber,
        date: input.date,
        marks: input.marks,
        absenceReasons: Object.fromEntries(Object.entries(input.absenceReasons ?? {}).filter(([studentId, reason]) => input.marks[studentId] === "absent" && reason.trim()).map(([studentId, reason]) => [studentId, reason.trim()])),
        proxyAssignments: current?.proxyAssignments,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      const nextState = {
        ...existingState,
        attendanceRecords: current ? existingState.attendanceRecords.map((item) => item.id === current.id ? record : item) : [...existingState.attendanceRecords, record]
      };
      const stored = await upsertSchoolWorkspaceState(access.workspace.id, {
        stateJson: JSON.stringify(nextState),
        stateUpdatedAt: /* @__PURE__ */ new Date()
      });
      if (access.member.role === "attendance_class_teacher" || access.member.role === "class_teacher") {
        const present = Object.values(input.marks).filter((status) => status === "present").length;
        const absent = Object.values(input.marks).filter((status) => status === "absent").length;
        const teacher2 = existingState.teachers.find((item) => item.id === access.member.teacherId);
        void deliverAttendanceSavedPush(access.workspace.id, { classNumber: input.classNumber, date: input.date, present, absent }, teacher2?.fullName ?? access.member.email, access.member.email);
      }
      return {
        record,
        state: schoolState.parse(parseJson(stored.stateJson, {})),
        stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString()
      };
    })
  }),
  schoolStudents: router({
    updateDetails: protectedProcedure.input(z2.object({ studentId: z2.string().min(1).max(96), patch: studentDetailsPatch })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const existingState = readableWorkspaceState(await getSchoolWorkspaceState(access.workspace.id));
      const student2 = existingState.students.find((item) => item.id === input.studentId);
      if (!student2) throw new TRPCError3({ code: "NOT_FOUND", message: "The student was not found in this school." });
      if (access.member.role !== "admin") {
        const teacher2 = existingState.teachers.find((item) => item.id === access.member.teacherId);
        if (access.member.role !== "class_teacher" && access.member.role !== "attendance_class_teacher" || !teacher2?.homeClass || teacher2.homeClass !== student2.classNumber) {
          throw new TRPCError3({ code: "FORBIDDEN", message: "You may update student details only for your assigned home class." });
        }
      }
      const nextStudent = { ...student2, ...input.patch, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
      const nextState = { ...existingState, students: existingState.students.map((item) => item.id === student2.id ? nextStudent : item) };
      const stored = await upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: /* @__PURE__ */ new Date() });
      return { state: schoolState.parse(parseJson(stored.stateJson, {})), stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString() };
    }),
    bulkUpdateDetails: protectedProcedure.input(z2.object({ studentIds: z2.array(z2.string().min(1).max(96)).min(1).max(2e3), patch: studentDetailsPatch })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const existingState = readableWorkspaceState(await getSchoolWorkspaceState(access.workspace.id));
      const selectedIds = new Set(input.studentIds);
      const selectedStudents = existingState.students.filter((student2) => selectedIds.has(student2.id));
      if (selectedStudents.length !== selectedIds.size) throw new TRPCError3({ code: "NOT_FOUND", message: "One or more selected students were not found in this school." });
      if (access.member.role !== "admin") {
        const teacher2 = existingState.teachers.find((item) => item.id === access.member.teacherId);
        if (access.member.role !== "class_teacher" && access.member.role !== "attendance_class_teacher" || !teacher2?.homeClass || selectedStudents.some((student2) => student2.classNumber !== teacher2.homeClass)) {
          throw new TRPCError3({ code: "FORBIDDEN", message: "You may update student details only for your assigned home class." });
        }
      }
      const timestamp2 = (/* @__PURE__ */ new Date()).toISOString();
      const nextState = { ...existingState, students: existingState.students.map((student2) => selectedIds.has(student2.id) ? { ...student2, ...input.patch, updatedAt: timestamp2 } : student2) };
      const stored = await upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: /* @__PURE__ */ new Date() });
      return { state: schoolState.parse(parseJson(stored.stateJson, {})), stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString() };
    })
  }),
  schoolMarks: router({
    save: protectedProcedure.input(schoolMarksSave).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const existingState = readableWorkspaceState(await getSchoolWorkspaceState(access.workspace.id));
      const subject = existingState.examSubjects.find((item) => item.id === input.subjectId && item.classNumber === input.classNumber);
      if (!subject) throw new TRPCError3({ code: "NOT_FOUND", message: "The selected class subject was not found." });
      if (access.member.role !== "admin") {
        const teacher2 = existingState.teachers.find((item) => item.id === access.member.teacherId);
        const allowed = Boolean(teacher2 && existingState.marksPermissions?.some((permission) => permission.teacherId === teacher2.id && permission.classNumber === input.classNumber && permission.subjectId === input.subjectId && permission.term === input.term));
        if (!allowed) throw new TRPCError3({ code: "FORBIDDEN", message: "You are not assigned to enter marks for this class, subject, and examination term." });
      }
      Object.values(input.marksByStudent).forEach((mark) => {
        if (mark !== null && mark > subject.fullMarks) throw new TRPCError3({ code: "BAD_REQUEST", message: `Marks cannot exceed ${subject.fullMarks} for ${subject.name}.` });
      });
      const classStudentIds = new Set(existingState.students.filter((student2) => student2.classNumber === input.classNumber).map((student2) => student2.id));
      const classNumber = input.classNumber;
      const nextRecords = existingState.examRecords.map((record) => {
        if (record.classNumber !== input.classNumber || record.term !== input.term || !classStudentIds.has(record.studentId) || !(record.studentId in input.marksByStudent)) return record;
        const mark = input.marksByStudent[record.studentId];
        const field = input.component === "internal" ? "internalMarks" : input.component === "participation" ? "participationMarks" : input.component === "project" ? "projectMarks" : input.component === "practical" ? "practicalMarks" : input.component === "final" ? "finalMarks" : "externalMarks";
        const nextComponent = { ...record[field] ?? {} };
        if (mark === null) delete nextComponent[input.subjectId];
        else nextComponent[input.subjectId] = mark;
        const nextRecord = { ...record, [field]: nextComponent, ...input.component === "external" ? { marks: { ...record.marks, ...mark === null ? {} : { [input.subjectId]: mark } } } : {}, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
        if (["participation", "project", "practical"].includes(input.component)) {
          const parts = [nextRecord.participationMarks?.[input.subjectId], nextRecord.projectMarks?.[input.subjectId], nextRecord.practicalMarks?.[input.subjectId]];
          if (parts.every((value) => Number.isFinite(value))) nextRecord.internalMarks = { ...nextRecord.internalMarks ?? {}, [input.subjectId]: parts.reduce((a, b) => a + (b ?? 0), 0) };
        }
        return nextRecord;
      });
      const existingIds = new Set(nextRecords.filter((record) => record.classNumber === input.classNumber && record.term === input.term).map((record) => record.studentId));
      Object.entries(input.marksByStudent).forEach(([studentId, mark]) => {
        if (!classStudentIds.has(studentId) || existingIds.has(studentId) || mark === null) return;
        nextRecords.push({ id: `exam-record-${crypto.randomUUID()}`, studentId, classNumber, term: input.term, marks: { [input.subjectId]: mark }, updatedAt: (/* @__PURE__ */ new Date()).toISOString() });
      });
      const nextState = { ...existingState, examRecords: nextRecords };
      const stored = await upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: /* @__PURE__ */ new Date() });
      return { state: schoolState.parse(parseJson(stored.stateJson, {})), stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString() };
    })
  }),
  schoolAssessment: router({
    save: protectedProcedure.input(schoolAssessmentSave).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const existingState = readableWorkspaceState(await getSchoolWorkspaceState(access.workspace.id));
      if (access.member.role === "guardian" || ctx.user.openId === SHARED_GUEST_OPEN_ID) {
        throw new TRPCError3({ code: "FORBIDDEN", message: "Guardian accounts cannot save continuous assessment." });
      }
      if (access.member.role !== "admin") {
        const allowed = Boolean(access.member.teacherId && existingState.assessmentPermissions?.some((permission) => permission.teacherId === access.member.teacherId && permission.classNumber === input.classNumber && permission.subject === input.area && permission.term === (input.term ?? "Yearly")));
        if (!allowed) throw new TRPCError3({ code: "FORBIDDEN", message: "You are not assigned to enter assessment for this class, subject, and examination term." });
      }
      const timestamp2 = (/* @__PURE__ */ new Date()).toISOString();
      const existing = existingState.continuousAssessments?.find((record2) => record2.studentId === input.studentId && record2.area === input.area && record2.indicator === input.indicator && record2.phase === input.phase && record2.assessedDate === input.assessedDate && (record2.term ?? "Yearly") === (input.term ?? "Yearly"));
      const record = { ...input, id: existing?.id ?? `assessment-${crypto.randomUUID()}`, createdAt: existing?.createdAt ?? timestamp2, updatedAt: timestamp2 };
      const nextState = { ...existingState, continuousAssessments: existing ? (existingState.continuousAssessments ?? []).map((item) => item.id === existing.id ? record : item) : [...existingState.continuousAssessments ?? [], record] };
      const stored = await upsertSchoolWorkspaceState(access.workspace.id, { stateJson: JSON.stringify(nextState), stateUpdatedAt: /* @__PURE__ */ new Date() });
      return { record, state: schoolState.parse(parseJson(stored.stateJson, {})), stateUpdatedAt: new Date(stored.stateUpdatedAt).toISOString() };
    })
  }),
  schoolNotices: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      return listSchoolNotices(access.workspace.id, access.member.role);
    }),
    create: protectedProcedure.input(z2.object({ title: z2.string().trim().min(2).max(180), body: z2.string().trim().min(2).max(3e3), audience: z2.enum(["all", "teachers", "guardians"]).default("all"), attachment: noticeAttachment.optional() })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      if (access.member.role === "guardian") {
        throw new TRPCError3({ code: "FORBIDDEN", message: "The shared guardian account has read-only access." });
      }
      let uploadedAttachment;
      if (input.attachment) {
        const bytes = Buffer.from(input.attachment.base64, "base64");
        if (!bytes.length || bytes.length > 25e5 || Math.abs(bytes.length - input.attachment.byteSize) > 2) {
          throw new TRPCError3({ code: "BAD_REQUEST", message: "The photo or PDF attachment is invalid or exceeds 2.5 MB." });
        }
        const safeFileName = input.attachment.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
        const stored = await storagePut(
          `school-notices/${access.workspace.id}/${crypto.randomUUID()}-${safeFileName}`,
          bytes,
          input.attachment.mimeType
        );
        uploadedAttachment = { key: stored.key, fileName: input.attachment.fileName, mimeType: input.attachment.mimeType, byteSize: bytes.length };
      }
      const notice = await createSchoolNotice({
        workspaceId: access.workspace.id,
        title: input.title,
        body: input.body,
        authorEmail: access.member.email,
        audience: input.audience
      });
      const attachment = uploadedAttachment ? await createSchoolNoticeAttachment({
        workspaceId: access.workspace.id,
        noticeId: notice.id,
        storageKey: uploadedAttachment.key,
        fileName: uploadedAttachment.fileName,
        mimeType: uploadedAttachment.mimeType,
        byteSize: uploadedAttachment.byteSize
      }) : null;
      void deliverSchoolNoticePush(access.workspace.id, notice, input.audience);
      return { ...notice, attachment };
    }),
    delete: protectedProcedure.input(z2.object({ id: z2.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      await deleteSchoolNotice(access.workspace.id, input.id);
      return { success: true };
    }),
    attachmentUrl: protectedProcedure.input(z2.object({ id: z2.number().int().positive() })).query(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const attachment = await getSchoolNoticeAttachment(access.workspace.id, input.id);
      if (!attachment) throw new TRPCError3({ code: "NOT_FOUND", message: "Notice attachment was not found." });
      return {
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        byteSize: attachment.byteSize,
        url: await storageGetSignedUrl(attachment.storageKey)
      };
    }),
    registerDevice: protectedProcedure.input(z2.object({ expoPushToken: z2.string().regex(/^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/).max(255), platform: z2.enum(["ios", "android"]) })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      return upsertSchoolNoticeDevice({
        workspaceId: access.workspace.id,
        email: access.member.email,
        expoPushToken: input.expoPushToken,
        platform: input.platform
      });
    }),
    testPush: protectedProcedure.mutation(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      const devices = (await listSchoolNoticeDevices(access.workspace.id)).filter(
        (device) => device.email.toLowerCase() === access.member.email.toLowerCase()
      );
      if (!devices.length) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "This device is not registered for push notifications. Reopen the installed Android app and allow notifications first." });
      }
      const messages = devices.map((device) => ({
        to: device.expoPushToken,
        title: "School push test",
        body: "Push notifications are working on this Android device.",
        sound: "default",
        priority: "high",
        channelId: "school-alerts",
        data: { screen: "/notifications" }
      }));
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(messages)
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new TRPCError3({ code: "BAD_GATEWAY", message: `Expo push service rejected the test notification (${response.status}).` });
      }
      const tickets = payload?.data ?? [];
      const errors = tickets.filter((ticket) => ticket.status !== "ok");
      if (errors.length) {
        throw new TRPCError3({ code: "BAD_GATEWAY", message: errors[0]?.message ?? "Expo could not deliver the test notification to this device." });
      }
      return { devices: devices.length, tickets: tickets.length };
    })
  }),
  schoolMessages: router({
    listForAdmin: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return listSchoolAdminMessages(access.workspace.id);
    }),
    listForMe: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      if (access.member.role === "admin" || access.member.role === "guardian") return [];
      return listSchoolMessagesForTeacher(access.workspace.id, access.member.email);
    }),
    sendToAdmin: protectedProcedure.input(z2.object({ body: z2.string().trim().min(2).max(3e3) })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      if (access.member.role !== "viewer" && access.member.role !== "attendance_teacher" && access.member.role !== "class_teacher" && access.member.role !== "attendance_class_teacher") {
        throw new TRPCError3({ code: "FORBIDDEN", message: "Only assigned teachers or viewers can message the school administrator." });
      }
      const message = await createSchoolAdminMessage({ workspaceId: access.workspace.id, senderEmail: access.member.email, body: input.body });
      void deliverAdminMessagePush(access.workspace.id, message);
      return message;
    }),
    sendToTeacher: protectedProcedure.input(z2.object({ recipientEmail: z2.string().email().max(320), body: z2.string().trim().min(2).max(3e3) })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      const recipient = await getSchoolWorkspaceMember(access.workspace.id, input.recipientEmail);
      if (!recipient || recipient.role === "admin" || recipient.role === "guardian" || !recipient.teacherId) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Select an assigned teacher Gmail from Staff Management." });
      }
      const message = await createSchoolAdminMessage({ workspaceId: access.workspace.id, senderEmail: access.member.email, recipientEmail: recipient.email, body: input.body });
      void deliverAdminMessagePush(access.workspace.id, message, recipient.email);
      return message;
    }),
    markRead: protectedProcedure.input(z2.object({ id: z2.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      if (access.member.role !== "admin" && access.member.role !== "viewer" && access.member.role !== "attendance_teacher" && access.member.role !== "class_teacher" && access.member.role !== "attendance_class_teacher") {
        throw new TRPCError3({ code: "FORBIDDEN", message: "You do not have access to this message." });
      }
      await markSchoolAdminMessageRead(access.workspace.id, input.id, access.member.role === "admin" ? void 0 : access.member.email);
      return { success: true };
    })
  }),
  schoolHomework: router({
    list: protectedProcedure.input(z2.object({ classNumber: schoolClass.optional() }).optional()).query(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const state = readableWorkspaceState(await getSchoolWorkspaceState(access.workspace.id));
      const scopedClasses = homeworkClassScope(access, state);
      const requestedClass = input?.classNumber;
      if (requestedClass !== void 0 && scopedClasses && !scopedClasses.has(requestedClass)) return [];
      const homework = await listSchoolHomework(access.workspace.id, requestedClass);
      return scopedClasses ? homework.filter((item) => scopedClasses.has(item.classNumber)) : homework;
    }),
    create: protectedProcedure.input(schoolHomeworkCreate).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const existingState = readableWorkspaceState(await getSchoolWorkspaceState(access.workspace.id));
      if (access.member.role === "guardian") {
        throw new TRPCError3({ code: "FORBIDDEN", message: "The shared guardian account has read-only access." });
      }
      let uploadedAttachment;
      if (input.attachment) {
        const bytes = Buffer.from(input.attachment.base64, "base64");
        if (!bytes.length || bytes.length > 25e5 || Math.abs(bytes.length - input.attachment.byteSize) > 2) {
          throw new TRPCError3({ code: "BAD_REQUEST", message: "The homework photo is invalid or exceeds 2.5 MB." });
        }
        const safeFileName = input.attachment.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
        const stored = await storagePut(`school-homework/${access.workspace.id}/${crypto.randomUUID()}-${safeFileName}`, bytes, input.attachment.mimeType);
        uploadedAttachment = { key: stored.key, fileName: input.attachment.fileName, mimeType: input.attachment.mimeType, byteSize: bytes.length };
      }
      const homework = await createSchoolHomework({
        workspaceId: access.workspace.id,
        classNumber: input.classNumber,
        subject: input.subject,
        homeworkDate: input.homeworkDate,
        dueDate: input.dueDate,
        details: input.details,
        authorEmail: ctx.user.email ?? "unknown@school.local"
      });
      let attachment = null;
      if (uploadedAttachment) {
        attachment = await createSchoolHomeworkAttachment({ workspaceId: access.workspace.id, homeworkId: homework.id, storageKey: uploadedAttachment.key, fileName: uploadedAttachment.fileName, mimeType: uploadedAttachment.mimeType, byteSize: uploadedAttachment.byteSize });
      }
      await deliverHomeworkPush(access.workspace.id, homework, existingState);
      return { ...homework, attachment };
    }),
    attachmentUrl: protectedProcedure.input(z2.object({ id: z2.number().int().positive() })).query(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      const attachment = await getSchoolHomeworkAttachment(access.workspace.id, input.id);
      if (!attachment) throw new TRPCError3({ code: "NOT_FOUND", message: "Homework photo was not found." });
      return { fileName: attachment.fileName, mimeType: attachment.mimeType, byteSize: attachment.byteSize, url: await storageGetSignedUrl(attachment.storageKey) };
    })
  }),
  schoolWorkspaces: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user.email) return [];
      if (ctx.user.openId === SHARED_GUEST_OPEN_ID) return [];
      return listSchoolWorkspacesForEmail(ctx.user.email);
    }),
    create: protectedProcedure.input(z2.object({ workspaceKey: z2.string().trim().min(3).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), schoolName: z2.string().trim().min(2).max(255), address: z2.string().trim().max(1e3).optional(), logoUrl: z2.string().url().max(2e3).optional(), adminEmail: z2.string().email().max(320) })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      const workspace = await createSchoolWorkspaceWithAdmin(input);
      if (ctx.user.email?.trim().toLowerCase() !== input.adminEmail.trim().toLowerCase()) {
        await upsertSchoolWorkspaceMember({ workspaceId: workspace.id, email: ctx.user.email ?? "", role: "admin" });
      }
      return workspace;
    }),
    updateIdentity: protectedProcedure.input(z2.object({ schoolName: z2.string().trim().min(2).max(255), address: z2.string().trim().max(1e3).optional(), logoUrl: z2.string().url().max(2e3).optional() })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return updateSchoolWorkspaceIdentity(access.workspace.id, input);
    })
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
        sharedGuest: ctx.user.openId === SHARED_GUEST_OPEN_ID
      };
    }),
    members: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return listSchoolWorkspaceMembers(access.workspace.id);
    }),
    loginActivity: protectedProcedure.input(z2.object({ limit: z2.number().int().min(1).max(250).default(100) }).optional()).query(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return listSchoolLoginActivities(access.workspace.id, input?.limit ?? 100);
    }),
    assignTeacher: protectedProcedure.input(z2.object({ email: z2.string().email().max(320), role: z2.enum(["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher"]), teacherId: z2.string().min(1).max(96).optional() })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      if ((input.role === "attendance_teacher" || input.role === "class_teacher" || input.role === "attendance_class_teacher") && !input.teacherId) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Choose the linked teacher for this access." });
      }
      if (input.email.trim().toLowerCase() === INITIAL_ADMIN_EMAIL) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "The initial administrator role cannot be changed." });
      }
      return upsertSchoolWorkspaceMember({
        workspaceId: access.workspace.id,
        email: input.email,
        role: input.role,
        teacherId: input.role === "attendance_teacher" || input.role === "class_teacher" || input.role === "attendance_class_teacher" ? input.teacherId : void 0
      });
    }),
    removeTeacher: protectedProcedure.input(z2.object({ email: z2.string().email().max(320) })).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      if (input.email.trim().toLowerCase() === INITIAL_ADMIN_EMAIL) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "The initial administrator cannot be removed." });
      }
      await removeSchoolWorkspaceMember(access.workspace.id, input.email);
      return { success: true };
    }),
    guardianRequests: protectedProcedure.query(async ({ ctx }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      return listSchoolGuardianRequests(access.workspace.id);
    }),
    requestGuardianAccess: protectedProcedure.input(guardianRequestInput).mutation(async ({ ctx, input }) => {
      const normalized = ctx.user.email?.trim().toLowerCase();
      if (!normalized || normalized !== input.email.trim().toLowerCase()) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Use the Gmail account currently signed in on this device." });
      }
      const existingAccess = await getOrBootstrapSchoolWorkspaceAccess(normalized);
      if (existingAccess) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "This Gmail already has access to the school workspace." });
      }
      const workspace = await getSchoolWorkspaceBySlug();
      if (!workspace) throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "The school workspace is not ready yet." });
      return createSchoolGuardianRequest({ workspaceId: workspace.id, email: normalized, requestedStudentName: input.requestedStudentName, requestedClassNumber: input.requestedClassNumber });
    }),
    reviewGuardianRequest: protectedProcedure.input(guardianReviewInput).mutation(async ({ ctx, input }) => {
      const access = await requireWorkspaceAccess(ctx);
      requireAdministrator(access);
      if (input.status === "approved" && !input.studentId) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Select the exact student before approving guardian access." });
      }
      if (input.status === "approved") {
        const state = readableWorkspaceState(await getSchoolWorkspaceState(access.workspace.id));
        const studentRecord = state.students.find((student2) => student2.id === input.studentId);
        if (!studentRecord) throw new TRPCError3({ code: "BAD_REQUEST", message: "The selected student was not found in this school register." });
        const requests = await listSchoolGuardianRequests(access.workspace.id);
        const request = requests.find((item) => item.id === input.id);
        if (!request) throw new TRPCError3({ code: "NOT_FOUND", message: "Guardian request not found." });
        await upsertSchoolWorkspaceMember({ workspaceId: access.workspace.id, email: request.email, role: "guardian", studentId: studentRecord.id });
      }
      return updateSchoolGuardianRequest({ workspaceId: access.workspace.id, id: input.id, status: input.status, studentId: input.status === "approved" ? input.studentId : void 0 });
    })
  })
});

// server/_core/context.ts
async function createContext(opts) {
  let user = null;
  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    user = null;
  }
  return {
    req: opts.req,
    res: opts.res,
    user
  };
}

// server/_core/index.ts
function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}
async function findAvailablePort(startPort = 3e3) {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}
async function startServer() {
  const app = express();
  const server = createServer(app);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.header("Access-Control-Allow-Origin", origin);
    }
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.header(
      "Access-Control-Allow-Headers",
      "Origin, X-Requested-With, Content-Type, Accept, Authorization"
    );
    res.header("Access-Control-Allow-Credentials", "true");
    if (req.method === "OPTIONS") {
      res.sendStatus(200);
      return;
    }
    next();
  });
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext
    })
  );
  const webDistPath = path.join(process.cwd(), "web-dist");
  app.use(express.static(webDistPath));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile(path.join(webDistPath, "index.html"));
  });
  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);
  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }
  server.listen(port, () => {
    console.log(`[api] server listening on port ${port}`);
  });
}
startServer().catch(console.error);
