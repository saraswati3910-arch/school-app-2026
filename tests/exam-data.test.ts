import { describe, expect, it } from "vitest";

import { calculateExamResult, calculateFinalExamResult, calculateFinalExamSubjectGrade, calculateInternalTotal, calculateSubjectGrade, calculateWeightedExamResult, getDirectExamSubject, getExamComponentMax, getWeightedSubjectMark, usesSplitInternalEvaluation, type ExamSubject } from "../lib/school-data";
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


describe("direct exam results without internal evaluation", () => {
  const subject = { ...subjects[0], classNumber: 6 as const, fullMarks: 100, passMarks: 35 };
  it("uses a direct /50 score for Classes 1–8 and ignores existing internal marks", () => {
    const record = { marks: {}, participationMarks: { nepali: 4 }, practicalMarks: { nepali: 18 }, projectMarks: { nepali: 15 }, internalExamMarks: { nepali: 9 }, externalMarks: { nepali: 40 } };
    expect(getDirectExamSubject(subject, 6)).toMatchObject({ fullMarks: 50, passMarks: 17.5 });
    expect(getWeightedSubjectMark(subject, 6, record)).toBe(40);
    expect(calculateWeightedExamResult([subject], 6, record)).toMatchObject({ obtainedMarks: 40, fullMarks: 50, percentage: 80, grade: "A", gpa: 3.6, passed: true, enteredSubjects: 1 });
  });
  it("uses a direct /75 score for Classes 9–10 and ignores the 25-mark internal components", () => {
    const record = { marks: {}, participationMarks: { nepali: 3 }, projectMarks: { nepali: 14 }, internalExamMarks: { nepali: 5 }, finalMarks: { nepali: 60 } };
    expect(calculateInternalTotal(record, "nepali", 9)).toBe(22);
    expect(getDirectExamSubject(subject, 9)).toMatchObject({ fullMarks: 75, passMarks: 26.25 });
    expect(calculateWeightedExamResult([subject], 9, record)).toMatchObject({ obtainedMarks: 60, fullMarks: 75, percentage: 80, grade: "A", gpa: 3.6, passed: true, enteredSubjects: 1 });
  });
  it("prefers the direct marks saved on the student ledger", () => {
    const record = { marks: { nepali: 25 }, externalMarks: { nepali: 45 }, participationMarks: { nepali: 4 }, internalExamMarks: { nepali: 10 } };
    expect(calculateWeightedExamResult([subject], 6, record)).toMatchObject({ obtainedMarks: 25, fullMarks: 50, percentage: 50, grade: "C+", enteredSubjects: 1 });
  });
  it("keeps the direct score from the external subject-wise entry screen", () => {
    expect(calculateWeightedExamResult([subject], 6, { marks: {}, externalMarks: { nepali: 35 } })).toMatchObject({ obtainedMarks: 35, fullMarks: 50, percentage: 70, grade: "B+", enteredSubjects: 1 });
  });
  it("retains the subject-specific component limits for the optional internal record sheet", () => {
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


describe("Yearly final GPA with internal evaluation", () => {
  it("uses manual internal marks /50 for Classes 1–5 and combines them with the /50 final exam", () => {
    const subject = { ...subjects[0], classNumber: 5 as const, fullMarks: 100, passMarks: 35 };
    const record = { marks: { nepali: 40 }, internalMarks: { nepali: 40 } };
    expect(calculateFinalExamSubjectGrade(subject, 5, record)).toMatchObject({ combinedMark: 80, percentage: 80, grade: "A", gradePoint: 3.6, passed: true });
    expect(calculateFinalExamResult([subject], 5, record)).toMatchObject({ obtainedMarks: 80, fullMarks: 100, percentage: 80, grade: "A", gpa: 3.6, passed: true, enteredSubjects: 1, provisional: false });
  });

  it("combines all completed Class 6–8 internal components /50 with the /50 final exam", () => {
    const subject = { ...subjects[0], classNumber: 6 as const, fullMarks: 100, passMarks: 35, name: "Nepali" };
    const record = { marks: { nepali: 40 }, participationMarks: { nepali: 4 }, practicalMarks: { nepali: 18 }, projectMarks: { nepali: 16 }, internalExamMarks: { nepali: 9 } };
    expect(calculateInternalTotal(record, "nepali", 6)).toBe(47);
    expect(calculateFinalExamSubjectGrade(subject, 6, record)).toMatchObject({ combinedMark: 87, percentage: 87, grade: "A", gradePoint: 3.6, passed: true });
    expect(calculateFinalExamResult([subject], 6, record)).toMatchObject({ obtainedMarks: 87, fullMarks: 100, percentage: 87, grade: "A", gpa: 3.6, passed: true, provisional: false });
  });

  it("combines the Class 9–10 internal /25 with the final /75", () => {
    const subject = { ...subjects[0], classNumber: 9 as const, fullMarks: 100, passMarks: 35 };
    const record = { marks: { nepali: 65 }, participationMarks: { nepali: 3 }, projectMarks: { nepali: 14 }, internalExamMarks: { nepali: 5 } };
    expect(calculateInternalTotal(record, "nepali", 9)).toBe(22);
    expect(calculateFinalExamResult([subject], 9, record)).toMatchObject({ obtainedMarks: 87, fullMarks: 100, percentage: 87, grade: "A", gpa: 3.6, passed: true, provisional: false });
  });

  it("does not calculate a misleading final GPA while an internal or final subject mark is missing", () => {
    const subject = { ...subjects[0], classNumber: 5 as const, fullMarks: 100, passMarks: 35 };
    const partial = calculateFinalExamResult([subject], 5, { marks: { nepali: 40 }, internalMarks: {} });
    expect(partial).toMatchObject({ percentage: null, grade: "—", gpa: null, passed: false, provisional: true });
  });
});
