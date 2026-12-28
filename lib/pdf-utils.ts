/**
 * Convert PDF bytes to base64 without exceeding the JavaScript argument limit
 * when a larger PDF is split into chunks.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return globalThis.btoa(binary);
}


export function createPdfBlob(bytes: Uint8Array): Blob {
  if (bytes.length < 500) throw new Error("PDF output is too small to contain a complete bill.");
  const header = new TextDecoder().decode(bytes.subarray(0, 5));
  const tail = new TextDecoder().decode(bytes.subarray(Math.max(0, bytes.length - 1024)));
  if (header !== "%PDF-" || !tail.includes("%%EOF")) {
    throw new Error("Could not create a valid PDF. Please try again.");
  }
  // Copy the exact view: a typed array may be a slice of a larger backing buffer.
  const exactBytes = bytes.slice();
  return new Blob([exactBytes.buffer as ArrayBuffer], { type: "application/pdf" });
}
