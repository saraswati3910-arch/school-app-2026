import { describe, expect, it } from "vitest";

import { calculateExamResult, calculateInternalTotal, calculateSubjectGrade, calculateWeightedExamResult, getExamComponentMax, usesSplitInternalEvaluation, type ExamSubject } from "../lib/school-data";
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


describe("CDC internal and external exam results", () => {
  const subject = { ...subjects[0], classNumber: 6 as const, fullMarks: 100, passMarks: 35 };
  it("adds all four Classes 6–8 internal components to external marks", () => {
    const record = { marks: {}, participationMarks: { nepali: 4 }, practicalMarks: { nepali: 18 }, projectMarks: { nepali: 15 }, internalExamMarks: { nepali: 9 }, externalMarks: { nepali: 42 } };
    expect(calculateInternalTotal(record, "nepali", 6)).toBe(46);
    expect(calculateWeightedExamResult([subject], 6, record)).toMatchObject({ obtainedMarks: 88, fullMarks: 100, percentage: 88, provisional: false, enteredSubjects: 1 });
  });
  it("calculates a combined 36-mark project/practical internal rubric for other subjects", () => {
    const record = { marks: {}, participationMarks: { nepali: 4 }, projectPracticalMarks: { nepali: 31 }, internalExamMarks: { nepali: 8 }, externalMarks: { nepali: 40 } };
    expect(calculateInternalTotal(record, "nepali", 6)).toBe(43);
    expect(calculateWeightedExamResult([{ ...subject, name: "Social Studies" }], 6, record)).toMatchObject({ obtainedMarks: 83, percentage: 83, provisional: false, enteredSubjects: 1 });
  });
  it("calculates an external-only provisional result for Classes 6–8", () => {
    expect(calculateWeightedExamResult([subject], 6, { marks: {}, externalMarks: { nepali: 40 } })).toMatchObject({ obtainedMarks: 80, percentage: 80, grade: "A", provisional: true, enteredSubjects: 1 });
  });
  it("adds the 25-mark internal structure to the 75-mark external result for Classes 9–10", () => {
    const record = { marks: {}, participationMarks: { nepali: 3 }, projectMarks: { nepali: 14 }, internalExamMarks: { nepali: 5 }, finalMarks: { nepali: 70 } };
    expect(calculateInternalTotal(record, "nepali", 9)).toBe(22);
    expect(calculateWeightedExamResult([subject], 9, record)).toMatchObject({ obtainedMarks: 92, fullMarks: 100, percentage: 92, provisional: false, enteredSubjects: 1 });
  });
  it("calculates an external-only provisional result for Classes 9–10", () => {
    expect(calculateWeightedExamResult([subject], 9, { marks: {}, finalMarks: { nepali: 60 } })).toMatchObject({ obtainedMarks: 80, percentage: 80, provisional: true, enteredSubjects: 1 });
  });
  it("uses subject-specific CDC ceilings for split and combined project/practical rubrics", () => {
    expect(usesSplitInternalEvaluation("Nepali (नेपाली)")).toBe(true);
    expect(usesSplitInternalEvaluation("Science and Technology (विज्ञान तथा प्रविधि)")).toBe(true);
    expect(usesSplitInternalEvaluation("Social Studies and Human Values")).toBe(false);
    expect([getExamComponentMax(6, "participation", "Science and Technology"), getExamComponentMax(6, "practical", "Science and Technology"), getExamComponentMax(6, "project", "Science and Technology"), getExamComponentMax(6, "projectPractical", "Science and Technology"), getExamComponentMax(6, "internalExam", "Science and Technology"), getExamComponentMax(6, "external", "Science and Technology")]).toEqual([4, 20, 16, 0, 10, 50]);
    expect([getExamComponentMax(6, "participation", "Social Studies"), getExamComponentMax(6, "practical", "Social Studies"), getExamComponentMax(6, "project", "Social Studies"), getExamComponentMax(6, "projectPractical", "Social Studies"), getExamComponentMax(6, "internalExam", "Social Studies")]).toEqual([4, 0, 0, 36, 10]);
    expect([getExamComponentMax(9, "participation"), getExamComponentMax(9, "project"), getExamComponentMax(9, "internalExam"), getExamComponentMax(9, "final")]).toEqual([3, 16, 6, 75]);
  });
});


describe("internal evaluation completion", () => {
  it("does not use a stale legacy internal total when one of the new CDC components is missing", () => {
    const record = { marks: {}, internalMarks: { nepali: 45 }, participationMarks: { nepali: 4 }, practicalMarks: { nepali: 20 }, projectMarks: { nepali: 16 } };
    expect(calculateInternalTotal(record, "nepali", 6)).toBeUndefined();
    const combinedRecord = { marks: {}, internalMarks: { nepali: 45 }, participationMarks: { nepali: 4 }, projectPracticalMarks: { nepali: 36 } };
    expect(calculateInternalTotal(combinedRecord, "nepali", 6)).toBeUndefined();
  });
});
