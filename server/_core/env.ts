import { createHmac } from "node:crypto";

const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET ?? "";
const configuredJwtSecret = process.env.JWT_SECRET?.trim() ?? "";

// Prefer a dedicated JWT_SECRET. If it is not configured, derive a separate
// session-signing key from the existing server-only Google OAuth client secret.
const cookieSecret =
  configuredJwtSecret ||
  (googleClientSecret
    ? createHmac("sha256", googleClientSecret)
        .update("school-app-2026:session-cookie:v1")
        .digest("hex")
    : "");

export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret,
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  sharedGuestUsername: process.env.SHARED_GUARDIAN_USERNAME ?? "",
  sharedGuestPassword: process.env.SHARED_GUARDIAN_PASSWORD ?? "",
  teacherUsername: process.env.SCHOOL_TEACHER_USERNAME ?? "",
  teacherPassword: process.env.SCHOOL_TEACHER_PASSWORD ?? "",
  guardianUsername: process.env.SCHOOL_GUARDIAN_USERNAME ?? "",
  guardianPassword: process.env.SCHOOL_GUARDIAN_PASSWORD ?? "",
  adminUsername: process.env.SCHOOL_ADMIN_USERNAME ?? "",
  adminPassword: process.env.SCHOOL_ADMIN_PASSWORD ?? "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret,
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
};
