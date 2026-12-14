import { randomBytes } from "node:crypto";
import type { Express, Request, Response } from "express";
import axios from "axios";
import { ENV } from "./env";
import { getUserByEmail, upsertUser, getOrBootstrapSchoolWorkspaceAccess } from "../db";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";
import { COOKIE_NAME, ONE_YEAR_MS } from "../../shared/const.js";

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
  app.get("/api/auth/google", (_req: Request, res: Response) => {
    if (!ENV.googleClientId || !ENV.googleClientSecret) {
      return res.status(500).send("Google OAuth is not configured");
    }

    const state = randomBytes(24).toString("hex");
    res.cookie("google_oauth_state", state, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      maxAge: 10 * 60 * 1000,
      path: "/",
    });

    const params = new URLSearchParams({
      client_id: ENV.googleClientId,
      redirect_uri: "https://school-app-2026.onrender.com/api/auth/google/callback",
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account",
    });

    return res.redirect(
      `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
    );
  });

  app.get("/api/auth/google/callback", async (req: Request, res: Response) => {
    try {
      const code = String(req.query.code || "");
      const state = String(req.query.state || "");
      const savedState = readCookie(req, "google_oauth_state");

      res.clearCookie("google_oauth_state", {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        path: "/",
      });

      if (!code || !state || !savedState || state !== savedState) {
        console.warn("[Google OAuth] State verification failed", {
          hasCode: Boolean(code),
          hasState: Boolean(state),
          hasStateCookie: Boolean(savedState),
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

      res.cookie(COOKIE_NAME, sessionToken, getSessionCookieOptions(req));
      return res.redirect("/");
    } catch (error) {
      console.error("Google login failed:", error);
      return res.status(500).send("Google login failed. Please try again.");
    }
  });
}
