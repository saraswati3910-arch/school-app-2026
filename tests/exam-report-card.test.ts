import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { buildFinalGpaOnlyPdfBase64, buildInternalEvaluationSheetPdfBase64, buildStudentReportCardPdfBase64 } from "../lib/exam-report-card-builders";
import { calculateFinalExamResult } from "../lib/school-data";

describe("student report card PDF", () => {
  it("creates a readable report card with term result data", async () => {
    const base64 = await buildStudentReportCardPdfBase64({
      schoolName: "Shree Saraswati Secondary School",
      schoolAddress: "Kanakai-2, Jamunabari, Jhapa",
      student: {
        id: "s-1", fullName: "Asha Rai", classNumber: 5, dateOfBirth: "2075-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
      },
      term: "First Term",
      subjects: [
        { id: "math", classNumber: 5, name: "Mathematics", fullMarks: 100, passMarks: 35, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
      ],
      marks: { math: 41 },
      result: { obtainedMarks: 41, fullMarks: 50, percentage: 82, grade: "A", gpa: 3.6, passed: true, enteredSubjects: 1 },
    });
    const document = await PDFDocument.load(Buffer.from(base64, "base64"));

    expect(document.getPageCount()).toBe(1);
    expect(base64.length).toBeGreaterThan(1000);
  });
});


describe("internal evaluation average sheet PDF", () => {
  it("creates a student-wise Class 6 internal component and average sheet", async () => {
    const base64 = await buildInternalEvaluationSheetPdfBase64({
      schoolName: "Shree Saraswati Secondary School",
      schoolAddress: "Jhapa",
      student: { id: "s-6", fullName: "Asha Rai", classNumber: 6, dateOfBirth: "2074-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
      term: "First Term",
      subjects: [{ id: "science", classNumber: 6, name: "Science", fullMarks: 100, passMarks: 35, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" }],
      marks: {},
      result: { obtainedMarks: 0, fullMarks: 0, percentage: null, grade: "—", gpa: null, passed: false, enteredSubjects: 0 },
      record: { id: "r-6", studentId: "s-6", classNumber: 6, term: "First Term", marks: {}, participationMarks: { science: 4 }, practicalMarks: { science: 18 }, projectMarks: { science: 16 }, internalExamMarks: { science: 9 }, updatedAt: "2026-01-01T00:00:00.000Z" },
    });
    const document = await PDFDocument.load(Buffer.from(base64, "base64"));
    expect(document.getPageCount()).toBe(1);
    expect(base64.length).toBeGreaterThan(1000);
  });
});


describe("final GPA PDF with internal evaluation", () => {
  it("creates a Yearly final GPA report that uses internal marks without a marks table", async () => {
    const student = { id: "s-5", fullName: "Asha Rai", classNumber: 5 as const, dateOfBirth: "2075-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
    const subjects = [{ id: "math", classNumber: 5 as const, name: "Mathematics", fullMarks: 100, passMarks: 35, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" }];
    const record = { id: "r-5", studentId: student.id, classNumber: 5 as const, term: "Yearly" as const, marks: { math: 40 }, internalMarks: { math: 40 }, updatedAt: "2026-01-01T00:00:00.000Z" };
    const result = calculateFinalExamResult(subjects, 5, record);
    const base64 = await buildFinalGpaOnlyPdfBase64({
      schoolName: "Shree Saraswati Secondary School",
      schoolAddress: "Jhapa",
      student,
      term: "Yearly",
      subjects,
      marks: record.marks,
      record,
      result,
    });
    const document = await PDFDocument.load(Buffer.from(base64, "base64"));
    expect(document.getPageCount()).toBe(1);
    expect(result).toMatchObject({ gpa: 3.6, grade: "A", provisional: false });
    expect(base64.length).toBeGreaterThan(1000);
  });
});
