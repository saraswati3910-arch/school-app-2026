import { describe, expect, it } from "vitest";

import { INITIAL_STUDENTS, STUDENT_IMPORT_VERSION } from "../lib/imported-students";

describe("student spreadsheet import", () => {
  it("imports all provided student records into Nursery and the ten numbered classes", () => {
    const byClass = Object.fromEntries(
      Array.from({ length: 10 }, (_, index) => {
        const classNumber = index + 1;
        return [classNumber, INITIAL_STUDENTS.filter((student) => student.classNumber === classNumber).length];
      }),
    );

    expect(STUDENT_IMPORT_VERSION).toBe("student-details-2026-11-04-nursery");
    expect(INITIAL_STUDENTS).toHaveLength(264);
    expect(byClass).toEqual({ 1: 9, 2: 15, 3: 19, 4: 23, 5: 27, 6: 29, 7: 39, 8: 25, 9: 34, 10: 24 });
  });

  it("keeps a usable English student name and a stable class-specific import ID for every record", () => {
    expect(INITIAL_STUDENTS.every((student) => Boolean(student.fullName.trim()))).toBe(true);
    expect(new Set(INITIAL_STUDENTS.map((student) => student.id)).size).toBe(INITIAL_STUDENTS.length);
    expect(INITIAL_STUDENTS.every((student) => student.classNumber === -2 ? student.id.startsWith("import-nursery-") : student.id.startsWith(`import-c${student.classNumber}-`))).toBe(true);
  });
});
