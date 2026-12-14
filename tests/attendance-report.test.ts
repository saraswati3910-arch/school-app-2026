import { describe, expect, it } from "vitest";

import { attendanceReportHtml, createAttendanceReport } from "../lib/attendance-report";
import type { AttendanceRecord, ProxyAssignment, Student, Teacher } from "../lib/school-data";

const students: Student[] = [
  { id: "s-1", fullName: "Aarav Koirala", classNumber: 3, dateOfBirth: "2075-04-12", parentNames: "Ramesh Koirala", guardianName: "Ramesh Koirala", guardianPhone: "9800000001", createdAt: "2026-01-01", updatedAt: "2026-01-01" },
  { id: "s-2", fullName: "Bina Rai", classNumber: 3, dateOfBirth: "2075-06-22", parentNames: "Sita Rai", guardianName: "Sita Rai", guardianPhone: "9800000002", createdAt: "2026-01-01", updatedAt: "2026-01-01" },
];
const teachers: Teacher[] = [
  { id: "t-1", fullName: "Chandra", subject: "Nepali", isAvailable: true, createdAt: "2026-01-01", updatedAt: "2026-01-01" },
  { id: "t-2", fullName: "Mitra", subject: "Mathematics", isAvailable: true, createdAt: "2026-01-01", updatedAt: "2026-01-01" },
];
const proxy: ProxyAssignment = { id: "p-1", date: "2083-05-11", classNumber: 3, period: "2", absentTeacherId: "t-1", coverTeacherId: "t-2", createdAt: "2026-08-27" };
const record: AttendanceRecord = { id: "a-1", date: "2083-05-11", classNumber: 3, marks: { "s-1": "present", "s-2": "absent" }, absenceReasons: { "s-2": "Fever" }, proxyAssignments: [proxy], updatedAt: "2026-08-27T00:00:00.000Z" };

describe("daily attendance reports", () => {
  it("includes attendance totals and related proxy coverage", () => {
    const report = createAttendanceReport({ schoolName: "Janaki Secondary School", schoolAddress: "Jhapa", classNumber: 3, date: "2083-05-11", record, students, teachers, proxyAssignments: [] });

    expect(report.schoolName).toBe("Janaki Secondary School");
    expect(report.totals).toEqual({ present: 1, absent: 1, late: 0 });
    expect(report.proxyCoverage).toEqual([{ period: "2", absentTeacher: "Chandra", coverTeacher: "Mitra" }]);
    expect(report.rows.find((row) => row.studentName === "Bina Rai")?.absenceReason).toBe("Fever");
  });

  it("renders the attendance and proxy coverage in a printable document", () => {
    const report = createAttendanceReport({ schoolName: "Janaki Secondary School", schoolAddress: "Jhapa", classNumber: 3, date: "2083-05-11", record, students, teachers, proxyAssignments: [] });
    const html = attendanceReportHtml(report);

    expect(html).toContain("Janaki Secondary School");
    expect(html).toContain("Aarav Koirala");
    expect(html).toContain("Proxy Teacher Coverage");
    expect(html).toContain("Chandra");
    expect(html).toContain("Mitra");
    expect(html).toContain("Fever");
    expect(html).toContain("Absence reason");
  });
});
