import * as XLSX from "xlsx";

import { CLASS_NUMBERS, getClassLabel, type SchoolClass, type Student } from "./school-data";

export type ClassStudentDetailsExport = {
  schoolName: string;
  schoolAddress: string;
  classNumber: SchoolClass;
  students: Student[];
};

export function buildClassStudentDetailsExcelBase64(report: ClassStudentDetailsExport) {
  const students = [...report.students].sort((left, right) => left.fullName.localeCompare(right.fullName));
  const rows = [
    [report.schoolName],
    [report.schoolAddress],
    [],
    ["Class-wise Student Details Register"],
    ["Class", getClassLabel(report.classNumber)],
    ["Total students", students.length],
    [],
    ["S.N.", "Student name", "Class", "Date of birth (B.S.)", "Parent name(s)", "Guardian name", "Guardian phone", "Address", "Notes"],
    ...(students.length ? students.map((student, index) => [
      index + 1,
      student.fullName,
      getClassLabel(student.classNumber),
      student.dateOfBirth || "",
      student.parentNames || "",
      student.guardianName || "",
      student.guardianPhone || "",
      student.address || "",
      student.notes || "",
    ]) : [[1, "", getClassLabel(report.classNumber), "", "", "", "", "", ""]]),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [
    { wch: 7 },
    { wch: 30 },
    { wch: 10 },
    { wch: 19 },
    { wch: 31 },
    { wch: 25 },
    { wch: 20 },
    { wch: 34 },
    { wch: 32 },
  ];
  sheet["!rows"] = [{ hpt: 22 }, { hpt: 18 }, { hpt: 7 }, { hpt: 24 }];
  sheet["!autofilter"] = { ref: `A8:I${Math.max(8, 8 + students.length)}` };
  sheet["!freeze"] = { xSplit: 0, ySplit: 8, topLeftCell: "A9", activePane: "bottomLeft", state: "frozen" };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, getClassLabel(report.classNumber));
  return XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
}

export type ConsolidatedStudentDetailsExport = {
  schoolName: string;
  schoolAddress: string;
  students: Student[];
};

const STUDENT_DETAILS_HEADERS = ["S.N.", "Student name", "Class", "Date of birth (B.S.)", "Parent name(s)", "Guardian name", "Guardian phone", "Address", "Notes"];
const STUDENT_DETAILS_WIDTHS = [{ wch: 7 }, { wch: 30 }, { wch: 10 }, { wch: 19 }, { wch: 31 }, { wch: 25 }, { wch: 20 }, { wch: 34 }, { wch: 32 }];

function studentDetailRow(student: Student, index: number) {
  return [index + 1, student.fullName, getClassLabel(student.classNumber), student.dateOfBirth || "", student.parentNames || "", student.guardianName || "", student.guardianPhone || "", student.address || "", student.notes || ""];
}

function createStudentDetailsSheet(schoolName: string, schoolAddress: string, classNumber: SchoolClass, students: Student[]) {
  const sortedStudents = [...students].sort((left, right) => left.fullName.localeCompare(right.fullName));
  const rows = [[schoolName], [schoolAddress], [], ["Student Details Register — fill one student per row below"], ["Class", getClassLabel(classNumber)], ["Total students", sortedStudents.length], [], STUDENT_DETAILS_HEADERS, ...(sortedStudents.length ? sortedStudents.map(studentDetailRow) : [[1, "", getClassLabel(classNumber), "", "", "", "", "", ""]])];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = STUDENT_DETAILS_WIDTHS;
  sheet["!rows"] = [{ hpt: 22 }, { hpt: 18 }, { hpt: 7 }, { hpt: 24 }];
  sheet["!autofilter"] = { ref: `A8:I${Math.max(8, 8 + sortedStudents.length)}` };
  sheet["!freeze"] = { xSplit: 0, ySplit: 8, topLeftCell: "A9", activePane: "bottomLeft", state: "frozen" };
  return sheet;
}

export function buildConsolidatedStudentDetailsExcelBase64(report: ConsolidatedStudentDetailsExport) {
  const workbook = XLSX.utils.book_new();
  const sortedStudents = [...report.students].sort((left, right) => left.fullName.localeCompare(right.fullName));
  const overviewRows = [[report.schoolName], [report.schoolAddress], [], ["Consolidated Student Details Register"], ["Total students", sortedStudents.length], [], ["Class", "Students"], ...CLASS_NUMBERS.map((classNumber) => [getClassLabel(classNumber), sortedStudents.filter((student) => student.classNumber === classNumber).length]), [], ["Each class has its own worksheet with complete student and family contact details."]];
  const overview = XLSX.utils.aoa_to_sheet(overviewRows);
  overview["!cols"] = [{ wch: 70 }, { wch: 16 }];
  overview["!rows"] = [{ hpt: 22 }, { hpt: 18 }, { hpt: 7 }, { hpt: 24 }];
  XLSX.utils.book_append_sheet(workbook, overview, "Overview");
  for (const classNumber of CLASS_NUMBERS) {
    XLSX.utils.book_append_sheet(workbook, createStudentDetailsSheet(report.schoolName, report.schoolAddress, classNumber, sortedStudents.filter((student) => student.classNumber === classNumber)), getClassLabel(classNumber));
  }
  return XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
}
