import { timingSafeEqual } from "node:crypto";

import { ENV } from "./env";

export type SchoolLoginRole = "teacher" | "guardian" | "admin";

export const ROLE_SESSION_MS = 1000 * 60 * 60 * 24 * 30;
export const ROLE_IDENTITIES = {
  teacher: { openId: "school-role-teacher", email: "teacher@school.local", name: "Teacher", loginMethod: "school-teacher" },
  guardian: { openId: "school-role-guardian", email: "guardian@school.local", name: "Shared Guardian", loginMethod: "school-guardian" },
  admin: { openId: "school-role-admin", email: "admin@school.local", name: "School Administrator", loginMethod: "school-admin" },
} as const;

export function teacherOpenIdForEmail(email: string) {
  return `school-role-teacher:${email.trim().toLowerCase()}`;
}

export function adminOpenIdForEmail(email: string) {
  return `school-role-admin:${email.trim().toLowerCase()}`;
}

export function roleEmailForOpenId(openId: string, role: SchoolLoginRole) {
  const prefix = role === "admin" ? "school-role-admin:" : role === "teacher" ? "school-role-teacher:" : "";
  return prefix && openId.startsWith(prefix) ? openId.slice(prefix.length) : ROLE_IDENTITIES[role].email;
}

function safeSecretEqual(left: string, right: string) {
  const leftBytes = Buffer.from(left, "utf8");
  const rightBytes = Buffer.from(right, "utf8");
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

const credentials: Record<SchoolLoginRole, { username: string; password: string }> = {
  teacher: { username: ENV.teacherUsername, password: ENV.teacherPassword },
  guardian: { username: ENV.guardianUsername, password: ENV.guardianPassword },
  admin: { username: ENV.adminUsername, password: ENV.adminPassword },
};

export function roleCredentialConfigured(role: SchoolLoginRole) {
  return Boolean(credentials[role].username && credentials[role].password);
}

export function authenticateSchoolRole(username: string, password: string) {
  const trimmedUsername = username.trim();
  for (const role of ["teacher", "guardian", "admin"] as const) {
    const expected = credentials[role];
    if (roleCredentialConfigured(role) && safeSecretEqual(trimmedUsername, expected.username) && safeSecretEqual(password, expected.password)) return role;
  }
  return undefined;
}

export function roleForOpenId(openId: string) {
  if (openId.startsWith("school-role-admin:")) return "admin";
  if (openId.startsWith("school-role-teacher:")) return "teacher";
  return (Object.keys(ROLE_IDENTITIES) as SchoolLoginRole[]).find((role) => ROLE_IDENTITIES[role].openId === openId);
}
