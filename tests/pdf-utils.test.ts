import { describe, expect, it } from "vitest";
import { bytesToBase64, createPdfBlob } from "../lib/pdf-utils";

describe("PDF byte utilities", () => {
  it("encodes binary PDF bytes without corrupting high-byte values", () => {
    const bytes = Uint8Array.from([0, 1, 2, 127, 128, 200, 254, 255]);
    expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
  });

  it("encodes larger PDFs in chunks without losing bytes", () => {
    const bytes = Uint8Array.from({ length: 100_000 }, (_, index) => index % 256);
    expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
  });

  it("creates a valid PDF blob from an exact byte copy", async () => {
    const bytes = new Uint8Array(700);
    bytes.set(new TextEncoder().encode("%PDF-1.7"));
    bytes.set(new TextEncoder().encode("%%EOF"), 695);
    const blob = createPdfBlob(bytes);
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBe(700);
    expect(new TextDecoder().decode(await blob.slice(0, 8).arrayBuffer())).toBe("%PDF-1.7");
  });

  it("rejects malformed or truncated PDF output", () => {
    expect(() => createPdfBlob(new Uint8Array(700))).toThrow(/valid PDF/);
    const bytes = new Uint8Array(700);
    bytes.set(new TextEncoder().encode("%PDF-1.7"));
    expect(() => createPdfBlob(bytes)).toThrow(/valid PDF/);
  });

  it("encodes an empty PDF buffer as an empty string", () => {
    expect(bytesToBase64(new Uint8Array())).toBe("");
  });
});
