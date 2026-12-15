import { createHmac, timingSafeEqual } from "node:crypto";
import type { Express } from "express";
import { ENV } from "./env";
import * as db from "../db";

function validFileSignature(key: string, expiresAt: number, supplied: string): boolean {
  if (!ENV.cookieSecret || !Number.isSafeInteger(expiresAt)) return false;
  const now = Math.floor(Date.now() / 1000);
  if (expiresAt <= now || expiresAt > now + 11 * 60) return false;
  const expected = createHmac("sha256", ENV.cookieSecret).update(`${key}.${expiresAt}`).digest();
  const actual = Buffer.from(supplied, "base64url");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function registerStorageProxy(app: Express) {
  app.get("/api/school-files", async (req, res) => {
    const key = typeof req.query.key === "string" ? req.query.key : "";
    const expiresAt = Number(req.query.expires);
    const signature = typeof req.query.signature === "string" ? req.query.signature : "";
    if (!key || key.length > 512 || !validFileSignature(key, expiresAt, signature)) {
      res.status(403).send("File link is invalid or has expired");
      return;
    }
    try {
      const stored = await db.getSchoolFileBlob(key);
      if (stored) {
        const bytes = Buffer.from(stored.contentBase64, "base64");
        if (!bytes.length) return res.status(404).send("File is empty");
        res.set({
          "Content-Type": stored.contentType,
          "Content-Disposition": "inline",
          "Cache-Control": "private, max-age=60",
          "X-Content-Type-Options": "nosniff",
        });
        return res.status(200).send(bytes);
      }
      // Preserve older Forge URLs if the provider is configured in a future deployment.
      if (ENV.forgeApiUrl && ENV.forgeApiKey) {
        const forgeUrl = new URL("v1/storage/presign/get", ENV.forgeApiUrl.replace(/\/+$/, "") + "/");
        forgeUrl.searchParams.set("path", key);
        const forgeResp = await fetch(forgeUrl, { headers: { Authorization: `Bearer ${ENV.forgeApiKey}` } });
        if (forgeResp.ok) {
          const payload = (await forgeResp.json()) as { url?: string };
          if (payload.url) {
            res.set("Cache-Control", "no-store");
            return res.redirect(307, payload.url);
          }
        }
      }
      return res.status(404).send("File not found");
    } catch (error) {
      console.error("[StorageProxy] file read failed:", error);
      return res.status(502).send("File storage error");
    }
  });

  app.get("/manus-storage/*", async (req, res) => {
    const key = (req.params as Record<string, string>)[0];
    if (!key) return res.status(400).send("Missing storage key");
    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) return res.status(404).send("Legacy storage provider is not configured");
    try {
      const forgeUrl = new URL("v1/storage/presign/get", ENV.forgeApiUrl.replace(/\/+$/, "") + "/");
      forgeUrl.searchParams.set("path", key);
      const forgeResp = await fetch(forgeUrl, { headers: { Authorization: `Bearer ${ENV.forgeApiKey}` } });
      if (!forgeResp.ok) return res.status(502).send("Storage backend error");
      const payload = (await forgeResp.json()) as { url?: string };
      if (!payload.url) return res.status(502).send("Empty signed URL from backend");
      res.set("Cache-Control", "no-store");
      return res.redirect(307, payload.url);
    } catch (error) {
      console.error("[StorageProxy] legacy file fetch failed:", error);
      return res.status(502).send("Storage proxy error");
    }
  });
}
