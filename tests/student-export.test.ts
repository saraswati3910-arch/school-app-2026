import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";

import { buildClassStudentDetailsExcelBase64 } from "../lib/student-export-builders";

const updatedAt = "2026-08-27T10:00:00.000Z";

describe("class-wise student details Excel export", () => {
  it("includes a complete class register with family contact fields in alphabetical order", () => {
    const workbookBase64 = buildClassStudentDetailsExcelBase64({
      schoolName: "Shree Saraswati Secondary School",
      schoolAddress: "Kanakai-2, Jamunabari, Jhapa",
      classNumber: 4,
      students: [
        { id: "student-2", fullName: "Bina Rai", classNumber: 4, dateOfBirth: "2072-04-15", parentNames: "Kamal Rai and Maya Rai", guardianName: "Maya Rai", guardianPhone: "9812345678", address: "Jamunabari", notes: "Bus route A", createdAt: updatedAt, updatedAt },
        { id: "student-1", fullName: "Anil Karki", classNumber: 4, dateOfBirth: "2072-02-10", parentNames: "Ramesh Karki and Sita Karki", guardianName: "Sita Karki", guardianPhone: "9800000000", address: "Kanakai-2", notes: undefined, createdAt: updatedAt, updatedAt },
      ],
    });

    const workbook = XLSX.read(workbookBase64, { type: "base64" });
    expect(workbook.SheetNames).toEqual(["Class 4"]);
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets["Class 4"], { header: 1 }) as unknown[][];
    expect(rows[0]).toEqual(["Shree Saraswati Secondary School"]);
    expect(rows[3]).toEqual(["Class-wise Student Details Register"]);
    expect(rows[5]).toEqual(["Total students", 2]);
    expect(rows[7]).toEqual(["S.N.", "Student name", "Class", "Date of birth (B.S.)", "Parent name(s)", "Guardian name", "Guardian phone", "Address", "Notes"]);
    expect(rows[8]).toEqual([1, "Anil Karki", "Class 4", "2072-02-10", "Ramesh Karki and Sita Karki", "Sita Karki", "9800000000", "Kanakai-2", "—"]);
    expect(rows[9]).toEqual([2, "Bina Rai", "Class 4", "2072-04-15", "Kamal Rai and Maya Rai", "Maya Rai", "9812345678", "Jamunabari", "Bus route A"]);
  });
});

  it("creates an overview plus a worksheet for Nursery, KG, and Classes 1 through 10", async () => {
    const { buildConsolidatedStudentDetailsExcelBase64 } = await import("../lib/student-export-builders");
    const workbookBase64 = buildConsolidatedStudentDetailsExcelBase64({
      schoolName: "Shree Saraswati Secondary School",
      schoolAddress: "Kanakai-2, Jamunabari, Jhapa",
      students: [
        { id: "student-10", fullName: "Bina Rai", classNumber: 10, dateOfBirth: "2070-04-15", parentNames: "Kamal Rai", guardianName: "Maya Rai", guardianPhone: "9812345678", address: "Jamunabari", notes: undefined, createdAt: updatedAt, updatedAt },
        { id: "student-2", fullName: "Anil Karki", classNumber: 2, dateOfBirth: "2078-02-10", parentNames: "Ramesh Karki", guardianName: "Sita Karki", guardianPhone: "9800000000", address: "Kanakai-2", notes: "Needs follow-up", createdAt: updatedAt, updatedAt },
      ],
    });
    const workbook = XLSX.read(workbookBase64, { type: "base64" });
    expect(workbook.SheetNames).toEqual(["Overview", "Nursery", "KG", "Class 1", "Class 2", "Class 3", "Class 4", "Class 5", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10"]);
    const overviewRows = XLSX.utils.sheet_to_json(workbook.Sheets.Overview, { header: 1 }) as unknown[][];
    expect(overviewRows[0]).toEqual(["Shree Saraswati Secondary School"]);
    expect(overviewRows[4]).toEqual(["Total students", 2]);
    expect(overviewRows.find((row) => row[0] === "Class 2")).toEqual(["Class 2", 1]);
    expect(overviewRows.find((row) => row[0] === "Class 10")).toEqual(["Class 10", 1]);
    const classTwoRows = XLSX.utils.sheet_to_json(workbook.Sheets["Class 2"], { header: 1 }) as unknown[][];
    expect(classTwoRows[8]).toEqual([1, "Anil Karki", "Class 2", "2078-02-10", "Ramesh Karki", "Sita Karki", "9800000000", "Kanakai-2", "Needs follow-up"]);
  });
