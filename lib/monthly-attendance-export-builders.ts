import * as XLSX from "xlsx";

import type { SchoolClass } from "./school-data";
import { buildMonthlyAttendanceSummary } from "./school-operations";
import type { AttendanceRecord, Student } from "./school-data";

export function buildMonthlyAttendanceExcelBase64(input: {
  schoolName: string;
  schoolAddress: string;
  month: string;
  classNumber: SchoolClass | "all";
  students: Student[];
  records: AttendanceRecord[];
}) {
  const rows = buildMonthlyAttendanceSummary(input.students, input.records, input.month)
    .filter((row) => input.classNumber === "all" || row.classNumber === input.classNumber);
  const sheet = XLSX.utils.aoa_to_sheet([
    [input.schoolName],
    [input.schoolAddress],
    [],
    ["Monthly Attendance & Parent Follow-up Register"],
    ["Month (B.S.)", input.month],
    ["Class", input.classNumber === "all" ? "Classes 1–10" : `Class ${input.classNumber}`],
    [],
    ["S.N.", "Student name", "Class", "Present", "Absent", "Late", "Marked days", "Attendance %", "Guardian", "Guardian phone"],
    ...rows.map((row, index) => [index + 1, row.fullName, `Class ${row.classNumber}`, row.present, row.absent, row.late, row.total, row.rate ?? "—", input.students.find((student) => student.id === row.studentId)?.guardianName || "—", row.guardianPhone || "—"]),
  ]);
  sheet["!cols"] = [{ wch: 7 }, { wch: 28 }, { wch: 10 }, { wch: 11 }, { wch: 11 }, { wch: 9 }, { wch: 14 }, { wch: 16 }, { wch: 24 }, { wch: 20 }];
  sheet["!autofilter"] = { ref: `A8:J${Math.max(8, 8 + rows.length)}` };
  sheet["!freeze"] = { xSplit: 0, ySplit: 8, topLeftCell: "A9", activePane: "bottomLeft", state: "frozen" };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Monthly attendance");
  return XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
}
