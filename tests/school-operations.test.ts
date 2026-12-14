import { describe, expect, it } from "vitest";

import { EMPTY_SCHOOL_STATE, type Student } from "../lib/school-data";
import { buildMonthlyAttendanceSummary, findPotentialStudentDuplicates, promoteSchoolState } from "../lib/school-operations";

const stamp = "2026-08-27T00:00:00.000Z";
const student = (id: string, fullName: string, classNumber: 1 | 2 | 10): Student => ({
  id,
  fullName,
  classNumber,
  dateOfBirth: "2075-01-01",
  parentNames: "Parent",
  guardianName: "Guardian",
  guardianPhone: id === "s1" ? "9800000000" : "9811111111",
  createdAt: stamp,
  updatedAt: stamp,
});

describe("school operations", () => {
  it("summarizes a B.S. month and retains guardian contact data", () => {
    const students = [student("s1", "Anil", 1), student("s2", "Bina", 2)];
    const summary = buildMonthlyAttendanceSummary(students, [
      { id: "a1", date: "2083-05-01", classNumber: 1, marks: { s1: "present", s2: "absent" }, updatedAt: stamp },
      { id: "a2", date: "2083-05-02", classNumber: 1, marks: { s1: "late" }, updatedAt: stamp },
      { id: "a3", date: "2083-06-01", classNumber: 1, marks: { s1: "absent" }, updatedAt: stamp },
    ], "2083-05");
    expect(summary.find((row) => row.studentId === "s1")).toMatchObject({ present: 1, absent: 0, late: 1, total: 2, rate: 50, guardianPhone: "9800000000" });
    expect(summary.find((row) => row.studentId === "s2")).toMatchObject({ present: 0, absent: 1, late: 0, total: 1, rate: 0 });
  });

  it("flags a same-class matching student or guardian phone before saving", () => {
    const existing = student("s1", "Anil Karki", 2);
    expect(findPotentialStudentDuplicates([existing], { fullName: "Anil Karki", classNumber: 2, dateOfBirth: "2075-01-01", guardianPhone: "9800000000" })).toEqual([existing]);
    expect(findPotentialStudentDuplicates([existing], { fullName: "Other", classNumber: 1, dateOfBirth: "2075-01-01", guardianPhone: "9800000000" })).toEqual([]);
  });

  it("promotes Classes 1–9, archives Class 10, and keeps historical records", () => {
    const before = { ...EMPTY_SCHOOL_STATE, students: [student("s1", "Anil", 1), student("s10", "Bina", 10)] };
    const after = promoteSchoolState(before, { fromYear: "2083", toYear: "2084", now: stamp, makeId: (prefix) => `${prefix}-1` });
    expect(after.students.find((item) => item.id === "s1")?.classNumber).toBe(2);
    expect(after.students.find((item) => item.id === "s10")?.isActive).toBe(false);
    expect(after.academicYear).toBe("2084");
    expect(after.promotionHistory?.[0]).toMatchObject({ fromYear: "2083", toYear: "2084", promotedStudentIds: ["s1"], graduatingStudentIds: ["s10"] });
    expect(after.activityEntries?.[0].category).toBe("academic-year");
  });
});
