import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as XLSX from "xlsx";

import type { AttendanceReport } from "@/lib/attendance-report";

export function buildAttendanceExcelBase64(report: AttendanceReport) {
  const workbook = XLSX.utils.book_new();
  const attendanceRows = [
    [report.schoolName],
    [report.schoolAddress],
    [`Daily Attendance Report · Class ${report.classNumber} · B.S. ${report.date}`],
    [],
    ["Student", "Guardian", "Guardian phone", "Attendance status", "Absence reason"],
    ...report.rows.map((row) => [row.studentName, row.guardianName, row.guardianPhone, row.status.toUpperCase(), row.status === "absent" ? row.absenceReason || "Reason not recorded" : ""]),
    [],
    ["Present", report.totals.present],
    ["Absent", report.totals.absent],
    ["Late", report.totals.late],
  ];
  const coverageRows = [
    ["Proxy Teacher Coverage"],
    ["Period", "Absent teacher", "Cover teacher"],
    ...(report.proxyCoverage.length
      ? report.proxyCoverage.map((coverage) => [`Period ${coverage.period}`, coverage.absentTeacher, coverage.coverTeacher])
      : [["No proxy coverage recorded", "", ""]]),
  ];

  const attendanceSheet = XLSX.utils.aoa_to_sheet(attendanceRows);
  attendanceSheet["!cols"] = [{ wch: 28 }, { wch: 24 }, { wch: 18 }, { wch: 19 }, { wch: 36 }];
  const coverageSheet = XLSX.utils.aoa_to_sheet(coverageRows);
  coverageSheet["!cols"] = [{ wch: 22 }, { wch: 26 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(workbook, attendanceSheet, "Attendance");
  XLSX.utils.book_append_sheet(workbook, coverageSheet, "Proxy Coverage");
  return XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
}

export async function buildAttendancePdfBase64(report: AttendanceReport) {
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const pageWidth = 595;
  const pageHeight = 842;
  let page = document.addPage([pageWidth, pageHeight]);
  let cursor = 808;

  const writeLine = (text: string, options?: { bold?: boolean; size?: number; color?: [number, number, number] }) => {
    const size = options?.size ?? 10;
    if (cursor < 46) {
      page = document.addPage([pageWidth, pageHeight]);
      cursor = 808;
    }
    page.drawText(text.slice(0, 105), {
      x: 32,
      y: cursor,
      size,
      font: options?.bold ? bold : regular,
      color: rgb(...(options?.color ?? [0.06, 0.16, 0.26])),
    });
    cursor -= size + 7;
  };

  writeLine(report.schoolName, { bold: true, size: 18, color: [0.11, 0.31, 0.85] });
  writeLine(report.schoolAddress, { size: 10, color: [0.29, 0.40, 0.51] });
  cursor -= 9;
  writeLine(`Daily Attendance Report · Class ${report.classNumber} · B.S. ${report.date}`, { bold: true, size: 13 });
  writeLine(`Present: ${report.totals.present}     Absent: ${report.totals.absent}     Late: ${report.totals.late}`, { bold: true, color: [0.08, 0.5, 0.24] });
  cursor -= 7;
  writeLine("#   Student                              Guardian                 Phone             Status     Absence reason", { bold: true, size: 9, color: [0.11, 0.31, 0.85] });
  report.rows.forEach((row, index) => {
    const reason = row.status === "absent" ? row.absenceReason || "Reason not recorded" : "";
    const rowText = `${String(index + 1).padEnd(3)} ${row.studentName.padEnd(31).slice(0, 31)} ${row.guardianName.padEnd(20).slice(0, 20)} ${row.guardianPhone.padEnd(15).slice(0, 15)} ${row.status.toUpperCase().padEnd(10)} ${reason.slice(0, 30)}`;
    writeLine(rowText, { size: 8.5, color: row.status === "absent" ? [0.73, 0.11, 0.11] : row.status === "late" ? [0.71, 0.33, 0.04] : [0.06, 0.16, 0.26] });
  });
  cursor -= 8;
  writeLine("Proxy Teacher Coverage", { bold: true, size: 13 });
  if (!report.proxyCoverage.length) {
    writeLine("No proxy teacher coverage recorded for this class and date.", { size: 9, color: [0.29, 0.40, 0.51] });
  } else {
    report.proxyCoverage.forEach((coverage) => {
      writeLine(`Period ${coverage.period}: ${coverage.absentTeacher} -> ${coverage.coverTeacher}`, { size: 9 });
    });
  }

  return document.saveAsBase64();
}
