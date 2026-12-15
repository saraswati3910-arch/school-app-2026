import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

import type { ClassLedgerExport, StudentLedgerExport } from "@/lib/exam-export-builders";

function safeFilePart(value: string) {
  return value.replace(/[^a-zA-Z0-9-]/g, "-").replace(/-+/g, "-");
}

function base64ToBytes(base64: string) {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function deliverBrowserBlob(blob: Blob, fileName: string, pdfWindow?: Window | null) {
  const url = URL.createObjectURL(blob);
  if (pdfWindow && !pdfWindow.closed) {
    pdfWindow.document.title = fileName;
    pdfWindow.location.href = url;
  } else {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.target = "_blank";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  // Mobile browsers need time to consume the PDF/download URL before it is revoked.
  window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
}

export async function exportStudentLedgerExcel(report: StudentLedgerExport) {
  const { buildStudentLedgerExcelBase64 } = await import("@/lib/exam-export-builders");
  const fileName = `marks-ledger-class-${report.student.classNumber}-${safeFilePart(report.student.fullName)}-${safeFilePart(report.term)}.xlsx`;
  const base64 = buildStudentLedgerExcelBase64(report);
  const mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  if (Platform.OS === "web") {
    deliverBrowserBlob(new Blob([base64ToBytes(base64)], { type: mimeType }), fileName);
    return;
  }

  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Excel sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share student marks ledger", mimeType });
}

export async function exportClassLedgerExcel(report: ClassLedgerExport) {
  const { buildClassLedgerExcelHtml } = await import("@/lib/exam-export-builders");
  const fileName = `class-${report.classNumber}-${safeFilePart(report.term)}-marks-ledger.xls`;
  const html = buildClassLedgerExcelHtml(report);
  const mimeType = "application/vnd.ms-excel";

  if (Platform.OS === "web") {
    deliverBrowserBlob(new Blob([html], { type: `${mimeType};charset=utf-8` }), fileName);
    return;
  }

  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, html, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Excel sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share class marks ledger", mimeType });
}

export async function exportStudentReportCardPdf(report: StudentLedgerExport) {
  const pdfWindow = Platform.OS === "web" ? window.open("", "_blank") : null;
  const { buildStudentReportCardPdfBase64 } = await import("@/lib/exam-report-card-builders");
  const fileName = `report-card-class-${report.student.classNumber}-${safeFilePart(report.student.fullName)}-${safeFilePart(report.term)}.pdf`;
  const base64 = await buildStudentReportCardPdfBase64(report);
  const mimeType = "application/pdf";

  if (Platform.OS === "web") {
    deliverBrowserBlob(new Blob([base64ToBytes(base64)], { type: mimeType }), fileName, pdfWindow);
    return;
  }

  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("PDF sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share student report card", mimeType });
}


export async function exportStudentFinalGpaPdf(report: StudentLedgerExport) {
  if (report.term !== "Yearly") throw new Error("Print with Internal Marks is available for the Yearly Final Exam only.");
  const pdfWindow = Platform.OS === "web" ? window.open("", "_blank") : null;
  const { buildFinalGpaOnlyPdfBase64 } = await import("@/lib/exam-report-card-builders");
  const fileName = `final-gpa-with-internal-class-${report.student.classNumber}-${safeFilePart(report.student.fullName)}.pdf`;
  const base64 = await buildFinalGpaOnlyPdfBase64(report);
  const mimeType = "application/pdf";

  if (Platform.OS === "web") {
    deliverBrowserBlob(new Blob([base64ToBytes(base64)], { type: mimeType }), fileName, pdfWindow);
    return;
  }

  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("PDF sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share final GPA report with internal evaluation", mimeType });
}


export async function exportClassMarksheetsPdf(reports: StudentLedgerExport[]) {
  if (!reports.length) throw new Error("No student marksheets are available for this class.");
  const pdfWindow = Platform.OS === "web" ? window.open("", "_blank") : null;
  const { PDFDocument } = await import("pdf-lib");
  const merged = await PDFDocument.create();
  const { buildStudentReportCardPdfBase64 } = await import("@/lib/exam-report-card-builders");
  for (const report of reports) {
    const base64 = await buildStudentReportCardPdfBase64(report);
    const source = await PDFDocument.load(base64ToBytes(base64));
    const pages = await merged.copyPages(source, source.getPageIndices());
    pages.forEach((page) => merged.addPage(page));
  }
  const bytes = await merged.save();
  const fileName = `class-${reports[0].student.classNumber}-${safeFilePart(reports[0].term)}-marksheets.pdf`;
  if (Platform.OS === "web") {
    deliverBrowserBlob(new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }), fileName, pdfWindow);
    return;
  }
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  const binary = String.fromCharCode(...bytes); const base64 = globalThis.btoa(binary);
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("PDF sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share class marksheets", mimeType: "application/pdf" });
}


export async function exportStudentInternalEvaluationPdf(report: StudentLedgerExport) {
  if (report.student.classNumber < 6 || report.student.classNumber > 10) throw new Error("Internal evaluation sheets are available for Classes 6–10.");
  const pdfWindow = Platform.OS === "web" ? window.open("", "_blank") : null;
  const { buildInternalEvaluationSheetPdfBase64 } = await import("@/lib/exam-report-card-builders");
  const fileName = `internal-evaluation-class-${report.student.classNumber}-${safeFilePart(report.student.fullName)}-${safeFilePart(report.term)}.pdf`;
  const base64 = await buildInternalEvaluationSheetPdfBase64(report);
  const mimeType = "application/pdf";
  if (Platform.OS === "web") {
    deliverBrowserBlob(new Blob([base64ToBytes(base64)], { type: mimeType }), fileName, pdfWindow);
    return;
  }
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("PDF sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share internal evaluation average sheet", mimeType });
}
