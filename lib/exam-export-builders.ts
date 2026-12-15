import * as XLSX from "xlsx";

import { calculateExamResult, calculateSubjectGrade, calculateWeightedExamResult, getDirectExamSubject, getWeightedSubjectMark, type AssessmentRating, type ExamRecord, type ExamResult, type ExamSubject, type ExamTerm, type Student } from "./school-data";

export type StudentLedgerExport = {
  schoolName: string;
  schoolAddress: string;
  student: Student;
  term: ExamTerm;
  subjects: ExamSubject[];
  marks: Record<string, number>;
  result: ExamResult;
  assessmentRecords?: Array<{ area: string; rating: AssessmentRating; grade: string; assessedDate: string }>;
  schoolMetadata?: { academicYear?: string; examinationDate?: string; principalName?: string; classTeacherName?: string; principalSignatureUrl?: string; classTeacherSignatureUrl?: string; logoUrl?: string };
  record?: ExamRecord;
};

export type TermComparison = {
  first: ExamResult;
  second: ExamResult;
  yearly: ExamResult;
};

export function buildTermComparison(subjects: ExamSubject[], classNumber: Student["classNumber"], records: ExamRecord[]): TermComparison {
  const resultFor = (term: ExamTerm) => calculateWeightedExamResult(subjects, classNumber, records.find((record) => record.term === term));
  return { first: resultFor("First Term"), second: resultFor("Second Term"), yearly: resultFor("Yearly") };
}

export type ClassLedgerExport = {
  schoolName: string;
  schoolAddress: string;
  classNumber: Student["classNumber"];
  term: ExamTerm;
  subjects: ExamSubject[];
  students: Student[];
  examRecords: ExamRecord[];
  schoolMetadata?: { academicYear?: string; examinationDate?: string; principalName?: string; classTeacherName?: string; principalSignatureUrl?: string; classTeacherSignatureUrl?: string; logoUrl?: string };
};

export function buildStudentLedgerExcelBase64(report: StudentLedgerExport) {
  const workbook = XLSX.utils.book_new();
  const rows = [
    [report.schoolName],
    [report.schoolAddress],
    [],
    ["Student Academic Ledger"],
    ["Student", report.student.fullName],
    ["Class", `Class ${report.student.classNumber}`],
    ["Examination", report.term],
    ["Report metadata", `Academic year: ${report.schoolMetadata?.academicYear ?? ""} · Examination date: ${report.schoolMetadata?.examinationDate ?? ""} · Principal: ${report.schoolMetadata?.principalName ?? ""} · Class teacher: ${report.schoolMetadata?.classTeacherName ?? ""}`],
    ["Guardian", report.student.guardianName],
    ["Guardian phone", report.student.guardianPhone],
    [],
    ["Subject", "Full marks", "Pass marks", "Obtained marks", "Grade", "Grade point", "Status"],
    ...report.subjects.map((subject) => {
      const directSubject = getDirectExamSubject(subject, report.student.classNumber);
      const obtained = getWeightedSubjectMark(subject, report.student.classNumber, report.record ?? { marks: report.marks });
      const subjectResult = calculateSubjectGrade(directSubject, obtained);
      return [
        subject.name,
        directSubject.fullMarks,
        directSubject.passMarks,
        Number.isFinite(obtained) ? obtained : "Not entered",
        subjectResult.grade,
        subjectResult.gradePoint ?? "—",
        Number.isFinite(obtained) ? (report.result.provisional ? "Provisional" : subjectResult.passed ? "Pass" : "Below pass mark") : "Pending",
      ];
    }),
    [],
    ["Total", `${report.result.obtainedMarks}/${report.result.fullMarks}`],
    ["Percentage", report.result.percentage === null ? "Not calculated" : `${report.result.percentage}%`],
    ["Grade", report.result.grade],
    ["GPA", report.result.gpa === null ? "Not calculated" : report.result.gpa.toFixed(2)],
    ["Result", report.result.provisional ? "Provisional - internal pending" : report.result.enteredSubjects === report.subjects.length ? (report.result.passed ? "Pass" : "Needs review") : "Incomplete"],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [{ wch: 46 }, { wch: 14 }, { wch: 14 }, { wch: 17 }, { wch: 10 }, { wch: 13 }, { wch: 19 }];
  XLSX.utils.book_append_sheet(workbook, sheet, "Student Ledger");
  return XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
}

export function buildClassLedgerExcelBase64(report: ClassLedgerExport) {
  const workbook = XLSX.utils.book_new();
  const subjectHeaders = report.subjects.map((subject) => `${subject.name} / ${getDirectExamSubject(subject, report.classNumber).fullMarks}`);
  const rows = [
    [report.schoolName],
    [report.schoolAddress],
    [],
    ["Class-wise Academic Marks Ledger"],
    ["Class", `Class ${report.classNumber}`],
    ["Examination", report.term],
    [],
    ["S.N.", "Student name", "Guardian name", ...subjectHeaders, "Total", "Percentage", "Grade", "GPA", "Result"],
    ...report.students.map((student, index) => {
      const marks = report.examRecords.find((record) => record.studentId === student.id && record.term === report.term)?.marks ?? {};
      const result = calculateWeightedExamResult(report.subjects, student.classNumber, report.examRecords.find((record) => record.studentId === student.id && record.term === report.term));
      const totalFullMarks = report.subjects.reduce((total, subject) => total + getDirectExamSubject(subject, report.classNumber).fullMarks, 0);
      return [
        index + 1,
        student.fullName,
        student.guardianName,
        ...report.subjects.map((subject) => {
          const mark = getWeightedSubjectMark(subject, student.classNumber, report.examRecords.find((record) => record.studentId === student.id && record.term === report.term)) ?? marks[subject.id];
          const subjectResult = calculateSubjectGrade(getDirectExamSubject(subject, student.classNumber), mark);
          return Number.isFinite(mark) ? mark : subjectResult.grade === "—" ? "—" : "Not entered";
        }),
        `${result.obtainedMarks}/${totalFullMarks}`,
        result.percentage === null ? "Not calculated" : `${result.percentage}%`,
        result.grade,
        result.gpa === null ? "Not calculated" : result.gpa.toFixed(2),
        result.provisional ? "Provisional - internal pending" : result.enteredSubjects === report.subjects.length ? (result.passed ? "Pass" : "Needs review") : "Incomplete",
      ];
    }),
    [],
    ["Academic year", report.schoolMetadata?.academicYear ?? ""],
    ["Examination date", report.schoolMetadata?.examinationDate ?? ""],
    ["Principal", report.schoolMetadata?.principalName ?? ""],
    ["Class teacher", report.schoolMetadata?.classTeacherName ?? ""],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [
    { wch: 7 },
    { wch: 30 },
    { wch: 24 },
    ...report.subjects.map(() => ({ wch: 16 })),
    { wch: 15 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(workbook, sheet, `Class ${report.classNumber}`);
  return XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
}

import { SCHOOL_LOGO_JPEG_BASE64 } from "./school-logo-base64";

function escapeExcelHtml(value: string | number) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;");
}

function classResultLabel(result: ExamResult, subjectCount: number) {
  return result.provisional ? "Provisional - internal pending" : result.enteredSubjects === subjectCount ? (result.passed ? "Pass" : "Needs review") : "Incomplete";
}

export function buildClassLedgerExcelHtml(report: ClassLedgerExport) {
  const totalFullMarks = report.subjects.reduce((total, subject) => total + getDirectExamSubject(subject, report.classNumber).fullMarks, 0);
  const subjectHeaders = report.subjects.map((subject) => `${subject.name} / ${getDirectExamSubject(subject, report.classNumber).fullMarks}`);
  const rows = report.students.map((student, index) => {
    const marks = report.examRecords.find((record) => record.studentId === student.id && record.term === report.term)?.marks ?? {};
    const result = calculateWeightedExamResult(report.subjects, student.classNumber, report.examRecords.find((record) => record.studentId === student.id && record.term === report.term));
    const cells = [
      index + 1,
      student.fullName,
      student.guardianName,
      ...report.subjects.map((subject) => {
        const mark = getWeightedSubjectMark(subject, student.classNumber, report.examRecords.find((record) => record.studentId === student.id && record.term === report.term)) ?? marks[subject.id];
        return Number.isFinite(mark) ? mark : "—";
      }),
      `${result.obtainedMarks}/${totalFullMarks}`,
      result.percentage === null ? "Not calculated" : `${result.percentage}%`,
      result.grade,
      result.gpa === null ? "Not calculated" : result.gpa.toFixed(2),
      classResultLabel(result, report.subjects.length),
    ];
    return `<tr>${cells.map((cell, cellIndex) => `<td class="${cellIndex === 0 ? "center" : cellIndex >= 3 ? "numeric" : ""}">${escapeExcelHtml(cell)}</td>`).join("")}</tr>`;
  }).join("");
  const headers = ["S.N.", "Student name", "Guardian name", ...subjectHeaders, "Total", "Percentage", "Grade", "GPA", "Result"];
  const colCount = headers.length;
  const widths = ["7%", "22%", "18%", ...report.subjects.map(() => "11%"), "12%", "12%", "9%", "11%", "12%"];
  const colStyles = widths.map((width) => `<col style="width:${width}">`).join("");
  const headerCells = headers.map((header) => `<th>${escapeExcelHtml(header)}</th>`).join("");
  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
<head><meta charset="UTF-8"><style>
@page { size: landscape; margin: 0.35in; }
body { font-family: Arial, sans-serif; color: #102A43; }
table { border-collapse: collapse; width: 100%; }
.title { color: #102A43; font-size: 20pt; font-weight: bold; text-align: center; padding: 8px; }
.subtitle { color: #486581; font-size: 11pt; text-align: center; padding: 2px; }
.meta { background: #E7EFFD; border: 1px solid #B8C9E8; padding: 7px; font-weight: bold; }
.logo { width: 78px; height: 84px; object-fit: contain; }
th { background: #102A43; color: white; border: 1px solid #FFFFFF; padding: 8px 5px; font-weight: bold; text-align: center; }
td { border: 1px solid #D9E2EF; padding: 6px 5px; font-size: 10pt; }
tbody tr:nth-child(even) td { background: #F5F8FC; }
.center, .numeric { text-align: center; }
.footer { color: #62738C; font-size: 9pt; padding-top: 8px; }
</style></head>
<body>
<table>
  <tr><td rowspan="3" style="width:90px; border:none; text-align:center;"><img class="logo" src="data:image/jpeg;base64,${SCHOOL_LOGO_JPEG_BASE64}" /></td><td colspan="${colCount - 1}" class="title">${escapeExcelHtml(report.schoolName)}</td></tr>
  <tr><td colspan="${colCount - 1}" class="subtitle">${escapeExcelHtml(report.schoolAddress)}</td></tr>
  <tr><td colspan="${colCount - 1}" class="subtitle">Class-wise Academic Marks Ledger</td></tr>
  <tr><td colspan="${colCount}" class="meta">Class: ${escapeExcelHtml(`Class ${report.classNumber}`)} &nbsp;&nbsp;&nbsp; Examination: ${escapeExcelHtml(report.term)} &nbsp;&nbsp;&nbsp; Total full marks: ${totalFullMarks}</td></tr>
</table>
<br>
<table><colgroup>${colStyles}</colgroup><thead><tr>${headerCells}</tr></thead><tbody>${rows}</tbody></table>
<table><tr><td colspan="${colCount}" class="footer">Generated from the Shree Saraswati Secondary School academic register.</td></tr></table>
</body></html>`;
}
