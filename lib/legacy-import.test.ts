import { describe, expect, it } from "vitest";
import { EMPTY_SCHOOL_STATE, type SchoolState } from "./school-data";
import { parseLegacyBackup, planLegacyImport } from "./legacy-import";

const stamp = "2026-12-20T10:00:00.000Z";

const student = (id: string, fullName: string, guardianPhone: string) => ({
  id, fullName, guardianPhone, classNumber: 5 as const, dateOfBirth: "", parentNames: "Parent",
  guardianName: "Parent", createdAt: stamp, updatedAt: stamp,
});

describe("safe legacy data import", () => {
  it("keeps current data, retains old records with ID collisions, and remaps their references", () => {
    const current: SchoolState = {
      ...EMPTY_SCHOOL_STATE,
      students: [student("student-1", "Current Student", "9800000001")],
      examSubjects: [{ id: "subject-1", classNumber: 5, name: "Mathematics", fullMarks: 100, passMarks: 40, createdAt: stamp, updatedAt: stamp }],
      attendanceRecords: [{
        id: "attendance-current", date: "2026-12-20", classNumber: 5, marks: { "student-1": "present" },
        updatedAt: stamp,
      }],
    };
    const legacy: SchoolState = {
      ...EMPTY_SCHOOL_STATE,
      students: [student("student-1", "Legacy Student", "9800000002")],
      examSubjects: [{ id: "subject-1", classNumber: 5, name: "Science", fullMarks: 100, passMarks: 40, createdAt: stamp, updatedAt: stamp }],
      attendanceRecords: [{
        id: "attendance-old", date: "2026-12-20", classNumber: 5, marks: { "student-1": "absent" },
        updatedAt: stamp,
      }],
      examRecords: [{
        id: "exam-old", studentId: "student-1", classNumber: 5, term: "Yearly",
        marks: { "subject-1": 78 }, updatedAt: stamp,
      }],
    };

    const plan = planLegacyImport(current, legacy, "a1b2c3d4");
    expect(plan.totalAdded).toBeGreaterThanOrEqual(3);
    expect(plan.state.students).toHaveLength(2);
    expect(plan.state.students.find((item) => item.fullName === "Current Student")?.id).toBe("student-1");
    const importedStudent = plan.state.students.find((item) => item.fullName === "Legacy Student");
    const importedSubject = plan.state.examSubjects.find((item) => item.name === "Science");
    expect(importedStudent?.id).not.toBe("student-1");
    expect(importedSubject?.id).not.toBe("subject-1");
    const attendance = plan.state.attendanceRecords[0];
    expect(attendance.marks["student-1"]).toBe("present");
    expect(attendance.marks[importedStudent!.id]).toBe("absent");
    const importedExam = plan.state.examRecords.find((item) => item.studentId === importedStudent!.id);
    expect(importedExam?.marks[importedSubject!.id]).toBe(78);
  });

  it("maps the same student to the current record when the guardian phone matches", () => {
    const current: SchoolState = { ...EMPTY_SCHOOL_STATE, students: [student("new-id", "A Student", "9800000001")] };
    const legacy: SchoolState = { ...EMPTY_SCHOOL_STATE, students: [student("old-id", "A Student", "9800000001")] };
    const plan = planLegacyImport(current, legacy, "e5f6a7b8");
    expect(plan.state.students).toHaveLength(1);
    expect(plan.counts.students).toEqual({ added: 0, matched: 1 });
  });

  it("recognizes wrapped app backups and makes a repeated import idempotent", () => {
    const parsed = parseLegacyBackup(JSON.stringify({ exportedAt: stamp, data: { state: { students: [student("old-1", "Old Student", "9800000003")] } } }));
    const first = planLegacyImport(EMPTY_SCHOOL_STATE, parsed.state, parsed.sourceFingerprint);
    const second = planLegacyImport(first.state, parsed.state, parsed.sourceFingerprint);
    expect(first.state.students).toHaveLength(1);
    expect(second.totalAdded).toBe(0);
    expect(second.state.students).toHaveLength(1);
  });

  it("rejects invalid or empty files instead of silently importing an empty register", () => {
    expect(() => parseLegacyBackup("not json")).toThrow(/valid JSON/);
    expect(() => parseLegacyBackup(JSON.stringify({ state: { students: [] } }))).toThrow(/no school records/);
  });
});
