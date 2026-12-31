import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import {
  lmsCourses, lmsUnits, lmsLessons, lmsResources, lmsMemberships, lmsLessonProgress,
} from "../drizzle/schema";

export async function getCourse(workspaceId: number, courseId: number) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const rows = await database.select().from(lmsCourses)
    .where(and(eq(lmsCourses.workspaceId, workspaceId), eq(lmsCourses.id, courseId))).limit(1);
  return rows[0];
}

export async function listCourses(input: { workspaceId: number; teacherEmail?: string; studentId?: string; publishedOnly?: boolean }) {
  const database = await getDb();
  if (!database) return [];
  const filters = [eq(lmsCourses.workspaceId, input.workspaceId)];
  if (input.teacherEmail) filters.push(eq(lmsCourses.teacherEmail, input.teacherEmail));
  if (input.publishedOnly) filters.push(eq(lmsCourses.status, "published"));
  if (input.studentId) {
    const rows = await database.select({ course: lmsCourses }).from(lmsCourses)
      .innerJoin(lmsMemberships, and(
        eq(lmsMemberships.workspaceId, lmsCourses.workspaceId),
        eq(lmsMemberships.courseId, lmsCourses.id),
        eq(lmsMemberships.memberType, "student"),
        eq(lmsMemberships.memberId, input.studentId),
      )).where(and(...filters)).orderBy(desc(lmsCourses.updatedAt));
    return rows.map((row) => row.course);
  }
  return database.select().from(lmsCourses).where(and(...filters)).orderBy(desc(lmsCourses.updatedAt));
}

export async function createCourse(input: {
  workspaceId: number; academicYear: string; classLevel: string; subject: string; title: string;
  description?: string; teacherEmail: string; createdByEmail: string;
}) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const result = await database.insert(lmsCourses).values({
    ...input, description: input.description?.trim() || null, status: "draft",
  });
  return getCourse(input.workspaceId, Number(result[0].insertId));
}

export async function setCourseStatus(workspaceId: number, courseId: number, status: "draft" | "published" | "archived") {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  await database.update(lmsCourses).set({ status, updatedAt: new Date() })
    .where(and(eq(lmsCourses.workspaceId, workspaceId), eq(lmsCourses.id, courseId)));
  return getCourse(workspaceId, courseId);
}

export async function listUnits(workspaceId: number, courseId: number) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(lmsUnits)
    .where(and(eq(lmsUnits.workspaceId, workspaceId), eq(lmsUnits.courseId, courseId)))
    .orderBy(asc(lmsUnits.sortOrder), asc(lmsUnits.id));
}

export async function createUnit(input: { workspaceId: number; courseId: number; title: string; description?: string; sortOrder?: number }) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const result = await database.insert(lmsUnits).values({ ...input, description: input.description?.trim() || null });
  const rows = await database.select().from(lmsUnits)
    .where(and(eq(lmsUnits.workspaceId, input.workspaceId), eq(lmsUnits.id, Number(result[0].insertId)))).limit(1);
  return rows[0];
}

export async function listLessons(workspaceId: number, courseId: number, unitId?: number, publishedOnly = false) {
  const database = await getDb();
  if (!database) return [];
  const filters = [eq(lmsLessons.workspaceId, workspaceId), eq(lmsLessons.courseId, courseId)];
  if (unitId !== undefined) filters.push(eq(lmsLessons.unitId, unitId));
  if (publishedOnly) filters.push(eq(lmsLessons.isPublished, 1));
  return database.select().from(lmsLessons).where(and(...filters))
    .orderBy(asc(lmsLessons.sortOrder), asc(lmsLessons.id));
}

export async function createLesson(input: {
  workspaceId: number; courseId: number; unitId: number; title: string;
  lessonType: "text" | "activity" | "video" | "link"; body?: string; sortOrder?: number; estimatedMinutes?: number;
}) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const result = await database.insert(lmsLessons).values({
    ...input, body: input.body ?? null, isPublished: 0,
  });
  const rows = await database.select().from(lmsLessons)
    .where(and(eq(lmsLessons.workspaceId, input.workspaceId), eq(lmsLessons.id, Number(result[0].insertId)))).limit(1);
  return rows[0];
}

export async function setLessonPublished(workspaceId: number, courseId: number, lessonId: number, published: boolean) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  await database.update(lmsLessons).set({ isPublished: published ? 1 : 0, updatedAt: new Date() })
    .where(and(eq(lmsLessons.workspaceId, workspaceId), eq(lmsLessons.courseId, courseId), eq(lmsLessons.id, lessonId)));
  const rows = await database.select().from(lmsLessons)
    .where(and(eq(lmsLessons.workspaceId, workspaceId), eq(lmsLessons.courseId, courseId), eq(lmsLessons.id, lessonId))).limit(1);
  return rows[0];
}

export async function listResources(workspaceId: number, lessonId: number, approvedOnly = false) {
  const database = await getDb();
  if (!database) return [];
  const filters = [eq(lmsResources.workspaceId, workspaceId), eq(lmsResources.lessonId, lessonId)];
  if (approvedOnly) filters.push(eq(lmsResources.reviewStatus, "approved"));
  return database.select().from(lmsResources).where(and(...filters)).orderBy(asc(lmsResources.id));
}

export async function createResource(input: {
  workspaceId: number; courseId: number; lessonId: number; resourceType: "link" | "video";
  title: string; externalUrl: string; sourceProvider: "youtube" | "external";
  sourcePublisher?: string; language?: string; topic?: string; createdByEmail: string;
}) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  const result = await database.insert(lmsResources).values({
    ...input, storageKey: null, mimeType: null, byteSize: 0, reviewStatus: "pending",
  });
  const rows = await database.select().from(lmsResources)
    .where(and(eq(lmsResources.workspaceId, input.workspaceId), eq(lmsResources.id, Number(result[0].insertId)))).limit(1);
  return rows[0];
}

export async function reviewResource(input: { workspaceId: number; resourceId: number; reviewerEmail: string; status: "approved" | "rejected" }) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  await database.update(lmsResources).set({
    reviewStatus: input.status, reviewedByEmail: input.reviewerEmail, reviewedAt: new Date(), lastCheckedAt: new Date(),
  }).where(and(eq(lmsResources.workspaceId, input.workspaceId), eq(lmsResources.id, input.resourceId)));
  const rows = await database.select().from(lmsResources)
    .where(and(eq(lmsResources.workspaceId, input.workspaceId), eq(lmsResources.id, input.resourceId))).limit(1);
  return rows[0];
}

export async function assignMember(input: { workspaceId: number; courseId: number; memberType: "student" | "teacher"; memberId: string; memberEmail?: string }) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  await database.insert(lmsMemberships).values({ ...input, memberEmail: input.memberEmail?.trim().toLowerCase() || null })
    .onDuplicateKeyUpdate({ set: { memberEmail: input.memberEmail?.trim().toLowerCase() || null } });
  const rows = await database.select().from(lmsMemberships).where(and(
    eq(lmsMemberships.workspaceId, input.workspaceId), eq(lmsMemberships.courseId, input.courseId),
    eq(lmsMemberships.memberType, input.memberType), eq(lmsMemberships.memberId, input.memberId),
  )).limit(1);
  return rows[0];
}

export async function upsertLessonProgress(input: { workspaceId: number; lessonId: number; studentId: string; status: "in_progress" | "completed" }) {
  const database = await getDb();
  if (!database) throw new Error("Cloud database is not available");
  await database.insert(lmsLessonProgress).values({
    ...input, completedAt: input.status === "completed" ? new Date() : null,
  }).onDuplicateKeyUpdate({
    set: { status: input.status, completedAt: input.status === "completed" ? new Date() : null, updatedAt: new Date() },
  });
  const rows = await database.select().from(lmsLessonProgress).where(and(
    eq(lmsLessonProgress.workspaceId, input.workspaceId), eq(lmsLessonProgress.lessonId, input.lessonId),
    eq(lmsLessonProgress.studentId, input.studentId),
  )).limit(1);
  return rows[0];
}

export async function listStudentProgress(workspaceId: number, studentId: string) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(lmsLessonProgress).where(and(
    eq(lmsLessonProgress.workspaceId, workspaceId), eq(lmsLessonProgress.studentId, studentId),
  )).orderBy(desc(lmsLessonProgress.updatedAt));
}
