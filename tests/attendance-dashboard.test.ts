import { describe, expect, it } from "vitest";

import { getAttendanceTotals, getDailyClassAttendanceSummaries, getStudentsNeedingFollowUp } from "../lib/attendance-dashboard";
import type { AttendanceRecord, Student } from "../lib/school-data";

const students: Student[] = [
  { id: "s-1", fullName: "Asha Rai", classNumber: 1, dateOfBirth: "2075-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: "2026-08-27T00:00:00.000Z", updatedAt: "2026-08-27T00:00:00.000Z" },
  { id: "s-2", fullName: "Bikash Rai", classNumber: 1, dateOfBirth: "2075-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000001", createdAt: "2026-08-27T00:00:00.000Z", updatedAt: "2026-08-27T00:00:00.000Z" },
  { id: "s-3", fullName: "Chanda Rai", classNumber: 2, dateOfBirth: "2075-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000002", createdAt: "2026-08-27T00:00:00.000Z", updatedAt: "2026-08-27T00:00:00.000Z" },
];

const records: AttendanceRecord[] = [
  { id: "a-1", classNumber: 1, date: "2083-05-11", marks: { "s-1": "present", "s-2": "absent" }, updatedAt: "2026-08-27T00:00:00.000Z" },
  { id: "a-2", classNumber: 2, date: "2083-05-10", marks: { "s-3": "late" }, updatedAt: "2026-08-26T00:00:00.000Z" },
];

describe("attendance dashboard summaries", () => {
  it("summarizes regular attendance by class for the selected B.S. date", () => {
    const classOne = getDailyClassAttendanceSummaries(students, records, "2083-05-11").find((summary) => summary.classNumber === 1);
    expect(classOne).toMatchObject({ classNumber: 1, rosterSize: 2, recorded: true, present: 1, absent: 1, late: 0, rate: 50 });
    expect(getDailyClassAttendanceSummaries(students, records, "2083-05-11").find((summary) => summary.classNumber === 2)).toMatchObject({ classNumber: 2, recorded: false, rate: null });
  });

  it("totals the day and identifies students needing attendance follow-up", () => {
    expect(getAttendanceTotals(records, students, "2083-05-11")).toEqual({ present: 1, absent: 1, late: 0, recordedClasses: 1 });
    expect(getStudentsNeedingFollowUp(students, records)).toEqual([
      { studentId: "s-2", fullName: "Bikash Rai", classNumber: 1, absent: 1, late: 0 },
      { studentId: "s-3", fullName: "Chanda Rai", classNumber: 2, absent: 0, late: 1 },
    ]);
  });
});
