import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Express, Request, Response } from "express";
import axios from "axios";
import { ENV } from "./env";
import { getUserByEmail, upsertUser, getOrBootstrapSchoolWorkspaceAccess, createMobileOAuthCode, consumeMobileOAuthCode } from "../db";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";
import { COOKIE_NAME, ONE_YEAR_MS } from "../../shared/const.js";

const GOOGLE_STATE_TTL_MS = 10 * 60 * 1000;

type GoogleOAuthPlatform = "web" | "mobile";

/**
 * Verify callback state according to the platform's available browser context.
 * Web OAuth must return the same short-lived, HttpOnly state cookie set before
 * redirecting to Google. Native OAuth uses a signed state and a one-time code,
 * so it deliberately does not depend on a browser cookie.
 */
export function isGoogleOAuthCallbackStateValid(
  platform: GoogleOAuthPlatform | null,
  state: string,
  savedState?: string,
): boolean {
  if (!platform || !state) return false;
  return platform === "mobile" || savedState === state;
}

function createGoogleOAuthState(platform: GoogleOAuthPlatform): string {
  const payload = Buffer.from(
    JSON.stringify({
      issuedAt: Date.now(),
      nonce: randomBytes(32).toString("hex"),
      platform,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", ENV.googleClientSecret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

function verifyGoogleOAuthState(state: string): GoogleOAuthPlatform | null {
  try {
    const parts = state.split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const [payload, suppliedSignature] = parts;
    const expectedSignature = createHmac("sha256", ENV.googleClientSecret)
      .update(payload)
      .digest();
    const actualSignature = Buffer.from(suppliedSignature, "base64url");
    if (
      actualSignature.length !== expectedSignature.length ||
      !timingSafeEqual(actualSignature, expectedSignature)
    ) return null;

    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      issuedAt?: unknown;
      nonce?: unknown;
      platform?: unknown;
    };
    if (
      typeof decoded.issuedAt !== "number" ||
      !Number.isFinite(decoded.issuedAt) ||
      typeof decoded.nonce !== "string" ||
      !/^[a-f0-9]{64}$/.test(decoded.nonce) ||
      (decoded.platform !== "web" && decoded.platform !== "mobile")
    ) return null;

    const age = Date.now() - decoded.issuedAt;
    if (age < -60_000 || age > GOOGLE_STATE_TTL_MS) return null;
    return decoded.platform;
  } catch {
    return null;
  }
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;

    const key = part.slice(0, separator).trim();
    if (key !== name) continue;

    let value = part.slice(separator + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }

    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  return undefined;
}

export function registerGoogleAuthRoutes(app: Express) {
  const authorizationUrl = (state: string) => {
    const params = new URLSearchParams({
      client_id: ENV.googleClientId,
      redirect_uri: "https://school-app-2026.onrender.com/api/auth/google/callback",
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account",
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  };

  app.get("/api/auth/google", (_req: Request, res: Response) => {
    if (!ENV.googleClientId || !ENV.googleClientSecret) {
      return res.status(500).send("Google OAuth is not configured");
    }
    const state = createGoogleOAuthState("web");
    res.cookie("google_oauth_state", state, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: GOOGLE_STATE_TTL_MS,
      path: "/",
    });
    return res.redirect(authorizationUrl(state));
  });

  app.get("/api/auth/google/mobile", (_req: Request, res: Response) => {
    if (!ENV.googleClientId || !ENV.googleClientSecret) {
      return res.status(500).send("Google OAuth is not configured");
    }
    const state = createGoogleOAuthState("mobile");
    return res.redirect(authorizationUrl(state));
  });

  app.get("/api/auth/google/callback", async (req: Request, res: Response) => {
    try {
      const code = String(req.query.code || "");
      const state = String(req.query.state || "");
      const savedState = readCookie(req, "google_oauth_state");
      const oauthPlatform = state ? verifyGoogleOAuthState(state) : null;
      const callbackStateValid = isGoogleOAuthCallbackStateValid(oauthPlatform, state, savedState);

      res.clearCookie("google_oauth_state", {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
      });

      // Browser callbacks must prove they originated from the browser that
      // started sign-in. Native callbacks use signed state plus a one-time code.
      if (!code || !callbackStateValid) {
        console.warn("[Google OAuth] State verification failed", {
          hasCode: Boolean(code),
          hasState: Boolean(state),
          hasStateCookie: Boolean(savedState),
          signedStateIsValid: Boolean(oauthPlatform),
          callbackStateValid,
        });
        return res.status(400).send("Google login verification failed");
      }

      const tokenResponse = await axios.post(
        "https://oauth2.googleapis.com/token",
        new URLSearchParams({
          code,
          client_id: ENV.googleClientId,
          client_secret: ENV.googleClientSecret,
          redirect_uri: "https://school-app-2026.onrender.com/api/auth/google/callback",
          grant_type: "authorization_code",
        }),
        { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
      );

      const accessToken = tokenResponse.data.access_token;
      const userResponse = await axios.get(
        "https://openidconnect.googleapis.com/v1/userinfo",
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );

      const googleUser = userResponse.data;
      if (!googleUser.email || googleUser.email_verified !== true) {
        return res.status(403).send("Verified Google email is required");
      }

      const email = String(googleUser.email).trim().toLowerCase();
      const access = await getOrBootstrapSchoolWorkspaceAccess(email);

      if (!access) {
        return res.status(403).send("This Google account is not authorized for this school");
      }

      const existingUser = await getUserByEmail(email);
      const openId = existingUser?.openId || `google-${googleUser.sub}`;

      await upsertUser({
        openId,
        name: googleUser.name || email,
        email,
        loginMethod: "google",
        lastSignedIn: new Date(),
      });

      const sessionToken = await sdk.createSessionToken(openId, {
        name: googleUser.name || email,
        expiresInMs: ONE_YEAR_MS,
      });

      if (oauthPlatform === "mobile") {
        const savedUser = await getUserByEmail(email);
        const oneTimeCode = randomBytes(32).toString("base64url");
        await createMobileOAuthCode({
          codeHash: createHash("sha256").update(oneTimeCode).digest("hex"),
          sessionToken,
          userJson: JSON.stringify({
            id: savedUser?.id ?? null,
            openId,
            name: googleUser.name || email,
            email,
            loginMethod: "google",
            lastSignedIn: new Date().toISOString(),
          }),
          expiresAt: new Date(Date.now() + 3 * 60 * 1000),
        });
        return res.redirect(`manusschoolclassadmin:///oauth/callback?code=${encodeURIComponent(oneTimeCode)}`);
      }

      res.cookie(COOKIE_NAME, sessionToken, { ...getSessionCookieOptions(req), maxAge: ONE_YEAR_MS });
      return res.redirect("/");
    } catch (error) {
      console.error("[Google OAuth] Login failed:", error instanceof Error ? error.message : "Unknown error");
      return res.status(500).send("Google login failed. Please try again.");
    }
  });
  
  app.post("/api/auth/google/mobile/exchange", async (req: Request, res: Response) => {
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!/^[A-Za-z0-9_-]{40,100}$/.test(code)) {
      return res.status(400).json({ error: "A valid one-time Google login code is required" });
    }
    try {
      const consumed = await consumeMobileOAuthCode(
        createHash("sha256").update(code).digest("hex"),
      );
      if (!consumed) {
        return res.status(401).json({ error: "Google login code has expired or was already used" });
      }
      return res.json({ sessionToken: consumed.sessionToken, user: JSON.parse(consumed.userJson) });
    } catch (error) {
      console.error("[Google OAuth] Mobile code exchange failed:", error instanceof Error ? error.message : "Unknown error");
      return res.status(500).json({ error: "Could not complete mobile Google login" });
    }
  });

}
