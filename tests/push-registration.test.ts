import { describe, expect, it } from "vitest";

import { getSchoolPushRegistrationKey } from "../lib/push-registration";

describe("school push registration scope", () => {
  it("normalizes the account email and includes workspace and role", () => {
    expect(getSchoolPushRegistrationKey({ workspaceKey: "jamunabari", email: " Admin@Example.com ", role: "admin" })).toBe("jamunabari:admin@example.com:admin");
  });

  it("does not reuse a device registration between workspaces or roles", () => {
    const admin = getSchoolPushRegistrationKey({ workspaceKey: "school-a", email: "staff@example.com", role: "admin" });
    const teacher = getSchoolPushRegistrationKey({ workspaceKey: "school-a", email: "staff@example.com", role: "attendance_teacher" });
    const otherSchool = getSchoolPushRegistrationKey({ workspaceKey: "school-b", email: "staff@example.com", role: "admin" });
    expect(new Set([admin, teacher, otherSchool]).size).toBe(3);
  });

  it("uses a stable fallback workspace key", () => {
    expect(getSchoolPushRegistrationKey({ email: "guardian@example.com", role: "guardian" })).toBe("school:guardian@example.com:guardian");
  });
});
