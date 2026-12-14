import { timingSafeEqual } from "node:crypto";

import { ENV } from "./env";

export const SHARED_GUEST_OPEN_ID = "shared-guardian";
export const SHARED_GUEST_EMAIL = "guardian@school.local";
export const SHARED_GUEST_NAME = "Shared Guardian";
export const SHARED_GUEST_SESSION_MS = 1000 * 60 * 60 * 24 * 30;

function safeSecretEqual(left: string, right: string) {
  const leftBytes = Buffer.from(left, "utf8");
  const rightBytes = Buffer.from(right, "utf8");
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

export function sharedGuestCredentialsConfigured() {
  return Boolean(ENV.sharedGuestUsername && ENV.sharedGuestPassword);
}

export function isSharedGuestCredential(username: string, password: string) {
  return Boolean(
    sharedGuestCredentialsConfigured() &&
      safeSecretEqual(username.trim(), ENV.sharedGuestUsername) &&
      safeSecretEqual(password, ENV.sharedGuestPassword),
  );
}
