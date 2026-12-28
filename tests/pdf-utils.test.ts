import { describe, expect, it } from "vitest";
import { bytesToBase64 } from "../lib/pdf-utils";

describe("PDF byte utilities", () => {
  it("encodes binary PDF bytes without corrupting high-byte values", () => {
    const bytes = Uint8Array.from([0, 1, 2, 127, 128, 200, 254, 255]);
    expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
  });

  it("encodes larger PDFs in chunks without losing bytes", () => {
    const bytes = Uint8Array.from({ length: 100_000 }, (_, index) => index % 256);
    expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
  });

  it("encodes an empty PDF buffer as an empty string", () => {
    expect(bytesToBase64(new Uint8Array())).toBe("");
  });
});
