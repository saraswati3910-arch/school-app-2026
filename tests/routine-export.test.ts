import { PDFDocument } from "pdf-lib";
import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";

import { buildProxyHistoryExcelBase64, buildProxyHistoryPdfBase64, buildProxyScheduleExcelBase64, buildProxySchedulePdfBase64, buildRoutineExcelBase64, buildRoutinePdfBase64 } from "../lib/routine-export-builders";

describe("routine and proxy schedule exports", () => {
  it("builds a class routine workbook and PDF", async () => {
    const report = { schoolName: "Shree Saraswati Secondary School", schoolAddress: "Kanakai-2, Jamunabari, Jhapa", classNumber: 3, term: "Term 1", day: "Monday", rows: [{ period: "1", time: "10:10-10:50", subject: "Nepali", teachers: "Chandra" }] };
    const workbook = XLSX.read(buildRoutineExcelBase64(report), { type: "base64" });
    const pdf = await PDFDocument.load(Uint8Array.from(Buffer.from(await buildRoutinePdfBase64(report), "base64")));
    expect(workbook.SheetNames).toEqual(["Class Routine"]);
    expect(workbook.Sheets["Class Routine"].A5.v).toBe("Period");
    expect(pdf.getPageCount()).toBeGreaterThan(0);
  });

  it("builds a daily proxy schedule workbook and PDF", async () => {
    const report = { schoolName: "Shree Saraswati Secondary School", schoolAddress: "Kanakai-2, Jamunabari, Jhapa", date: "2083-05-11", rows: [{ classNumber: 3, term: "Term 1", day: "Monday", period: "2", time: "10:50-11:30", subject: "Science", absentTeacher: "Chandra", coverTeacher: "Mitra" }] };
    const workbook = XLSX.read(buildProxyScheduleExcelBase64(report), { type: "base64" });
    const pdf = await PDFDocument.load(Uint8Array.from(Buffer.from(await buildProxySchedulePdfBase64(report), "base64")));
    expect(workbook.SheetNames).toEqual(["Proxy Schedule"]);
    expect(workbook.Sheets["Proxy Schedule"].A5.v).toBe("Class");
    expect(pdf.getPageCount()).toBeGreaterThan(0);
  });

  it("builds a date-wise saved proxy history workbook with summary and detail sheets", () => {
    const report = {
      schoolName: "Shree Saraswati Secondary School",
      schoolAddress: "Kanakai-2, Jamunabari, Jhapa",
      rows: [
        { date: "2083-05-12", classNumber: 4, term: "Term 1", day: "Tuesday", period: "1", time: "10:10-10:50", subject: "English", absentTeacher: "Chandra", coverTeacher: "Mitra" },
        { date: "2083-05-11", classNumber: 3, term: "Term 1", day: "Monday", period: "2", time: "10:50-11:30", subject: "Science", absentTeacher: "Laxmi", coverTeacher: "Sita" },
      ],
    };
    const workbook = XLSX.read(buildProxyHistoryExcelBase64(report), { type: "base64" });
    expect(workbook.SheetNames).toEqual(["Date summary", "All proxy details"]);
    expect(workbook.Sheets["Date summary"].A5.v).toBe("Date (B.S.)");
    expect(workbook.Sheets["All proxy details"].A5.v).toBe("Date (B.S.)");
    expect(workbook.Sheets["All proxy details"].A6.v).toBe("2083-05-12");
    expect(workbook.Sheets["All proxy details"].I6.v).toBe("Mitra");
  });

  it("builds a printable date-wise saved proxy history PDF", async () => {
    const report = {
      schoolName: "Shree Saraswati Secondary School",
      schoolAddress: "Kanakai-2, Jamunabari, Jhapa",
      rows: [
        { date: "2083-05-12", classNumber: 4, term: "Term 1", day: "Tuesday", period: "1", time: "10:10-10:50", subject: "English", absentTeacher: "Chandra", coverTeacher: "Mitra" },
        { date: "2083-05-11", classNumber: 3, term: "Term 1", day: "Monday", period: "2", time: "10:50-11:30", subject: "Science", absentTeacher: "Laxmi", coverTeacher: "Sita" },
      ],
    };
    const pdf = await PDFDocument.load(Uint8Array.from(Buffer.from(await buildProxyHistoryPdfBase64(report), "base64")));
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getPage(0).getSize().width).toBe(842);
    expect(pdf.getPage(0).getSize().height).toBe(595);
  });
});
