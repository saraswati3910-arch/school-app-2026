import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";

import { buildClassLedgerExcelBase64, buildClassLedgerExcelHtml, buildStudentLedgerExcelBase64 } from "../lib/exam-export-builders";
import { calculateWeightedExamResult } from "../lib/school-data";

describe("student ledger Excel export", () => {
  it("includes subject full marks, obtained marks, percentage, grade, and result", () => {
    const base64 = buildStudentLedgerExcelBase64({
      schoolName: "Shree Saraswati Secondary School",
      schoolAddress: "Kanakai-2, Jamunabari, Jhapa",
      student: {
        id: "s-1",
        fullName: "Asha Rai",
        classNumber: 5,
        dateOfBirth: "2075-01-01",
        parentNames: "Parent",
        guardianName: "Guardian",
        guardianPhone: "9800000000",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      term: "First Term",
      subjects: [
        { id: "math", classNumber: 5, name: "Mathematics", fullMarks: 75, passMarks: 26, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
      ],
      marks: { math: 40 },
      result: { obtainedMarks: 40, fullMarks: 50, percentage: 80, grade: "A", gpa: 3.6, passed: true, enteredSubjects: 1 },
    });
    const workbook = XLSX.read(base64, { type: "base64" });
    const rows = XLSX.utils.sheet_to_json<string[]>(workbook.Sheets["Student Ledger"], { header: 1 });

    expect(workbook.SheetNames).toEqual(["Student Ledger"]);
    expect(rows).toContainEqual(["Mathematics", 50, 17.33, 40, "A", 3.6, "Pass"]);
    expect(rows).toContainEqual(["Percentage", "80%"]);
    expect(rows).toContainEqual(["GPA", "3.60"]);
    expect(rows).toContainEqual(["Result", "Pass"]);
  });
});

describe("class-wise marks ledger Excel export", () => {
  it("includes all class students and computed result columns for the selected term", () => {
    const base64 = buildClassLedgerExcelBase64({
      schoolName: "Shree Saraswati Secondary School",
      schoolAddress: "Kanakai-2, Jamunabari, Jhapa",
      classNumber: 5,
      term: "First Term",
      subjects: [
        { id: "math", classNumber: 5, name: "Mathematics", fullMarks: 75, passMarks: 26, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
        { id: "science", classNumber: 5, name: "Science", fullMarks: 50, passMarks: 18, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
      ],
      students: [
        { id: "s-1", fullName: "Asha Rai", classNumber: 5, dateOfBirth: "2075-01-01", parentNames: "Parent", guardianName: "Guardian A", guardianPhone: "9800000000", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
        { id: "s-2", fullName: "Bikash Limbu", classNumber: 5, dateOfBirth: "2075-02-01", parentNames: "Parent", guardianName: "Guardian B", guardianPhone: "9800000001", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
      ],
      examRecords: [
        { id: "r-1", studentId: "s-1", classNumber: 5, term: "First Term", marks: { math: 40, science: 40 }, updatedAt: "2026-01-01T00:00:00.000Z" },
      ],
    });
    const workbook = XLSX.read(base64, { type: "base64" });
    const rows = XLSX.utils.sheet_to_json<string[]>(workbook.Sheets["Class 5"], { header: 1 });

    expect(workbook.SheetNames).toEqual(["Class 5"]);
    expect(rows[7]).toEqual(["S.N.", "Student name", "Guardian name", "Mathematics / 50", "Science / 50", "Total", "Percentage", "Grade", "GPA", "Result"]);
    expect(rows).toContainEqual([1, "Asha Rai", "Guardian A", 40, 40, "80/100", "80%", "A", "3.60", "Pass"]);
    expect(rows).toContainEqual([2, "Bikash Limbu", "Guardian B", "—", "—", "0/100", "Not calculated", "—", "Not calculated", "Incomplete"]);
  });

  it("embeds the school logo and formatted worksheet styles", () => {
    const html = buildClassLedgerExcelHtml({
      schoolName: "Shree Saraswati Secondary School",
      schoolAddress: "Kanakai-2, Jamunabari, Jhapa",
      classNumber: 5,
      term: "First Term",
      subjects: [],
      students: [],
      examRecords: [],
    });

    expect(html).toContain("data:image/jpeg;base64,");
    expect(html).toContain("Class-wise Academic Marks Ledger");
    expect(html).toContain("background: #102A43");
    expect(html).toContain("@page { size: landscape");
  });
});


describe("direct Class 9 marksheet result", () => {
  it("uses the /75 final mark as the complete result without internal marks", () => {
    const subject = { id: "science", classNumber: 9 as const, name: "Science", fullMarks: 100, passMarks: 35, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
    const record = { id: "r-9", studentId: "s-9", classNumber: 9 as const, term: "First Term" as const, marks: {}, finalMarks: { science: 65 }, updatedAt: "2026-01-01T00:00:00.000Z" };
    const result = calculateWeightedExamResult([subject], 9, record);
    const base64 = buildClassLedgerExcelBase64({
      schoolName: "Shree Saraswati Secondary School", schoolAddress: "Jhapa", classNumber: 9, term: "First Term",
      subjects: [subject],
      students: [{ id: "s-9", fullName: "Asha Rai", classNumber: 9, dateOfBirth: "2072-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" }],
      examRecords: [record],
    });
    const workbook = XLSX.read(base64, { type: "base64" });
    const rows = XLSX.utils.sheet_to_json<string[]>(workbook.Sheets["Class 9"], { header: 1 });
    expect(result).toMatchObject({ obtainedMarks: 65, fullMarks: 75, percentage: 86.67, grade: "A", gpa: 3.6, passed: true, enteredSubjects: 1 });
    expect(rows[7]).toContain("Science / 75");
    expect(rows).toContainEqual([1, "Asha Rai", "Guardian", 65, "65/75", "86.67%", "A", "3.60", "Pass"]);
  });
});
