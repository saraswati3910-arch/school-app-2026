import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as XLSX from "xlsx";

export type RoutineExportReport = {
  schoolName: string;
  schoolAddress: string;
  classNumber: number;
  term: string;
  day: string;
  rows: { period: string; time: string; subject: string; teachers: string }[];
};

export type ProxyScheduleExportReport = {
  schoolName: string;
  schoolAddress: string;
  date: string;
  rows: { classNumber: number; term: string; day: string; period: string; time: string; subject: string; absentTeacher: string; coverTeacher: string }[];
};

export type ProxyHistoryExportReport = {
  schoolName: string;
  schoolAddress: string;
  rows: ({ date: string } & ProxyScheduleExportReport["rows"][number])[];
};

export function buildRoutineExcelBase64(report: RoutineExportReport) {
  const workbook = XLSX.utils.book_new();
  const rows = [
    [report.schoolName],
    [report.schoolAddress],
    [`Class ${report.classNumber} Routine · ${report.term} · ${report.day}`],
    [],
    ["Period", "Time", "Subject", "Scheduled teacher(s)"],
    ...report.rows.map((row) => [`Period ${row.period}`, row.time, row.subject, row.teachers]),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [{ wch: 12 }, { wch: 18 }, { wch: 34 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(workbook, sheet, "Class Routine");
  return XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
}

export function buildProxyScheduleExcelBase64(report: ProxyScheduleExportReport) {
  const workbook = XLSX.utils.book_new();
  const rows = [
    [report.schoolName],
    [report.schoolAddress],
    [`Daily Proxy Schedule · B.S. ${report.date}`],
    [],
    ["Class", "Term", "Day", "Period", "Time", "Subject", "Absent teacher", "Cover teacher"],
    ...report.rows.map((row) => [`Class ${row.classNumber}`, row.term, row.day, `Period ${row.period}`, row.time, row.subject, row.absentTeacher, row.coverTeacher]),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [{ wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 26 }, { wch: 24 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(workbook, sheet, "Proxy Schedule");
  return XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
}

export function buildProxyHistoryExcelBase64(report: ProxyHistoryExportReport) {
  const workbook = XLSX.utils.book_new();
  const rows = [...report.rows].sort((left, right) => `${right.date}-${right.period}-${right.classNumber}`.localeCompare(`${left.date}-${left.period}-${left.classNumber}`));
  const dateSummary = Array.from(new Set(rows.map((row) => row.date))).map((date) => {
    const assignments = rows.filter((row) => row.date === date);
    return [date, assignments.length, new Set(assignments.map((row) => row.coverTeacher)).size, assignments.map((row) => `C${row.classNumber} P${row.period}`).join(", ")];
  });
  const overview = XLSX.utils.aoa_to_sheet([
    [report.schoolName],
    [report.schoolAddress],
    ["Saved Proxy Assignment History · B.S. date-wise summary"],
    [],
    ["Date (B.S.)", "Cover classes", "Cover teachers", "Classes and periods"],
    ...dateSummary,
  ]);
  overview["!cols"] = [{ wch: 16 }, { wch: 16 }, { wch: 17 }, { wch: 48 }];
  overview["!autofilter"] = { ref: `A5:D${Math.max(5, 5 + dateSummary.length)}` };
  const details = XLSX.utils.aoa_to_sheet([
    [report.schoolName],
    [report.schoolAddress],
    ["Saved Proxy Assignment Details · Date-wise record"],
    [],
    ["Date (B.S.)", "Class", "Term", "Day", "Period", "Time", "Subject", "Absent teacher", "Cover teacher"],
    ...rows.map((row) => [row.date, `Class ${row.classNumber}`, row.term, row.day, `Period ${row.period}`, row.time, row.subject, row.absentTeacher, row.coverTeacher]),
  ]);
  details["!cols"] = [{ wch: 16 }, { wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 12 }, { wch: 16 }, { wch: 26 }, { wch: 24 }, { wch: 24 }];
  details["!autofilter"] = { ref: `A5:I${Math.max(5, 5 + rows.length)}` };
  XLSX.utils.book_append_sheet(workbook, overview, "Date summary");
  XLSX.utils.book_append_sheet(workbook, details, "All proxy details");
  return XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
}

async function createPdf(lines: { text: string; bold?: boolean; size?: number; color?: [number, number, number] }[]) {
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  let page = document.addPage([595, 842]);
  let cursor = 808;

  lines.forEach((line) => {
    const size = line.size ?? 10;
    if (cursor < 46) {
      page = document.addPage([595, 842]);
      cursor = 808;
    }
    page.drawText(line.text.slice(0, 105), { x: 32, y: cursor, size, font: line.bold ? bold : regular, color: rgb(...(line.color ?? [0.06, 0.16, 0.26])) });
    cursor -= size + 7;
  });
  return document.saveAsBase64();
}

export function buildRoutinePdfBase64(report: RoutineExportReport) {
  return createPdf([
    { text: report.schoolName, bold: true, size: 18, color: [0.11, 0.31, 0.85] },
    { text: report.schoolAddress, size: 10, color: [0.29, 0.4, 0.51] },
    { text: `Class ${report.classNumber} Routine · ${report.term} · ${report.day}`, bold: true, size: 13 },
    { text: "" },
    { text: "Period   Time              Subject                         Scheduled teacher(s)", bold: true, size: 9, color: [0.11, 0.31, 0.85] },
    ...report.rows.map((row) => ({ text: `P${row.period.padEnd(7)} ${row.time.padEnd(17)} ${row.subject.padEnd(31).slice(0, 31)} ${row.teachers}`, size: 8.5 })),
  ]);
}

export function buildProxySchedulePdfBase64(report: ProxyScheduleExportReport) {
  return createPdf([
    { text: report.schoolName, bold: true, size: 18, color: [0.11, 0.31, 0.85] },
    { text: report.schoolAddress, size: 10, color: [0.29, 0.4, 0.51] },
    { text: `Daily Proxy Schedule · B.S. ${report.date}`, bold: true, size: 13 },
    { text: "" },
    ...report.rows.flatMap((row) => [
      { text: `Class ${row.classNumber} · ${row.term} · ${row.day} · Period ${row.period} (${row.time})`, bold: true, size: 10 },
      { text: `${row.subject} | Absent: ${row.absentTeacher} | Cover: ${row.coverTeacher}`, size: 9 },
    ]),
  ]);
}

function printablePdf(value: string) {
  const ascii = value.replace(/[^\x20-\x7E]/g, "").trim();
  return ascii || "-";
}

function abbreviated(value: string, limit: number) {
  const safeValue = printablePdf(value);
  return safeValue.length > limit ? `${safeValue.slice(0, Math.max(1, limit - 1))}.` : safeValue;
}

export async function buildProxyHistoryPdfBase64(report: ProxyHistoryExportReport) {
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const pageWidth = 842;
  const pageHeight = 595;
  const margin = 32;
  const navy: [number, number, number] = [0.06, 0.16, 0.26];
  const blue: [number, number, number] = [0.11, 0.31, 0.85];
  const muted: [number, number, number] = [0.29, 0.4, 0.51];
  const rows = [...report.rows].sort((left, right) => `${right.date}-${right.period}-${right.classNumber}`.localeCompare(`${left.date}-${left.period}-${left.classNumber}`));
  const dateSummaries = Array.from(new Set(rows.map((row) => row.date))).map((date) => {
    const assignments = rows.filter((row) => row.date === date);
    return {
      date,
      assignments: assignments.length,
      teachers: new Set(assignments.map((row) => row.coverTeacher)).size,
      classes: assignments.map((row) => `C${row.classNumber} P${row.period}`).join(", "),
    };
  });
  let page = document.addPage([pageWidth, pageHeight]);
  let cursor = 558;

  const text = (value: string, x: number, y: number, size: number, isBold = false, color: [number, number, number] = navy) => {
    page.drawText(printablePdf(value).slice(0, 112), { x, y, size, font: isBold ? bold : regular, color: rgb(...color) });
  };
  const footer = () => {
    page.drawLine({ start: { x: margin, y: 34 }, end: { x: pageWidth - margin, y: 34 }, thickness: 0.6, color: rgb(0.82, 0.87, 0.94) });
    text("Generated from the Shree Saraswati Secondary School academic register", margin, 19, 7.5, false, muted);
  };
  const startPage = (title: string, subtitle: string) => {
    page = document.addPage([pageWidth, pageHeight]);
    cursor = 558;
    text(report.schoolName, margin, cursor, 17, true, blue);
    text(report.schoolAddress, margin, cursor - 17, 9, false, muted);
    page.drawRectangle({ x: margin, y: cursor - 59, width: pageWidth - margin * 2, height: 28, color: rgb(...navy) });
    text(title, margin + 10, cursor - 49, 12, true, [1, 1, 1]);
    text(subtitle, pageWidth - margin - 250, cursor - 49, 8.5, false, [0.85, 0.91, 1]);
    cursor -= 76;
    footer();
  };
  const summaryHeader = () => {
    page.drawRectangle({ x: margin, y: cursor - 19, width: pageWidth - margin * 2, height: 22, color: rgb(0.93, 0.96, 1) });
    text("Date (B.S.)", margin + 8, cursor - 12, 8, true, blue);
    text("Cover classes", 150, cursor - 12, 8, true, blue);
    text("Cover teachers", 249, cursor - 12, 8, true, blue);
    text("Classes and periods", 360, cursor - 12, 8, true, blue);
    cursor -= 28;
  };
  const detailsHeader = () => {
    page.drawRectangle({ x: margin, y: cursor - 19, width: pageWidth - margin * 2, height: 22, color: rgb(0.93, 0.96, 1) });
    text("Date (B.S.)", margin + 6, cursor - 12, 7.5, true, blue);
    text("Class", 113, cursor - 12, 7.5, true, blue);
    text("Term / day", 157, cursor - 12, 7.5, true, blue);
    text("P.", 259, cursor - 12, 7.5, true, blue);
    text("Time", 290, cursor - 12, 7.5, true, blue);
    text("Subject", 368, cursor - 12, 7.5, true, blue);
    text("Absent teacher", 521, cursor - 12, 7.5, true, blue);
    text("Cover teacher", 670, cursor - 12, 7.5, true, blue);
    cursor -= 28;
  };

  text(report.schoolName, margin, cursor, 17, true, blue);
  text(report.schoolAddress, margin, cursor - 17, 9, false, muted);
  page.drawRectangle({ x: margin, y: cursor - 59, width: pageWidth - margin * 2, height: 28, color: rgb(...navy) });
  text("SAVED PROXY ASSIGNMENT HISTORY", margin + 10, cursor - 49, 12, true, [1, 1, 1]);
  text("B.S. date-wise printable record", pageWidth - margin - 205, cursor - 49, 8.5, false, [0.85, 0.91, 1]);
  cursor -= 77;
  text(`Saved assignments: ${rows.length}   |   Recorded dates: ${dateSummaries.length}`, margin, cursor, 9.5, true, muted);
  cursor -= 23;
  summaryHeader();
  dateSummaries.forEach((summary, index) => {
    if (cursor < 66) {
      footer();
      startPage("SAVED PROXY ASSIGNMENT HISTORY", "B.S. date-wise summary continued");
      summaryHeader();
    }
    if (index % 2 === 1) page.drawRectangle({ x: margin, y: cursor - 14, width: pageWidth - margin * 2, height: 19, color: rgb(0.98, 0.99, 1) });
    text(summary.date, margin + 8, cursor - 8, 8.5, true);
    text(String(summary.assignments), 168, cursor - 8, 8.5);
    text(String(summary.teachers), 278, cursor - 8, 8.5);
    text(abbreviated(summary.classes, 74), 360, cursor - 8, 8.5);
    cursor -= 21;
  });
  footer();

  startPage("PROXY ASSIGNMENT DETAILS", "All saved assignments, sorted by B.S. date");
  detailsHeader();
  rows.forEach((row, index) => {
    if (cursor < 66) {
      footer();
      startPage("PROXY ASSIGNMENT DETAILS", "All saved assignments continued");
      detailsHeader();
    }
    if (index % 2 === 1) page.drawRectangle({ x: margin, y: cursor - 14, width: pageWidth - margin * 2, height: 19, color: rgb(0.98, 0.99, 1) });
    text(row.date, margin + 6, cursor - 8, 7.5, true);
    text(`C${row.classNumber}`, 113, cursor - 8, 7.5);
    text(abbreviated(`${row.term} / ${row.day}`, 18), 157, cursor - 8, 7.5);
    text(`P${row.period}`, 259, cursor - 8, 7.5);
    text(abbreviated(row.time, 13), 290, cursor - 8, 7.5);
    text(abbreviated(row.subject, 25), 368, cursor - 8, 7.5);
    text(abbreviated(row.absentTeacher, 22), 521, cursor - 8, 7.5);
    text(abbreviated(row.coverTeacher, 22), 670, cursor - 8, 7.5);
    cursor -= 21;
  });
  footer();
  return document.saveAsBase64();
}
