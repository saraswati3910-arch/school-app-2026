import { describe, expect, it } from "vitest";

import { appRouter } from "../server/routers";
import type { TrpcContext } from "../server/_core/context";

function createContext() {
  const cookies: Array<{ name: string; value: string }> = [];
  const ctx: TrpcContext = {
    user: null,
    req: { protocol: "https", hostname: "schooladmin-4tasx6kf.manus.space", headers: {} } as TrpcContext["req"],
    res: {
      cookie: (name: string, value: string) => cookies.push({ name, value }),
    } as unknown as TrpcContext["res"],
  };
  return { ctx, cookies };
}

describe("role login credentials", () => {
  it.each([
    ["teacher", "SCHOOL_TEACHER_USERNAME", "SCHOOL_TEACHER_PASSWORD", "Teacher", "teacher@school.local"],
    ["guardian", "SCHOOL_GUARDIAN_USERNAME", "SCHOOL_GUARDIAN_PASSWORD", "Shared Guardian", "guardian@school.local"],
    ["admin", "SCHOOL_ADMIN_USERNAME", "SCHOOL_ADMIN_PASSWORD", "School Administrator", "saraswati3910@gmail.com"],
  ])("accepts the configured %s secret through the lightweight login procedure", async (_label, usernameKey, passwordKey, expectedName, expectedEmail) => {
    const username = process.env[usernameKey];
    const password = process.env[passwordKey];
    expect(username).toBeTruthy();
    expect(password).toBeTruthy();
    const { ctx, cookies } = createContext();
    const result = await appRouter.createCaller(ctx).guestAuth.login({ username: username!, password: password! });
    expect(result.user.name).toBe(expectedName);
    expect(result.user.email).toBe(expectedEmail);
    expect(result.sessionToken).toEqual(expect.any(String));
    expect(cookies).toHaveLength(1);
    expect(cookies[0]?.value).toBe(result.sessionToken);
  });

  it("keeps the explicitly entered Admin Gmail in the session identity", async () => {
    const username = process.env.SCHOOL_ADMIN_USERNAME;
    const password = process.env.SCHOOL_ADMIN_PASSWORD;
    expect(username).toBeTruthy();
    expect(password).toBeTruthy();
    const { ctx } = createContext();
    const result = await appRouter.createCaller(ctx).guestAuth.login({ username: username!, password: password!, adminEmail: "saraswati3910@gmail.com" });
    expect(result.user.openId).toBe("school-role-admin:saraswati3910@gmail.com");
    expect(result.user.email).toBe("saraswati3910@gmail.com");
  });
});
