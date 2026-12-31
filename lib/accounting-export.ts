import * as FileSystem from "expo-file-system/legacy";
import { Asset } from "expo-asset";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import { NotoSansDevanagari_400Regular } from "@expo-google-fonts/noto-sans-devanagari/400Regular";
import { NotoSansDevanagari_700Bold } from "@expo-google-fonts/noto-sans-devanagari/700Bold";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { formatCoveredNepaliMonths, type FeeAccountSummary, type FeePayment } from "@/lib/accounting";
import { bytesToBase64, createPdfBlob } from "@/lib/pdf-utils";
import type { SchoolIdentity, Student } from "@/lib/school-data";

type ReceiptFormat = "a4-two-copy" | "thermal";
type ReceiptInput = {
  payment: FeePayment;
  student: Student;
  school: SchoolIdentity;
  summary: FeeAccountSummary;
  format: ReceiptFormat;
  pdfWindow?: Window | null;
};

async function loadFontBytes(assetModule: number): Promise<Uint8Array> {
  const asset = Asset.fromModule(assetModule);
  await asset.downloadAsync();
  const response = await fetch(asset.localUri ?? asset.uri);
  if (!response.ok) throw new Error("Could not load the Nepali receipt font.");
  return new Uint8Array(await response.arrayBuffer());
}
function money(value: number) {
  return `Rs. ${Math.round(value).toLocaleString("en-IN")}`;
}

type DesktopPdfBridge = {
  openPdf?: (pdfBase64: string, fileName: string) => Promise<{ success: boolean }>;
};

function validatePdfBytes(bytes: Uint8Array, label: string) {
  const header = new TextDecoder().decode(bytes.subarray(0, 5));
  const tail = new TextDecoder().decode(bytes.subarray(Math.max(0, bytes.length - 2048)));
  if (bytes.length < 500 || header !== "%PDF-" || !tail.includes("%%EOF")) {
    throw new Error(`${label} PDF is incomplete or unreadable. No print file was opened.`);
  }
}

function openBrowserPdfTab(): Window | null {
  const tab = window.open("", "_blank");
  if (tab && !tab.closed) {
    tab.document.open();
    tab.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>बिल तयार हुँदैछ</title><style>body{font:16px Arial,sans-serif;padding:32px;color:#172b3a}main{max-width:520px;margin:40px auto;padding:24px;background:#f3f6fa;border-radius:12px}p{line-height:1.6}</style></head><body><main><h2>बिल तयार हुँदैछ…</h2><p>कृपया यो ट्याब बन्द नगर्नुहोस्। PDF तयार भएपछि यहीँ खुल्नेछ।</p></main></body></html>`);
    tab.document.close();
  }
  return tab;
}

function showBrowserPdfError(pdfWindow: Window | null, error: unknown) {
  if (!pdfWindow || pdfWindow.closed) return;
  const message = error instanceof Error ? error.message : "An unexpected error occurred while preparing the PDF.";
  try {
    pdfWindow.document.open();
    pdfWindow.document.write(`<!doctype html><html lang="ne"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>बिल बनाउन समस्या</title><style>body{font:16px Arial,sans-serif;padding:24px;color:#172b3a;background:#f8fafc}main{max-width:620px;margin:36px auto;padding:24px;background:white;border:1px solid #fecaca;border-radius:12px}h2{color:#b91c1c}p{line-height:1.6;overflow-wrap:anywhere}</style></head><body><main><h2>बिल तयार हुन सकेन</h2><p>PDF बनाउँदा समस्या आयो। कृपया यो सन्देश स्कूलको प्राविधिक सहयोगमा पठाउनुहोस्।</p><p><strong>त्रुटि:</strong> <span id="error"></span></p><button onclick="window.close()">बन्द गर्नुहोस्</button></main><script>document.getElementById("error").textContent=${JSON.stringify(message)};</script></body></html>`);
    pdfWindow.document.close();
  } catch {
    // Keep the original error for the calling screen if the browser blocks the error page.
  }
}

function deliverBrowserBlob(blob: Blob, fileName: string, pdfWindow?: Window | null) {
  if (blob.size < 500 || blob.type !== "application/pdf") {
    throw new Error("PDF was generated without readable bill content. Please try again.");
  }

  const url = URL.createObjectURL(blob);
  if (pdfWindow && !pdfWindow.closed) {
    // Navigate the reserved tab directly to the PDF. Avoid document.write-based
    // intermediate viewers, which can remain blank in mobile browsers.
    pdfWindow.location.href = url;
  } else {
    // If popups are blocked, download the PDF in the current tab instead.
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  // Keep the object URL alive while the browser PDF viewer loads it.
  window.setTimeout(() => URL.revokeObjectURL(url), 30 * 60 * 1000);
}

export async function exportFeeReceipt(input: ReceiptInput) {
  // Use the same native Windows PDF bridge as custom bills. Without this,
  // fee receipts fall through to a browser Blob URL inside the desktop shell.
  const desktopBridge = Platform.OS === "web"
    ? (window as Window & { schoolDesktop?: DesktopPdfBridge }).schoolDesktop
    : undefined;
  const pdfWindow = Platform.OS === "web"
    ? input.pdfWindow !== undefined
      ? input.pdfWindow
      : desktopBridge?.openPdf
        ? null
        : openBrowserPdfTab()
    : null;
  try {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [regularBytes, boldBytes] = await Promise.all([loadFontBytes(NotoSansDevanagari_400Regular), loadFontBytes(NotoSansDevanagari_700Bold)]);
  const regular = await pdf.embedFont(regularBytes, { subset: true });
  const bold = await pdf.embedFont(boldBytes, { subset: true });
  const navy = rgb(0.06, 0.16, 0.27);
  const muted = rgb(0.30, 0.38, 0.47);
  const line = rgb(0.78, 0.82, 0.87);
  const amountRows = [
    ["Class fee charges", money(input.summary.baseCharges)],
    ["Additional charges", money(input.summary.additionalCharges)],
    ["Discounts", `- ${money(input.summary.discounts)}`],
    ["Total fees due", money(input.summary.totalDue)],
    ["Paid before this receipt", money(Math.max(0, input.summary.paid - input.payment.amount))],
    ["Current payment", money(input.payment.amount)],
    ["Total paid", money(input.summary.paid)],
    ["Balance remaining", money(input.summary.balance)],
  ];
  const drawCopy = (page: any, top: number, height: number, copyLabel: string) => {
    const narrow = page.getWidth() < 300;
    const left = narrow ? 14 : 38;
    const width = page.getWidth() - left * 2;
    const text = (value: string, x: number, y: number, size = narrow ? 7 : 9, font = regular, color = navy) => {
      page.drawText(value, { x, y, size, font, color, maxWidth: width });
    };
    const rule = (y: number) => page.drawLine({ start: { x: left, y }, end: { x: left + width, y }, thickness: 0.7, color: line });
    page.drawRectangle({ x: left, y: top - height, width, height, borderColor: line, borderWidth: 1, color: rgb(1, 1, 1) });
    text(copyLabel.toUpperCase(), left + width - (narrow ? 84 : 92), top - 18, narrow ? 6 : 8, bold, muted);
    text(input.school.name || "Shree Saraswati Secondary School", left + 10, top - 31, narrow ? 8 : 14, bold);
    text(input.school.address || "Kanakai-2, Jamunabari, Jhapa", left + 10, top - 45, narrow ? 6 : 8, regular, muted);
    rule(top - 55);
    text("FEE PAYMENT RECEIPT", left + 10, top - 70, narrow ? 7 : 10, bold);
    if (narrow) {
      text(`Receipt No: ${input.payment.receiptNumber}`, left + 10, top - 86, 7, bold);
      text(`Date: ${new Date(input.payment.paidAt).toLocaleDateString("en-GB")}`, left + 10, top - 99, 7);
      text(`Student: ${input.student.fullName || "Not provided"}`, left + 10, top - 114, 7, bold);
      text(`Class: ${input.student.classNumber < 0 ? (input.student.classNumber === -2 ? "Nursery" : "KG") : input.student.classNumber}`, left + 10, top - 127, 7);
      text(`Guardian: ${input.student.guardianName || "Not listed"}`, left + 10, top - 140, 7);
      text(`Academic year: ${input.payment.academicYear}`, left + 10, top - 153, 7);
      rule(top - 162);
    } else {
      text(`Receipt No: ${input.payment.receiptNumber}`, left + 10, top - 86, 9, bold);
      text(`Date: ${new Date(input.payment.paidAt).toLocaleDateString("en-GB")}`, left + width - 145, top - 86, 9, regular);
      text(`Name: ${input.student.guardianName || input.student.parentNames || "Not provided"}`, left + 10, top - 105, 9, bold);
      text(`Class: ${input.student.classNumber < 0 ? (input.student.classNumber === -2 ? "Nursery" : "KG") : input.student.classNumber}`, left + width - 145, top - 105, 9);
      text(`Guardian: ${input.student.guardianName || "Not listed"}`, left + 10, top - 121, 9);
      text(`Academic year: ${input.payment.academicYear}`, left + width - 145, top - 121, 9);
      rule(top - 132);
    }
    let y = top - (narrow ? 181 : 151);
    for (const [label, value] of amountRows) {
      text(label, left + 10, y, narrow ? 7 : 9, label === "Current payment" ? bold : regular);
      page.drawText(value, { x: left + width - (narrow ? 78 : 125), y, size: narrow ? 7 : 9, font: label === "Current payment" ? bold : regular, color: navy });
      y -= narrow ? 13 : 15;
    }
    rule(y + 5);
    text(`Payment mode: ${input.payment.method.toUpperCase()}`, left + 10, y - 10, narrow ? 7 : 9, bold);
    text(`Months covered: ${formatCoveredNepaliMonths(input.payment.coveredMonths)}`, left + 10, y - (narrow ? 22 : 25), narrow ? 5 : 8, regular, muted);
    if (input.payment.note) text(`Note: ${input.payment.note}`, left + 10, y - (narrow ? 35 : 40), narrow ? 5 : 8, regular, muted);
    const signY = top - height + (narrow ? 22 : 28);
    page.drawLine({ start: { x: left + width - (narrow ? 125 : 175), y: signY + 18 }, end: { x: left + width - 8, y: signY + 18 }, thickness: 0.8, color: navy });
    text("Received by / Authorized signature", left + width - (narrow ? 125 : 175), signY + 5, narrow ? 5 : 7, regular, muted);
    text("Thank you", left + 10, signY + 5, narrow ? 6 : 8, bold, muted);
  };

  if (input.format === "a4-two-copy") {
    const page = pdf.addPage([595.28, 841.89]);
    drawCopy(page, 820, 370, "School Copy");
    page.drawLine({ start: { x: 28, y: 421 }, end: { x: 567, y: 421 }, thickness: 0.7, color: line, dashArray: [4, 4] });
    drawCopy(page, 405, 370, "Guardian Copy");
  } else {
    const page = pdf.addPage([226.77, 430]);
    drawCopy(page, 414, 396, "Guardian Copy");
  }

  const bytes = await pdf.save();
  const fileName = `fee-${input.payment.receiptNumber}-${input.format}.pdf`;
  validatePdfBytes(bytes, "Fee receipt");
  if (Platform.OS === "web") {
    if (desktopBridge?.openPdf) {
      const result = await desktopBridge.openPdf(bytesToBase64(bytes), fileName);
      if (!result?.success) throw new Error("Windows could not open the generated fee receipt PDF.");
      return;
    }
    deliverBrowserBlob(createPdfBlob(bytes), fileName, pdfWindow);
    return;
  }
  const base64 = bytesToBase64(bytes);
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("PDF sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Print or share fee receipt", mimeType: "application/pdf" });
  } catch (error) {
    showBrowserPdfError(pdfWindow, error);
    throw error;
  }
}


export type CustomBillLine = { title: string; amount: number };
export type CustomBillInput = {
  title: string;
  recipientName: string;
  billNumber?: string;
  date?: string;
  academicYear?: string;
  lines: CustomBillLine[];
  note?: string;
  school: SchoolIdentity;
  pdfWindow?: Window | null;
};

export async function exportCustomBill(input: CustomBillInput) {
  // The Windows desktop wrapper opens generated PDFs through a native IPC bridge.
  // This avoids relying on popup permissions while the fonts and PDF are loading.
  const desktopBridge = Platform.OS === "web"
    ? (window as Window & { schoolDesktop?: DesktopPdfBridge }).schoolDesktop
    : undefined;
  // The Accounting screen reserves this tab inside the original click handler,
  // before any lazy import or PDF work. Keep a fallback for other callers.
  const pdfWindow = input.pdfWindow !== undefined
    ? input.pdfWindow
    : Platform.OS === "web" && !desktopBridge?.openPdf
      ? openBrowserPdfTab()
      : null;
  try {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [regularBytes, boldBytes] = await Promise.all([loadFontBytes(NotoSansDevanagari_400Regular), loadFontBytes(NotoSansDevanagari_700Bold)]);
  const regular = await pdf.embedFont(regularBytes, { subset: true });
  const bold = await pdf.embedFont(boldBytes, { subset: true });
  const navy = rgb(0.06, 0.16, 0.27);
  const muted = rgb(0.30, 0.38, 0.47);
  const line = rgb(0.78, 0.82, 0.87);
  const total = input.lines.reduce((sum, item) => sum + item.amount, 0);
  const page = pdf.addPage([595.28, 841.89]);
  const drawCopy = (top: number, copyLabel: string) => {
    const left = 38;
    const width = 519;
    const height = 365;
    const text = (value: string, x: number, y: number, size = 9, font = regular, color = navy) =>
      page.drawText(value, { x, y, size, font, color, maxWidth: width - 20 });
    const rule = (y: number) => page.drawLine({ start: { x: left, y }, end: { x: left + width, y }, thickness: 0.7, color: line });
    page.drawRectangle({ x: left, y: top - height, width, height, borderColor: line, borderWidth: 1, color: rgb(1, 1, 1) });
    text(copyLabel.toUpperCase(), left + width - 105, top - 20, 8, bold, muted);
    text(input.school.name || "Shree Saraswati Secondary School", left + 12, top - 36, 14, bold);
    text(input.school.address || "", left + 12, top - 51, 8, regular, muted);
    rule(top - 62);
    text(input.title.trim() || "BILL / RECEIPT", left + 12, top - 82, 12, bold);
    text(`Bill No: ${input.billNumber || "____________"}`, left + 12, top - 103, 9, bold);
    text(`Date: ${input.date || new Date().toLocaleDateString("en-GB")}`, left + width - 150, top - 103, 9);
    text(`Name: ${input.recipientName || "____________________________"}`, left + 12, top - 124, 10, bold);
    if (input.academicYear) text(`Academic year: ${input.academicYear}`, left + width - 150, top - 124, 8, regular, muted);
    rule(top - 137);
    let y = top - 158;
    text("Description / शीर्षक", left + 12, y, 9, bold);
    page.drawText("Amount (Rs.)", { x: left + width - 112, y, size: 9, font: bold, color: navy });
    y -= 12;
    rule(y);
    y -= 19;
    input.lines.slice(0, 8).forEach((item, index) => {
      text(`${index + 1}. ${item.title}`, left + 12, y, 9);
      page.drawText(Math.round(item.amount).toLocaleString("en-IN"), { x: left + width - 112, y, size: 9, font: regular, color: navy });
      y -= 22;
    });
    rule(y + 8);
    text("Total", left + 12, y - 12, 10, bold);
    page.drawText(money(total), { x: left + width - 112, y: y - 12, size: 10, font: bold, color: navy });
    if (input.note) text(`Note: ${input.note}`, left + 12, y - 24, 8, regular, muted);
    page.drawLine({ start: { x: left + width - 180, y: top - height + 35 }, end: { x: left + width - 12, y: top - height + 35 }, thickness: 0.8, color: navy });
    text("Received by / Authorized signature", left + width - 180, top - height + 20, 7, regular, muted);
  };
  drawCopy(820, "School Copy");
  page.drawLine({ start: { x: 28, y: 421 }, end: { x: 567, y: 421 }, thickness: 0.7, color: line, dashArray: [4, 4] });
  drawCopy(405, "Guardian Copy");

  const bytes = await pdf.save();
  validatePdfBytes(bytes, "Custom bill");
  const safeTitle = (input.title || "custom-bill").replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 40);
  const fileName = `${safeTitle}-${Date.now()}.pdf`;
  if (Platform.OS === "web") {
    if (desktopBridge?.openPdf) {
      const result = await desktopBridge.openPdf(bytesToBase64(bytes), fileName);
      if (!result?.success) throw new Error("Windows could not open the generated PDF.");
      return;
    }
    deliverBrowserBlob(createPdfBlob(bytes), fileName, pdfWindow);
    return;
  }
  const base64 = bytesToBase64(bytes);
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("PDF sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Print or share custom bill", mimeType: "application/pdf" });
  } catch (error) {
    showBrowserPdfError(pdfWindow, error);
    throw error;
  }
}
