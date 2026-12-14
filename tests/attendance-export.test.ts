import { PDFDocument } from "pdf-lib";
import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";

import { buildAttendanceExcelBase64, buildAttendancePdfBase64 } from "../lib/attendance-export-builders";
import type { AttendanceReport } from "../lib/attendance-report";

const report: AttendanceReport = {
  schoolName: "Shree Saraswati Secondary School",
  schoolAddress: "Kanakai-2, Jamunabari, Jhapa",
  classNumber: 3,
  date: "2083-05-11",
  rows: [{ studentName: "Aarav Koirala", guardianName: "Ramesh Koirala", guardianPhone: "9800000001", status: "present", absenceReason: "" }],
  totals: { present: 1, absent: 0, late: 0 },
  proxyCoverage: [{ period: "2", absentTeacher: "Chandra", coverTeacher: "Mitra" }],
};

describe("attendance report exports", () => {
  it("builds a workbook with attendance and proxy coverage sheets", () => {
    const workbook = XLSX.read(buildAttendanceExcelBase64(report), { type: "base64" });

    expect(workbook.SheetNames).toEqual(["Attendance", "Proxy Coverage"]);
    expect(workbook.Sheets.Attendance.A1.v).toBe("Shree Saraswati Secondary School");
    expect(workbook.Sheets.Attendance.E5.v).toBe("Absence reason");
    expect(workbook.Sheets["Proxy Coverage"].A3.v).toBe("Period 2");
  });

  it("builds a valid PDF report", async () => {
    const pdfBytes = Uint8Array.from(Buffer.from(await buildAttendancePdfBase64(report), "base64"));
    const document = await PDFDocument.load(pdfBytes);

    expect(document.getPageCount()).toBeGreaterThan(0);
  });
});
