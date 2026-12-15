import { createHmac } from "node:crypto";
import { ENV } from "./_core/env";
import * as db from "./db";

function normalizeKey(relKey: string): string {
  const key = relKey.replace(/^\/+/, "");
  if (!key || key.length > 512 || key.split("/").some((part) => part === "." || part === "..")) throw new Error("Invalid storage key");
  return key;
}

function appendHashSuffix(relKey: string): string {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

export async function storagePut(relKey: string, data: Buffer | Uint8Array | string, contentType = "application/octet-stream"): Promise<{ key: string; url: string }> {
  const key = appendHashSuffix(normalizeKey(relKey));
  const bytes = typeof data === "string" ? Buffer.from(data) : Buffer.from(data);
  if (!bytes.length || bytes.length > 2_500_000) throw new Error("File must be between 1 byte and 2.5 MB");
  const safeContentType = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(contentType) ? contentType : "application/octet-stream";
  await db.createSchoolFileBlob({ storageKey: key, contentBase64: bytes.toString("base64"), contentType: safeContentType });
  return { key, url: await storageGetSignedUrl(key) };
}

export async function storageGet(relKey: string): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  return { key, url: await storageGetSignedUrl(key) };
}

export async function storageGetSignedUrl(relKey: string): Promise<string> {
  const key = normalizeKey(relKey);
  if (!ENV.cookieSecret) throw new Error("File URL signing is not configured");
  const expiresAt = Math.floor(Date.now() / 1000) + 10 * 60;
  const signature = createHmac("sha256", ENV.cookieSecret).update(`${key}.${expiresAt}`).digest("base64url");
  const params = new URLSearchParams({ key, expires: String(expiresAt), signature });
  return `/api/school-files?${params.toString()}`;
}
