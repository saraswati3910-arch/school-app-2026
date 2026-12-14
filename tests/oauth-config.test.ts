import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("expo-linking", () => ({ createURL: vi.fn() }));
vi.mock("expo-web-browser", () => ({ openAuthSessionAsync: vi.fn() }));

const originalPortal = process.env.EXPO_PUBLIC_OAUTH_PORTAL_URL;
const originalAppId = process.env.EXPO_PUBLIC_APP_ID;

afterEach(() => {
  process.env.EXPO_PUBLIC_OAUTH_PORTAL_URL = originalPortal;
  process.env.EXPO_PUBLIC_APP_ID = originalAppId;
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("browser OAuth configuration", () => {
  it("uses the live published domain for API calls and the OAuth callback", async () => {
    process.env.EXPO_PUBLIC_OAUTH_PORTAL_URL = "https://auth.example";
    process.env.EXPO_PUBLIC_APP_ID = "school-app";
    vi.stubGlobal("window", { location: new URL("https://schooladmin-4tasx6kf.manus.space/") });
    const oauth = await import("../constants/oauth");

    expect(oauth.getApiBaseUrl()).toBe("https://schooladmin-4tasx6kf.manus.space");
    expect(oauth.getRedirectUri()).toBe("https://schooladmin-4tasx6kf.manus.space/api/oauth/callback");
    const loginUrl = new URL(oauth.getLoginUrl());
    expect(loginUrl.searchParams.get("redirectUri")).toBe("https://schooladmin-4tasx6kf.manus.space/api/oauth/callback");
    expect(loginUrl.searchParams.get("state")).toBe("aHR0cHM6Ly9zY2hvb2xhZG1pbi00dGFzeDZrZi5tYW51cy5zcGFjZS9hcGkvb2F1dGgvY2FsbGJhY2s=");
    expect(loginUrl.searchParams.get("forceLogin")).toBe("true");
  });
});
