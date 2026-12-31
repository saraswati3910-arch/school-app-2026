import { index, int, mediumtext, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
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
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * A cloud copy of one class's daily attendance. Records belong to the signed-in
 * school account, allowing that account to sync attendance across its devices.
 */
export const attendanceCloudRecords = mysqlTable(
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
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("attendance_cloud_owner_date_class_unique").on(
      table.ownerOpenId,
      table.attendanceDate,
      table.classNumber,
    ),
  ],
);

export type AttendanceCloudRecord = typeof attendanceCloudRecords.$inferSelect;
export type InsertAttendanceCloudRecord = typeof attendanceCloudRecords.$inferInsert;

/**
 * The synchronized register for one authenticated school account. It is never
 * publicly readable: every query uses the current user's ownerOpenId.
 */
export const schoolCloudStates = mysqlTable(
  "school_cloud_states",
  {
    id: int("id").autoincrement().primaryKey(),
    ownerOpenId: varchar("owner_open_id", { length: 64 }).notNull(),
    stateJson: mediumtext("state_json").notNull(),
    stateUpdatedAt: timestamp("state_updated_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [uniqueIndex("school_cloud_state_owner_unique").on(table.ownerOpenId)],
);

export type SchoolCloudState = typeof schoolCloudStates.$inferSelect;

/**
 * A shared school workspace. Members authenticate with their own Gmail/Manus
 * account, while the workspace remains the single authoritative school register.
 */
export const schoolWorkspaces = mysqlTable(
  "school_workspaces",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceKey: varchar("workspace_key", { length: 96 }).notNull(),
    schoolName: varchar("school_name", { length: 255 }).notNull(),
    address: varchar("address", { length: 1000 }),
    logoUrl: varchar("logo_url", { length: 2000 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [uniqueIndex("school_workspace_slug_unique").on(table.workspaceKey)],
);

/**
 * The administrator assigns each teacher or staff Gmail an explicit role. The
 * linked teacher ID is used only for timetable-based attendance authorization.
 */
export const schoolWorkspaceMembers = mysqlTable(
  "school_workspace_members",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    role: mysqlEnum("role", ["admin", "viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher", "guardian", "principal", "accountant"]).notNull(),
    teacherId: varchar("teacher_id", { length: 96 }),
    studentId: varchar("student_id", { length: 96 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [uniqueIndex("school_workspace_member_email_unique").on(table.workspaceId, table.email)],
);

/** Individually managed teacher and guardian username/password accounts. Passwords are scrypt hashes only. */
export const schoolLoginAccounts = mysqlTable(
  "school_login_accounts",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    username: varchar("username", { length: 40 }).notNull(),
    displayName: varchar("display_name", { length: 255 }).notNull(),
    accountRole: mysqlEnum("account_role", ["teacher", "guardian"]).notNull(),
    passwordHash: varchar("password_hash", { length: 128 }).notNull(),
    passwordSalt: varchar("password_salt", { length: 64 }).notNull(),
    teacherId: varchar("teacher_id", { length: 96 }),
    studentId: varchar("student_id", { length: 96 }),
    teacherAccessRole: mysqlEnum("teacher_access_role", ["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher", "principal"]).default("viewer").notNull(),
    isActive: int("is_active").default(1).notNull(),
    sessionVersion: int("session_version").default(1).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("school_login_account_workspace_username_unique").on(table.workspaceId, table.username),
    index("school_login_account_workspace_active_index").on(table.workspaceId, table.isActive),
  ],
);

export type SchoolLoginAccount = typeof schoolLoginAccounts.$inferSelect;

/** Successful school sign-ins, visible only to administrators of the workspace. */
export const schoolLoginActivities = mysqlTable(
  "school_login_activities",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    role: mysqlEnum("role", ["admin", "viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher", "guardian", "principal", "accountant"]).notNull(),
    displayName: varchar("display_name", { length: 255 }),
    loginMethod: varchar("login_method", { length: 64 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("school_login_activity_workspace_created_index").on(table.workspaceId, table.createdAt)],
);

/** The owner-independent synchronized state for all members of one school workspace. */
export const schoolWorkspaceStates = mysqlTable(
  "school_workspace_states",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    stateJson: mediumtext("state_json").notNull(),
    stateUpdatedAt: timestamp("state_updated_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [uniqueIndex("school_workspace_state_unique").on(table.workspaceId)],
);


/** School-wide announcements, visible only to signed-in workspace members. */
export const schoolNotices = mysqlTable(
  "school_notices",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    title: varchar("title", { length: 180 }).notNull(),
    body: text("body").notNull(),
    authorEmail: varchar("author_email", { length: 320 }).notNull(),
    audience: mysqlEnum("audience", ["all", "teachers", "guardians"]).default("all").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index("school_notice_workspace_created_index").on(table.workspaceId, table.createdAt)],
);

/** Metadata for a notice photo or PDF stored under a workspace-specific object key. */
export const schoolNoticeAttachments = mysqlTable(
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
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("school_notice_attachment_notice_unique").on(table.noticeId),
    index("school_notice_attachment_workspace_index").on(table.workspaceId),
  ],
);

/** A class-wise homework post visible only to signed-in workspace members. */
export const schoolHomework = mysqlTable(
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
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index("school_homework_workspace_date_index").on(table.workspaceId, table.homeworkDate)],
);

/** Metadata for one homework photo stored under a workspace-specific object key. */
export const schoolHomeworkAttachments = mysqlTable(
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
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("school_homework_attachment_homework_unique").on(table.homeworkId),
    index("school_homework_attachment_workspace_index").on(table.workspaceId),
  ],
);

/** A registered installed-app device that may receive school notice push alerts. */
export const schoolNoticeDevices = mysqlTable(
  "school_notice_devices",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    expoPushToken: varchar("expo_push_token", { length: 255 }).notNull(),
    platform: varchar("platform", { length: 16 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("school_notice_device_token_unique").on(table.workspaceId, table.expoPushToken),
    index("school_notice_device_workspace_index").on(table.workspaceId),
  ],
);
export type SchoolWorkspace = typeof schoolWorkspaces.$inferSelect;
export type SchoolWorkspaceMember = typeof schoolWorkspaceMembers.$inferSelect;
export type SchoolLoginActivity = typeof schoolLoginActivities.$inferSelect;

/** Guardian access requests remain pending until an administrator links the Gmail to an exact student. */
export const schoolGuardianRequests = mysqlTable(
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
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index("school_guardian_request_workspace_index").on(table.workspaceId, table.status),
    uniqueIndex("school_guardian_request_email_student_unique").on(table.workspaceId, table.email, table.studentId),
  ],
);

export type SchoolGuardianRequest = typeof schoolGuardianRequests.$inferSelect;
export type SchoolWorkspaceState = typeof schoolWorkspaceStates.$inferSelect;
export type SchoolNotice = typeof schoolNotices.$inferSelect;
export type SchoolNoticeAttachment = typeof schoolNoticeAttachments.$inferSelect;
export type SchoolHomework = typeof schoolHomework.$inferSelect;
export type SchoolHomeworkAttachment = typeof schoolHomeworkAttachments.$inferSelect;
export type SchoolNoticeDevice = typeof schoolNoticeDevices.$inferSelect;

/** Direct messages from teachers/staff to the school administrators. */
export const schoolAdminMessages = mysqlTable(
  "school_admin_messages",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    senderEmail: varchar("sender_email", { length: 320 }).notNull(),
    recipientEmail: varchar("recipient_email", { length: 320 }),
    body: text("body").notNull(),
    status: mysqlEnum("status", ["unread", "read"]).default("unread").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index("school_admin_message_workspace_created_index").on(table.workspaceId, table.createdAt)],
);

export type SchoolAdminMessage = typeof schoolAdminMessages.$inferSelect;


/** Small school notice/homework files stored in TiDB when object storage is unavailable. */
export const schoolFileBlobs = mysqlTable(
  "school_file_blobs",
  {
    id: int("id").autoincrement().primaryKey(),
    storageKey: varchar("storage_key", { length: 512 }).notNull(),
    contentBase64: mediumtext("content_base64").notNull(),
    contentType: varchar("content_type", { length: 128 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("school_file_blob_key_unique").on(table.storageKey)],
);

/** One-time exchange codes keep long-lived mobile sessions out of deep-link URLs. */
export const mobileOAuthCodes = mysqlTable(
  "mobile_oauth_codes",
  {
    id: int("id").autoincrement().primaryKey(),
    codeHash: varchar("code_hash", { length: 64 }).notNull(),
    sessionToken: mediumtext("session_token").notNull(),
    userJson: mediumtext("user_json").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("mobile_oauth_code_hash_unique").on(table.codeHash),
    index("mobile_oauth_code_expiry_index").on(table.expiresAt),
  ],
);


/** Teacher leave requests are scoped to one school workspace. */
export const schoolLeaveRequests = mysqlTable(
  "school_leave_requests",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    teacherId: varchar("teacher_id", { length: 96 }).notNull(),
    teacherName: varchar("teacher_name", { length: 255 }).notNull(),
    teacherEmail: varchar("teacher_email", { length: 320 }).notNull(),
    leaveType: mysqlEnum("leave_type", ["casual", "sick", "personal", "other"]).notNull(),
    startDate: varchar("start_date", { length: 10 }).notNull(),
    endDate: varchar("end_date", { length: 10 }).notNull(),
    reason: text("reason").notNull(),
    status: mysqlEnum("status", ["pending", "approved", "rejected", "cancelled"]).notNull().default("pending"),
    reviewerEmail: varchar("reviewer_email", { length: 320 }),
    reviewNote: varchar("review_note", { length: 1000 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index("school_leave_workspace_status_index").on(table.workspaceId, table.status, table.createdAt),
    index("school_leave_teacher_dates_index").on(table.workspaceId, table.teacherEmail, table.startDate, table.endDate),
  ],
);
export type SchoolLeaveRequest = typeof schoolLeaveRequests.$inferSelect;

/** Durable server-side audit trail for important school register changes. */
export const schoolAuditLogs = mysqlTable(
  "school_audit_logs",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    actorEmail: varchar("actor_email", { length: 320 }).notNull(),
    actorName: varchar("actor_name", { length: 255 }).notNull(),
    actorRole: varchar("actor_role", { length: 32 }).notNull(),
    action: varchar("action", { length: 64 }).notNull(),
    entityType: varchar("entity_type", { length: 64 }).notNull(),
    entityId: varchar("entity_id", { length: 96 }),
    summary: varchar("summary", { length: 500 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("school_audit_workspace_created_index").on(table.workspaceId, table.createdAt),
    index("school_audit_workspace_entity_index").on(table.workspaceId, table.entityType, table.entityId),
  ],
);
export type SchoolAuditLog = typeof schoolAuditLogs.$inferSelect;

/** Immutable cloud snapshots protect the shared register before daily writes and restores. */
export const schoolWorkspaceBackups = mysqlTable(
  "school_workspace_backups",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    createdByEmail: varchar("created_by_email", { length: 320 }).notNull(),
    backupType: mysqlEnum("backup_type", ["automatic", "manual", "pre-restore"]).notNull(),
    stateJson: mediumtext("state_json").notNull(),
    stateUpdatedAt: timestamp("state_updated_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("school_backup_workspace_created_index").on(table.workspaceId, table.createdAt),
  ],
);
export type SchoolWorkspaceBackup = typeof schoolWorkspaceBackups.$inferSelect;


/**
 * LMS foundation. Class levels are stored as stable codes so early-years
 * classes (nursery/kindergarten) coexist with numeric grades without
 * overloading the legacy school-state classNumber field.
 */
export const lmsCourses = mysqlTable(
  "lms_courses",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    academicYear: varchar("academic_year", { length: 32 }).notNull(),
    classLevel: varchar("class_level", { length: 16 }).notNull(),
    subject: varchar("subject", { length: 160 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    teacherEmail: varchar("teacher_email", { length: 320 }).notNull(),
    status: mysqlEnum("status", ["draft", "published", "archived"]).default("draft").notNull(),
    createdByEmail: varchar("created_by_email", { length: 320 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index("lms_course_workspace_level_status_idx").on(table.workspaceId, table.classLevel, table.status),
    index("lms_course_workspace_teacher_idx").on(table.workspaceId, table.teacherEmail),
  ],
);
export type LmsCourse = typeof lmsCourses.$inferSelect;
export type InsertLmsCourse = typeof lmsCourses.$inferInsert;

export const lmsUnits = mysqlTable(
  "lms_units",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    courseId: int("course_id").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    sortOrder: int("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index("lms_unit_workspace_course_idx").on(table.workspaceId, table.courseId, table.sortOrder),
  ],
);
export type LmsUnit = typeof lmsUnits.$inferSelect;

export const lmsLessons = mysqlTable(
  "lms_lessons",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    courseId: int("course_id").notNull(),
    unitId: int("unit_id").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    lessonType: mysqlEnum("lesson_type", ["text", "activity", "video", "link"]).default("text").notNull(),
    body: mediumtext("body"),
    sortOrder: int("sort_order").default(0).notNull(),
    estimatedMinutes: int("estimated_minutes").default(10).notNull(),
    isPublished: int("is_published").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index("lms_lesson_workspace_course_idx").on(table.workspaceId, table.courseId, table.sortOrder),
    index("lms_lesson_workspace_unit_idx").on(table.workspaceId, table.unitId),
  ],
);
export type LmsLesson = typeof lmsLessons.$inferSelect;

export const lmsResources = mysqlTable(
  "lms_resources",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    courseId: int("course_id").notNull(),
    lessonId: int("lesson_id").notNull(),
    resourceType: mysqlEnum("resource_type", ["pdf", "image", "note", "link", "video"]).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    storageKey: varchar("storage_key", { length: 512 }),
    externalUrl: varchar("external_url", { length: 2000 }),
    sourceProvider: mysqlEnum("source_provider", ["youtube", "external"]).default("external").notNull(),
    sourcePublisher: varchar("source_publisher", { length: 200 }),
    language: varchar("language", { length: 24 }),
    topic: varchar("topic", { length: 240 }),
    reviewStatus: mysqlEnum("review_status", ["pending", "approved", "rejected"]).default("pending").notNull(),
    reviewedByEmail: varchar("reviewed_by_email", { length: 320 }),
    reviewedAt: timestamp("reviewed_at"),
    lastCheckedAt: timestamp("last_checked_at"),
    mimeType: varchar("mime_type", { length: 128 }),
    byteSize: int("byte_size").default(0).notNull(),
    createdByEmail: varchar("created_by_email", { length: 320 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("lms_resource_workspace_lesson_idx").on(table.workspaceId, table.lessonId),
    index("lms_resource_workspace_course_idx").on(table.workspaceId, table.courseId),
  ],
);
export type LmsResource = typeof lmsResources.$inferSelect;

export const lmsMemberships = mysqlTable(
  "lms_memberships",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    courseId: int("course_id").notNull(),
    memberType: mysqlEnum("member_type", ["student", "teacher"]).notNull(),
    memberId: varchar("member_id", { length: 96 }).notNull(),
    memberEmail: varchar("member_email", { length: 320 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("lms_membership_unique_idx").on(table.workspaceId, table.courseId, table.memberType, table.memberId),
    index("lms_membership_member_idx").on(table.workspaceId, table.memberType, table.memberId),
  ],
);
export type LmsMembership = typeof lmsMemberships.$inferSelect;

export const lmsLessonProgress = mysqlTable(
  "lms_lesson_progress",
  {
    id: int("id").autoincrement().primaryKey(),
    workspaceId: int("workspace_id").notNull(),
    lessonId: int("lesson_id").notNull(),
    studentId: varchar("student_id", { length: 96 }).notNull(),
    status: mysqlEnum("status", ["not_started", "in_progress", "completed"]).default("not_started").notNull(),
    completedAt: timestamp("completed_at"),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("lms_lesson_progress_unique_idx").on(table.workspaceId, table.lessonId, table.studentId),
    index("lms_progress_workspace_student_idx").on(table.workspaceId, table.studentId),
  ],
);
export type LmsLessonProgress = typeof lmsLessonProgress.$inferSelect;
