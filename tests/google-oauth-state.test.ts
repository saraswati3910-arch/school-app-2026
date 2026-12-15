import { describe, expect, it } from "vitest";
import { isGoogleOAuthCallbackStateValid } from "../server/_core/google-auth";

describe("Google OAuth callback state binding", () => {
  it("requires the initiating browser cookie to match on web callbacks", () => {
    expect(isGoogleOAuthCallbackStateValid("web", "signed-state", "signed-state")).toBe(true);
    expect(isGoogleOAuthCallbackStateValid("web", "signed-state", "another-state")).toBe(false);
    expect(isGoogleOAuthCallbackStateValid("web", "signed-state")).toBe(false);
  });

  it("allows native callbacks to rely on signed state without a browser cookie", () => {
    expect(isGoogleOAuthCallbackStateValid("mobile", "signed-state")).toBe(true);
  });

  it("rejects missing state and invalid platforms", () => {
    expect(isGoogleOAuthCallbackStateValid("web", "")).toBe(false);
    expect(isGoogleOAuthCallbackStateValid(null, "signed-state", "signed-state")).toBe(false);
  });
});
