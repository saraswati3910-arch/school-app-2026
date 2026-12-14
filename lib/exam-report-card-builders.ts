import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import type { StudentLedgerExport } from "@/lib/exam-export-builders";
import { calculateSubjectGrade, calculateWeightedExamResult, getWeightedSubjectMark } from "./school-data";
import { SCHOOL_LOGO_JPEG_BASE64 } from "./school-logo-base64";

function printable(value: string) {
  const englishLabel = value.split("(")[0].trim();
  const ascii = englishLabel.replace(/[^\x20-\x7E]/g, "").trim();
  return ascii || "—";
}

function base64ToBytes(value: string) {
  const binary = globalThis.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function embedSignature(document: PDFDocument, url: string | undefined) {
  if (!url) return undefined;
  try {
    const response = await fetch(url);
    if (!response.ok) return undefined;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("png") || url.toLowerCase().includes(".png")) return document.embedPng(bytes);
    if (contentType.includes("jpeg") || contentType.includes("jpg") || /\.(jpe?g)(\?|$)/i.test(url)) return document.embedJpg(bytes);
  } catch {
    // A signature is optional; leave the signature line blank when the image cannot be fetched.
  }
  return undefined;
}

async function embedSchoolLogo(document: PDFDocument, url: string | undefined) {
  if (url && !url.startsWith("/")) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        const contentType = response.headers.get("content-type") ?? "";
        if (contentType.includes("png") || url.toLowerCase().includes(".png")) return document.embedPng(bytes);
        if (contentType.includes("jpeg") || contentType.includes("jpg") || /\.(jpe?g)(\?|$)/i.test(url)) return document.embedJpg(bytes);
      }
    } catch {
      // Fall back to the bundled school logo when the configured image is offline.
    }
  }
  return document.embedJpg(base64ToBytes(SCHOOL_LOGO_JPEG_BASE64));
}

export async function buildStudentReportCardPdfBase64(report: StudentLedgerExport) {
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const logo = await embedSchoolLogo(document, report.schoolMetadata?.logoUrl);
  const principalSignature = await embedSignature(document, report.schoolMetadata?.principalSignatureUrl);
  const classTeacherSignature = await embedSignature(document, report.schoolMetadata?.classTeacherSignatureUrl);
  const achievementPathway = report.student.classNumber >= 1 && report.student.classNumber <= 5;
  const metadata = report.schoolMetadata;
  const pageWidth = 595;
  const pageHeight = 842;
  const margin = 38;
  let page = document.addPage([pageWidth, pageHeight]);
  let cursor = 784;

  const text = (value: string, x: number, y: number, size: number, isBold = false, color: [number, number, number] = [0.06, 0.16, 0.26]) => {
    page.drawText(printable(value).slice(0, 84), { x, y, size, font: isBold ? bold : regular, color: rgb(...color) });
  };
  const divider = (y: number) => page.drawLine({ start: { x: margin, y }, end: { x: pageWidth - margin, y }, thickness: 0.75, color: rgb(0.82, 0.87, 0.94) });
  const header = (continued = false) => {
    page.drawImage(logo, { x: margin, y: cursor - 5, width: 46, height: 46 });
    text(report.schoolName, margin + 58, cursor + 2, 16, true, [0.11, 0.31, 0.85]);
    text(report.schoolAddress, margin + 58, cursor - 17, 9, false, [0.29, 0.40, 0.51]);
    text(`Academic year: ${metadata?.academicYear ?? "—"} · Exam date: ${metadata?.examinationDate ?? "—"}`, margin + 58, cursor - 30, 8, false, [0.29, 0.40, 0.51]);
    if (continued) text(`Marksheet continued · ${report.student.fullName}`, margin + 58, cursor - 32, 8, false, [0.29, 0.40, 0.51]);
  };
  const tableHeader = () => {
    page.drawRectangle({ x: margin, y: cursor - 22, width: pageWidth - margin * 2, height: 24, color: rgb(0.06, 0.16, 0.26) });
    text("Subject", margin + 8, cursor - 15, 8, true, [1, 1, 1]);
    text("Full", 306, cursor - 15, 8, true, [1, 1, 1]);
    text("Pass", 346, cursor - 15, 8, true, [1, 1, 1]);
    text("Obt.", 386, cursor - 15, 8, true, [1, 1, 1]);
    text("Grade", 430, cursor - 15, 8, true, [1, 1, 1]);
    text("GP", 474, cursor - 15, 8, true, [1, 1, 1]);
    text("Status", 505, cursor - 15, 8, true, [1, 1, 1]);
    cursor -= 31;
  };
  const nextPage = () => {
    page = document.addPage([pageWidth, pageHeight]);
    cursor = 784;
    header(true);
    cursor -= 54;
    tableHeader();
  };

  header();
  page.drawRectangle({ x: margin, y: cursor - 69, width: pageWidth - margin * 2, height: 31, color: rgb(0.06, 0.16, 0.26) });
  text(achievementPathway ? "STUDENT ACHIEVEMENT REPORT" : "PRINT MARKSHEET / GPA SHEET", margin + 11, cursor - 58, 13, true, [1, 1, 1]);
  text(report.term, pageWidth - margin - 96, cursor - 57, 10, true, [0.85, 0.91, 1]);
  cursor -= 91;

  text("Student", margin, cursor, 10, true, [0.29, 0.40, 0.51]);
  text(report.student.fullName, margin + 68, cursor, 11, true);
  text("Class", 350, cursor, 10, true, [0.29, 0.40, 0.51]);
  text(`Class ${report.student.classNumber}`, 393, cursor, 11, true);
  cursor -= 22;
  text("Guardian", margin, cursor, 10, true, [0.29, 0.40, 0.51]);
  text(report.student.guardianName || "Not entered", margin + 68, cursor, 10);
  text("Phone", 350, cursor, 10, true, [0.29, 0.40, 0.51]);
  text(report.student.guardianPhone || "Not entered", 393, cursor, 10);
  cursor -= 18;
  divider(cursor);
  cursor -= 24;

  if (achievementPathway) {
    page.drawRectangle({ x: margin, y: cursor - 38, width: pageWidth - margin * 2, height: 40, color: rgb(0.95, 0.97, 1) });
    text("CDC continuous assessment · Achievement levels 1–4", margin + 10, cursor - 15, 10, true, [0.11, 0.31, 0.85]);
    text("No GPA is calculated for Classes 1–5 achievement-level reports.", margin + 10, cursor - 30, 8, false, [0.29, 0.40, 0.51]);
    cursor -= 57;
    if (report.assessmentRecords?.length) {
      report.assessmentRecords.forEach((record, index) => {
        if (cursor < 90) nextPage();
        text(`${index + 1}. ${record.area}`, margin + 8, cursor, 9, true);
        text(`Level ${record.rating}`, 300, cursor, 9, true);
        text(record.grade, 380, cursor, 8);
        text(record.assessedDate, 455, cursor, 8);
        divider(cursor - 8);
        cursor -= 22;
      });
    } else {
      text("No continuous-assessment ratings entered yet.", margin + 8, cursor, 9, false, [0.71, 0.33, 0.04]);
      cursor -= 22;
    }
  } else {
    tableHeader();
    report.subjects.forEach((subject, index) => {
      if (cursor < 116) nextPage();
      const obtained = report.student.classNumber >= 6 ? getWeightedSubjectMark(subject, report.student.classNumber, report.record) : report.marks[subject.id];
      const entered = Number.isFinite(obtained);
      const subjectResult = calculateSubjectGrade(subject, obtained);
      text(`${index + 1}. ${subject.name}`, margin + 8, cursor - 2, 9);
      text(String(subject.fullMarks), 306, cursor - 2, 9);
      text(String(subject.passMarks), 346, cursor - 2, 9);
      text(entered ? String(obtained) : "—", 386, cursor - 2, 9, entered);
      text(subjectResult.grade, 430, cursor - 2, 9, entered);
      text(subjectResult.gradePoint === null ? "—" : subjectResult.gradePoint.toFixed(1), 474, cursor - 2, 9, entered);
      text(!entered ? "Pending" : subjectResult.passed ? "Pass" : "Review", 505, cursor - 2, 8, entered, !entered ? [0.71, 0.33, 0.04] : subjectResult.passed ? [0.08, 0.5, 0.24] : [0.73, 0.11, 0.11]);
      divider(cursor - 9);
      cursor -= 25;
    });
  }

  if (cursor < 170) nextPage();
  cursor -= 5;
  page.drawRectangle({ x: margin, y: cursor - 76, width: pageWidth - margin * 2, height: 78, color: rgb(0.95, 0.97, 1) });
  text("Result summary", margin + 10, cursor - 13, 11, true, [0.11, 0.31, 0.85]);
  if (achievementPathway) {
    text(`Achievement records: ${report.assessmentRecords?.length ?? 0}`, margin + 10, cursor - 34, 10, true);
    text("GPA: Not applicable", 250, cursor - 34, 10, true);
    text("Status: Continuous assessment", margin + 10, cursor - 53, 10, true, [0.08, 0.5, 0.24]);
  } else {
    const total = report.result.enteredSubjects ? `${report.result.obtainedMarks}/${report.result.fullMarks}` : "Not calculated";
    text(`Total: ${total}`, margin + 10, cursor - 34, 10, true);
    text(`Percentage: ${report.result.percentage === null ? "—" : `${report.result.percentage}%`}`, 205, cursor - 34, 10, true);
    text(`Grade: ${report.result.grade}`, 365, cursor - 34, 10, true);
    text(`GPA: ${report.result.gpa === null ? "—" : report.result.gpa.toFixed(2)}`, 460, cursor - 34, 10, true);
    const status = report.result.enteredSubjects === report.subjects.length ? (report.result.passed ? "PASS" : "REVIEW REQUIRED") : "INCOMPLETE · COMPONENTS PENDING";
    text(`Result: ${status}`, margin + 10, cursor - 55, 9, true, status === "PASS" ? [0.08, 0.5, 0.24] : [0.71, 0.33, 0.04]);
    text(report.student.classNumber <= 8 ? "Pathway: 50% internal + 50% external; missing components remain pending." : "Pathway: 25% internal + 75% final exam; missing components remain pending.", margin + 10, cursor - 70, 7, false, [0.29, 0.40, 0.51]);
    text(`Principal: ${metadata?.principalName ?? ""} · Class teacher: ${metadata?.classTeacherName ?? ""}`, margin + 10, cursor - 83, 7, false, [0.29, 0.40, 0.51]);
  }
  cursor -= 112;
  divider(cursor);
  text("Class Teacher", margin, cursor - 25, 10, true, [0.29, 0.40, 0.51]);
  text("Parent / Guardian", 236, cursor - 25, 10, true, [0.29, 0.40, 0.51]);
  text("Principal", 448, cursor - 25, 10, true, [0.29, 0.40, 0.51]);
  if (classTeacherSignature) page.drawImage(classTeacherSignature, { x: margin, y: cursor - 18, width: 105, height: 28 });
  if (principalSignature) page.drawImage(principalSignature, { x: 448, y: cursor - 18, width: 105, height: 28 });
  text("Signature", margin, cursor - 40, 8, false, [0.38, 0.45, 0.55]);
  text("Signature", 236, cursor - 40, 8, false, [0.38, 0.45, 0.55]);
  text("Signature", 448, cursor - 40, 8, false, [0.38, 0.45, 0.55]);
  text("Generated from the Shree Saraswati Secondary School academic register", margin, 28, 8, false, [0.38, 0.45, 0.55]);

  return document.saveAsBase64();
}
