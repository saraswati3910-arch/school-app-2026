import { describe, expect, it } from "vitest";

import { appRouter } from "../server/routers";
import type { TrpcContext } from "../server/_core/context";

function createGuestContext() {
  const cookies: Array<{ name: string; value: string; options: Record<string, unknown> }> = [];
  const ctx: TrpcContext = {
    user: null,
    req: { protocol: "https", hostname: "schooladmin-4tasx6kf.manus.space", headers: {} } as TrpcContext["req"],
    res: {
      cookie: (name: string, value: string, options: Record<string, unknown>) => cookies.push({ name, value, options }),
    } as unknown as TrpcContext["res"],
  };
  return { ctx, cookies };
}

describe("shared guardian login", () => {
  it("accepts the configured secret through the lightweight login procedure", async () => {
    const username = process.env.SHARED_GUARDIAN_USERNAME;
    const password = process.env.SHARED_GUARDIAN_PASSWORD;
    expect(username).toBeTruthy();
    expect(password).toBeTruthy();

    const { ctx, cookies } = createGuestContext();
    const result = await appRouter.createCaller(ctx).guestAuth.login({ username: username!, password: password! });

    expect(result.user.email).toBe("guardian@school.local");
    expect(result.user.name).toBe("Shared Guardian");
    expect(result.sessionToken).toEqual(expect.any(String));
    expect(cookies).toHaveLength(1);
    expect(cookies[0]?.value).toBe(result.sessionToken);
  });
});
