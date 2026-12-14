import { describe, expect, it } from "vitest";

import { calculateExamResult, calculateInternalTotal, calculateSubjectGrade, calculateWeightedExamResult, type ExamSubject } from "../lib/school-data";
import { buildTermComparison } from "../lib/exam-export-builders";

const subjects: ExamSubject[] = [
  { id: "nepali", classNumber: 5, name: "Nepali", fullMarks: 75, passMarks: 26, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
  { id: "math", classNumber: 5, name: "Mathematics", fullMarks: 25, passMarks: 9, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
];

describe("term exam result calculations", () => {
  it("uses configured full marks when calculating total, grade, and GPA", () => {
    expect(calculateExamResult(subjects, { nepali: 60, math: 20 })).toEqual({
      obtainedMarks: 80,
      fullMarks: 100,
      percentage: 80,
      grade: "A",
      gpa: 3.6,
      passed: true,
      enteredSubjects: 2,
    });
  });

  it("calculates each subject's letter grade and grade point automatically", () => {
    expect(calculateSubjectGrade(subjects[0], 60)).toEqual({ percentage: 80, grade: "A", gradePoint: 3.6, passed: true });
    expect(calculateSubjectGrade(subjects[1], 8)).toEqual({ percentage: 32, grade: "NG", gradePoint: 0, passed: false });
  });

  it("requires every subject to meet its editable pass mark before showing pass", () => {
    expect(calculateExamResult(subjects, { nepali: 60, math: 8 })).toMatchObject({
      percentage: 68,
      grade: "B",
      gpa: 1.8,
      passed: false,
    });
    expect(calculateExamResult(subjects, { nepali: 60 })).toMatchObject({
      fullMarks: 75,
      enteredSubjects: 1,
      passed: false,
    });
  });
});


describe("weighted internal and external/final results", () => {
  const weightedSubject = { ...subjects[0], classNumber: 6 as const, fullMarks: 100, passMarks: 35 };
  it("uses 50/50 for Classes 6-8 and calculates GPA from weighted results", () => {
    expect(calculateWeightedExamResult([weightedSubject], 6, { marks: {}, internalMarks: { nepali: 80 }, externalMarks: { nepali: 60 } })).toMatchObject({ obtainedMarks: 70, percentage: 70, grade: "B+", gpa: 3.2, passed: true, enteredSubjects: 1 });
  });
  it("uses 25/75 for Classes 9-10 and leaves missing components pending", () => {
    expect(calculateWeightedExamResult([weightedSubject], 9, { marks: {}, internalMarks: { nepali: 80 }, finalMarks: { nepali: 60 } })).toMatchObject({ obtainedMarks: 65, percentage: 65, grade: "B", gpa: 2.8, passed: true });
    expect(calculateWeightedExamResult([weightedSubject], 9, { marks: {}, internalMarks: { nepali: 80 } })).toMatchObject({ percentage: null, gpa: null, enteredSubjects: 0 });
  });

  it("derives the internal total only when participation, project, and practical are all entered", () => {
    expect(calculateInternalTotal({ marks: {}, participationMarks: { nepali: 10 }, projectMarks: { nepali: 15 }, practicalMarks: { nepali: 20 } }, "nepali")).toBe(45);
    expect(calculateInternalTotal({ marks: {}, participationMarks: { nepali: 10 }, projectMarks: { nepali: 15 } }, "nepali")).toBeUndefined();
  });

  it("returns pending term comparison results without inventing yearly GPA", () => {
    const records = [{ id: "first", studentId: "student-1", classNumber: 6 as const, term: "First Term" as const, marks: {}, internalMarks: { nepali: 80 }, externalMarks: { nepali: 60 }, updatedAt: "2026-01-01T00:00:00.000Z" }];
    const comparison = buildTermComparison([weightedSubject], 6, records);
    expect(comparison.first.gpa).toBe(3.2);
    expect(comparison.second.gpa).toBeNull();
    expect(comparison.yearly.gpa).toBeNull();
  });
});
