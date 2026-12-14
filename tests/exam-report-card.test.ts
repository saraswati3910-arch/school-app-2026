import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { buildStudentReportCardPdfBase64 } from "../lib/exam-report-card-builders";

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
      marks: { math: 82 },
      result: { obtainedMarks: 82, fullMarks: 100, percentage: 82, grade: "A", gpa: 3.6, passed: true, enteredSubjects: 1 },
    });
    const document = await PDFDocument.load(Buffer.from(base64, "base64"));

    expect(document.getPageCount()).toBe(1);
    expect(base64.length).toBeGreaterThan(1000);
  });
});
