import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import type { StudentLedgerExport } from "@/lib/exam-export-builders";
import { calculateFinalExamSubjectGrade, calculateInternalTotal, calculateSubjectGrade, calculateWeightedExamResult, getDirectExamSubject, getWeightedSubjectMark, usesSplitInternalEvaluation } from "./school-data";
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
  const hasDirectMarks = Object.keys(report.marks ?? {}).length > 0 || Object.keys(report.record?.marks ?? {}).length > 0 || Object.keys(report.record?.externalMarks ?? {}).length > 0;
  const achievementPathway = report.student.classNumber >= 1 && report.student.classNumber <= 5 && !hasDirectMarks;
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
      const obtained = getWeightedSubjectMark(subject, report.student.classNumber, report.record ?? { marks: report.marks });
      const entered = Number.isFinite(obtained);
      const directSubject = getDirectExamSubject(subject, report.student.classNumber);
      const subjectResult = calculateSubjectGrade(directSubject, obtained);
      text(`${index + 1}. ${subject.name}`, margin + 8, cursor - 2, 9);
      text(String(directSubject.fullMarks), 306, cursor - 2, 9);
      text(String(directSubject.passMarks), 346, cursor - 2, 9);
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
    const status = report.result.enteredSubjects === report.subjects.length ? (report.result.passed ? "PASS" : "REVIEW REQUIRED") : "INCOMPLETE · SUBJECT MARKS PENDING";
    text(`Result: ${status}`, margin + 10, cursor - 55, 8, true, status === "PASS" ? [0.08, 0.5, 0.24] : [0.71, 0.33, 0.04]);
    text(report.student.classNumber <= 8 ? "Direct exam total: obtained marks out of 50 per subject; internal evaluation not added." : "Direct exam total: obtained marks out of 75 per subject; internal evaluation not added.", margin + 10, cursor - 70, 7, false, [0.29, 0.40, 0.51]);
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


export async function buildFinalGpaOnlyPdfBase64(report: StudentLedgerExport) {
  if (report.term !== "Yearly") throw new Error("The internal-marks GPA report is available for the Yearly Final Exam only.");
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const logo = await embedSchoolLogo(document, report.schoolMetadata?.logoUrl);
  const principalSignature = await embedSignature(document, report.schoolMetadata?.principalSignatureUrl);
  const classTeacherSignature = await embedSignature(document, report.schoolMetadata?.classTeacherSignatureUrl);
  const page = document.addPage([595, 842]);
  const margin = 38;
  let cursor = 784;

  const text = (value: string, x: number, y: number, size: number, isBold = false, color: [number, number, number] = [0.06, 0.16, 0.26]) => {
    page.drawText(printable(value).slice(0, 90), { x, y, size, font: isBold ? bold : regular, color: rgb(...color) });
  };
  const divider = (y: number) => page.drawLine({ start: { x: margin, y }, end: { x: 557, y }, thickness: 0.75, color: rgb(0.82, 0.87, 0.94) });

  page.drawImage(logo, { x: margin, y: cursor - 5, width: 46, height: 46 });
  text(report.schoolName, margin + 58, cursor + 2, 16, true, [0.11, 0.31, 0.85]);
  text(report.schoolAddress, margin + 58, cursor - 17, 9, false, [0.29, 0.40, 0.51]);
  text(`Academic year: ${report.schoolMetadata?.academicYear ?? "—"} · Exam date: ${report.schoolMetadata?.examinationDate ?? "—"}`, margin + 58, cursor - 30, 8, false, [0.29, 0.40, 0.51]);
  cursor -= 66;

  page.drawRectangle({ x: margin, y: cursor - 31, width: 519, height: 31, color: rgb(0.06, 0.16, 0.26) });
  text("FINAL EXAMINATION · GPA REPORT", margin + 11, cursor - 20, 13, true, [1, 1, 1]);
  text("YEARLY", 478, cursor - 19, 9, true, [0.85, 0.91, 1]);
  cursor -= 55;

  text("Student", margin, cursor, 9, true, [0.29, 0.40, 0.51]);
  text(report.student.fullName, margin + 65, cursor, 11, true);
  text("Class", 358, cursor, 9, true, [0.29, 0.40, 0.51]);
  text(`Class ${report.student.classNumber}`, 400, cursor, 11, true);
  cursor -= 19;
  text("Guardian", margin, cursor, 9, true, [0.29, 0.40, 0.51]);
  text(report.student.guardianName || "Not entered", margin + 65, cursor, 9);
  text("Phone", 358, cursor, 9, true, [0.29, 0.40, 0.51]);
  text(report.student.guardianPhone || "Not entered", 400, cursor, 9);
  cursor -= 18;
  divider(cursor);
  cursor -= 29;

  page.drawRectangle({ x: margin, y: cursor - 23, width: 519, height: 23, color: rgb(0.06, 0.16, 0.26) });
  text("Subject", margin + 8, cursor - 15, 8, true, [1, 1, 1]);
  text("Final grade", 330, cursor - 15, 8, true, [1, 1, 1]);
  text("Grade point", 425, cursor - 15, 8, true, [1, 1, 1]);
  text("Status", 510, cursor - 15, 8, true, [1, 1, 1]);
  cursor -= 34;

  report.subjects.forEach((subject, index) => {
    const subjectResult = calculateFinalExamSubjectGrade(subject, report.student.classNumber, report.record ?? { marks: report.marks });
    text(`${index + 1}. ${subject.name}`, margin + 8, cursor - 2, 9);
    text(subjectResult.grade, 330, cursor - 2, 9, true);
    text(subjectResult.gradePoint === null ? "Pending" : subjectResult.gradePoint.toFixed(1), 425, cursor - 2, 9, true);
    text(subjectResult.combinedMark === undefined ? "Pending" : subjectResult.passed ? "Pass" : "Review", 510, cursor - 2, 8, true, subjectResult.combinedMark === undefined ? [0.71, 0.33, 0.04] : subjectResult.passed ? [0.08, 0.5, 0.24] : [0.73, 0.11, 0.11]);
    divider(cursor - 9);
    cursor -= 27;
  });

  cursor -= 5;
  page.drawRectangle({ x: margin, y: cursor - 79, width: 519, height: 79, color: rgb(0.95, 0.97, 1) });
  text("FINAL RESULT", margin + 11, cursor - 17, 10, true, [0.11, 0.31, 0.85]);
  text(`Overall Grade: ${report.result.grade}`, margin + 11, cursor - 41, 11, true);
  text(`Final GPA: ${report.result.gpa === null ? "Pending" : report.result.gpa.toFixed(2)}`, 275, cursor - 41, 12, true, [0.11, 0.31, 0.85]);
  const status = report.result.provisional ? "INCOMPLETE · INTERNAL OR FINAL MARKS PENDING" : report.result.passed ? "PASS" : "REVIEW REQUIRED";
  text(`Result: ${status}`, margin + 11, cursor - 62, 9, true, status === "PASS" ? [0.08, 0.5, 0.24] : [0.71, 0.33, 0.04]);
  text("Internal evaluation is included in the final GPA. Detailed marks are not displayed on this report.", margin + 11, cursor - 75, 7, false, [0.29, 0.40, 0.51]);

  cursor -= 112;
  divider(cursor);
  text("Class Teacher", margin, cursor - 24, 9, true, [0.29, 0.40, 0.51]);
  text("Parent / Guardian", 236, cursor - 24, 9, true, [0.29, 0.40, 0.51]);
  text("Principal", 448, cursor - 24, 9, true, [0.29, 0.40, 0.51]);
  if (classTeacherSignature) page.drawImage(classTeacherSignature, { x: margin, y: cursor - 17, width: 105, height: 28 });
  if (principalSignature) page.drawImage(principalSignature, { x: 448, y: cursor - 17, width: 105, height: 28 });
  text("Signature", margin, cursor - 39, 8, false, [0.38, 0.45, 0.55]);
  text("Signature", 236, cursor - 39, 8, false, [0.38, 0.45, 0.55]);
  text("Signature", 448, cursor - 39, 8, false, [0.38, 0.45, 0.55]);
  text("Generated from the Shree Saraswati Secondary School academic register", margin, 28, 8, false, [0.38, 0.45, 0.55]);

  return document.saveAsBase64();
}


export async function buildInternalEvaluationSheetPdfBase64(report: StudentLedgerExport) {
  if (report.student.classNumber < 6 || report.student.classNumber > 10) throw new Error("Internal evaluation sheets are available for Classes 6–10.");
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const logo = await embedSchoolLogo(document, report.schoolMetadata?.logoUrl);
  const page = document.addPage([595, 842]);
  const margin = 38;
  const text = (value: string, x: number, y: number, size: number, isBold = false, color = rgb(0.06, 0.16, 0.26)) => page.drawText(printable(value).slice(0, 95), { x, y, size, font: isBold ? bold : regular, color });
  const isBasic = report.student.classNumber <= 8;
  const internalFull = isBasic ? 50 : 25;
  const columnX = isBasic ? [225, 290, 355, 425, 505] : [270, 360, 450, 500];
  const headings = isBasic ? ["Particip./4", "Activity A", "Activity B", "Term exam/10", "Total/50"] : ["Particip./3", "Project/16", "Term exam/6", "Total/25"];
  page.drawImage(logo, { x: margin, y: 770, width: 46, height: 46 });
  text(report.schoolName, margin + 58, 800, 15, true);
  text(report.schoolAddress, margin + 58, 783, 9);
  text("INTERNAL EVALUATION AVERAGE SHEET", margin, 742, 14, true);
  text(`Student: ${report.student.fullName}`, margin, 719, 10, true);
  text(`Class: ${report.student.classNumber}   Exam: ${report.term}`, 355, 719, 9, true);
  text(`Academic year: ${report.schoolMetadata?.academicYear ?? "—"}`, margin, 701, 8);
  page.drawRectangle({ x: margin, y: 668, width: 519, height: 23, color: rgb(0.06, 0.16, 0.26) });
  text("Subject", margin + 7, 676, 8, true, rgb(1, 1, 1));
  headings.forEach((heading, index) => text(heading, columnX[index], 676, 7, true, rgb(1, 1, 1)));
  let y = 649;
  const subjectTotals: number[] = [];
  report.subjects.forEach((subject) => {
    const record = report.record;
    const participation = record?.participationMarks?.[subject.id];
    const practical = record?.practicalMarks?.[subject.id];
    const project = record?.projectMarks?.[subject.id];
    const combinedProjectPractical = record?.projectPracticalMarks?.[subject.id];
    const internalExam = record?.internalExamMarks?.[subject.id];
    const total = record ? calculateInternalTotal(record, subject.id, report.student.classNumber) : undefined;
    if (typeof total === "number" && Number.isFinite(total)) subjectTotals.push(total);
    const splitActivities = usesSplitInternalEvaluation(subject.name);
    const activityA = isBasic ? splitActivities ? practical : combinedProjectPractical : project;
    const activityB = isBasic && splitActivities ? project : undefined;
    const values = isBasic ? [participation, activityA, activityB, internalExam, total] : [participation, project, internalExam, total];
    text(subject.name, margin + 7, y, 8);
    values.forEach((value, index) => text(typeof value === "number" && Number.isFinite(value) ? value.toFixed(1).replace(/\\.0$/, "") : "—", columnX[index], y, 8, index === values.length - 1));
    page.drawLine({ start: { x: margin, y: y - 7 }, end: { x: 557, y: y - 7 }, thickness: 0.5, color: rgb(0.84, 0.88, 0.93) });
    y -= 25;
  });
  const average = subjectTotals.length ? Math.round((subjectTotals.reduce((sum, value) => sum + value, 0) / subjectTotals.length) * 100) / 100 : undefined;
  page.drawRectangle({ x: margin, y: y - 54, width: 519, height: 47, color: rgb(0.95, 0.97, 1) });
  text(`Internal evaluation average: ${average === undefined ? "Pending" : average.toFixed(2)} / ${internalFull}`, margin + 10, y - 24, 11, true);
  text(`Subjects with complete internal components: ${subjectTotals.length} / ${report.subjects.length}`, margin + 10, y - 40, 8);
  text("Language: Activity A = listening/speaking; Activity B = reading/writing.", margin, 64, 7);
  text("Maths: problem-solving/application + presentation/record. Science: practical + project.", margin, 52, 7);
  text("Other subjects: combined project/practical work (36 marks).", margin, 40, 7);
  text(`Class teacher: ${report.schoolMetadata?.classTeacherName ?? ""}     Principal: ${report.schoolMetadata?.principalName ?? ""}`, margin, 25, 8);
  return document.saveAsBase64();
}
