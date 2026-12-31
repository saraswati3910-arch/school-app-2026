import { createRemoteJWKSet, jwtVerify } from "jose";
import NepaliDate from "nepali-date-converter";
import type { Request, Response } from "express";
import * as db from "../db";
import { parseSchoolState } from "../../lib/school-data";

const GITHUB_OIDC_ISSUER = "https://token.actions.githubusercontent.com";
const GITHUB_OIDC_AUDIENCE = "school-app-2026-attendance-reminder";
const ALLOWED_REPOSITORY = "saraswati3910-arch/school-app-2026";
const ALLOWED_WORKFLOW = `${ALLOWED_REPOSITORY}/.github/workflows/attendance-reminder.yml@refs/heads/main`;
const githubJwks = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));

function getNepalDateParts(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    weekday: values.weekday,
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
}

export function getNepalBsDateKey(now: Date) {
  const parts = getNepalDateParts(now);
  // Use noon UTC so the date remains the same when NepaliDate reads local
  // calendar fields on a UTC-hosted Render instance.
  return new NepaliDate(new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12))).format("YYYY-MM-DD");
}

export async function sendDailyAttendanceReminders(now = new Date()) {
  const nepal = getNepalDateParts(now);
  if (nepal.weekday === "Saturday") {
    return { skipped: "Saturday", date: getNepalBsDateKey(now), teachersChecked: 0, remindersSent: 0, devicesNotRegistered: 0 };
  }
  const workspace = await db.getSchoolWorkspaceBySlug();
  if (!workspace) throw new Error("School workspace is not configured.");
  const bsDate = getNepalBsDateKey(now);

  // Durable daily idempotency: the scheduled GitHub job can be retried without
  // sending a second reminder to the same staff on the same school day.
  const audit = await db.listSchoolAuditLogs(workspace.id, 250);
  const alreadySent = audit.some((entry) => entry.action === "attendance-reminder-sent" && entry.entityId === bsDate);
  if (alreadySent) {
    return { skipped: "Already sent today", date: bsDate, teachersChecked: 0, remindersSent: 0, devicesNotRegistered: 0 };
  }

  const workspaceRecord = await db.getSchoolWorkspaceState(workspace.id);
  if (!workspaceRecord) throw new Error("School attendance register is not initialized.");
  const state = parseSchoolState(JSON.parse(workspaceRecord.stateJson));
  const members = await db.listSchoolWorkspaceMembers(workspace.id);
  const devices = await db.listSchoolNoticeDevices(workspace.id);
  const teacherRoles = new Set(["attendance_teacher", "class_teacher", "attendance_class_teacher"]);
  const checked = new Set<string>();
  const messages: Array<{ to: string; title: string; body: string; sound: string; priority: string; channelId: string; data: Record<string, unknown> }> = [];
  let devicesNotRegistered = 0;

  for (const member of members) {
    const email = member.email.trim().toLowerCase();
    if (!teacherRoles.has(member.role) || !member.teacherId || checked.has(email)) continue;
    checked.add(email);
    const teacher = state.teachers.find((item) => item.id === member.teacherId);
    if (!teacher || teacher.isAvailable === false || teacher.homeClass === undefined) continue;

    const attendanceUpdated = state.attendanceRecords.some(
      (record) => record.classNumber === teacher.homeClass && record.date === bsDate,
    );
    if (attendanceUpdated) continue;

    const teacherDevices = devices.filter((device) => device.email.trim().toLowerCase() === email);
    if (!teacherDevices.length) {
      devicesNotRegistered += 1;
      continue;
    }
    for (const device of teacherDevices) {
      messages.push({
        to: device.expoPushToken,
        title: "बिहान ११ बजे: हाजिरी अपडेट गर्न बाँकी",
        body: `${teacher.fullName}, कक्षा ${teacher.homeClass} को आजको हाजिरी अझै अपडेट भएको छैन। कृपया School App खोलेर हाजिरी सुरक्षित गर्नुहोस्।`,
        sound: "default",
        priority: "high",
        channelId: "school-alerts",
        data: { screen: "/attendance", classNumber: teacher.homeClass, attendanceDate: bsDate },
      });
    }
  }

  let accepted = 0;
  let failed = 0;
  for (let index = 0; index < messages.length; index += 100) {
    const batch = messages.slice(index, index + 100);
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(batch),
    });
    const payload = await response.json().catch(() => null) as { data?: Array<{ status?: string; message?: string }> } | null;
    if (!response.ok) {
      failed += batch.length;
      console.error("[Attendance reminder] Expo request failed", response.status);
      continue;
    }
    const tickets = payload?.data ?? [];
    accepted += tickets.filter((ticket) => ticket.status === "ok").length;
    failed += Math.max(0, batch.length - tickets.filter((ticket) => ticket.status === "ok").length);
  }

  await db.createSchoolAuditLog({
    workspaceId: workspace.id,
    actorEmail: "attendance-reminder@school.local",
    actorName: "School attendance reminder",
    actorRole: "system",
    action: "attendance-reminder-sent",
    entityType: "attendance-reminder",
    entityId: bsDate,
    summary: `Checked ${checked.size} teachers for B.S. ${bsDate}; accepted ${accepted} push notifications; failed ${failed}; ${devicesNotRegistered} teachers had no registered notification device.`,
  });

  return { date: bsDate, teachersChecked: checked.size, remindersSent: accepted, failed, devicesNotRegistered };
}

export async function handleAttendanceReminderRequest(req: Request, res: Response) {
  const authorization = req.header("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Missing GitHub Actions identity token." });

  try {
    const verified = await jwtVerify(token, githubJwks, {
      issuer: GITHUB_OIDC_ISSUER,
      audience: GITHUB_OIDC_AUDIENCE,
    });
    const claims = verified.payload;
    if (
      claims.repository !== ALLOWED_REPOSITORY ||
      claims.ref !== "refs/heads/main" ||
      claims.event_name !== "schedule" ||
      claims.workflow_ref !== ALLOWED_WORKFLOW
    ) {
      return res.status(403).json({ error: "This scheduled school reminder request is not authorized." });
    }
    const result = await sendDailyAttendanceReminders();
    return res.json({ ok: true, ...result });
  } catch (error) {
    console.error("[Attendance reminder] Scheduled run failed:", error);
    return res.status(500).json({ error: error instanceof Error ? error.message : "Attendance reminder failed." });
  }
}
