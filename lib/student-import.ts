import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as XLSX from "xlsx";

import type { SchoolClass, Student } from "@/lib/school-data";

export type StudentImportRow = Omit<Student, "id" | "createdAt" | "updatedAt">;

function text(value: unknown) {
  return String(value ?? "").trim();
}

function classNumber(value: unknown): SchoolClass | undefined {
  const raw = text(value).toLowerCase();
  if (raw === "nursery") return -2;
  if (raw === "kg" || raw === "kindergarten") return -1;
  const match = raw.match(/\d+/);
  const number = match ? Number(match[0]) : Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 10 ? number as SchoolClass : undefined;
}

function dateText(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear().toString().padStart(4, "0")}-${(value.getMonth() + 1).toString().padStart(2, "0")}-${value.getDate().toString().padStart(2, "0")}`;
  }
  return text(value);
}

export async function pickStudentWorkbook(defaultClass?: SchoolClass): Promise<StudentImportRow[] | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel", "text/csv"], copyToCacheDirectory: true });
  if (result.canceled || !result.assets[0]) return null;
  const base64 = await FileSystem.readAsStringAsync(result.assets[0].uri, { encoding: FileSystem.EncodingType.Base64 });
  const workbook = XLSX.read(base64, { type: "base64", cellDates: true });
  const rows = workbook.SheetNames
    .filter((sheetName) => sheetName.trim().toLowerCase() !== "overview")
    .flatMap((sheetName) => {
      const sheet = workbook.Sheets[sheetName]!;
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
      const normalizeHeader = (value: unknown) => text(value).toLowerCase().replace(/[^a-z0-9]+/g, "");
      const headerIndex = matrix.findIndex((line) =>
        line.some((cell) => ["studentname", "fullname", "name"].includes(normalizeHeader(cell))),
      );
      if (headerIndex >= 0) {
        const headers = matrix[headerIndex]!.map((cell) => text(cell));
        return matrix.slice(headerIndex + 1).map((line) =>
          Object.fromEntries(headers.map((header, index) => [header, line[index] ?? ""])),
        );
      }
      // Support older school registers that have no header row. The standard
      // student template order is S.N., Student Name, Class, DOB, Father,
      // Mother, Guardian Phone, Address, Notes.
      return matrix
        .filter((line) => line.some((cell) => text(cell) !== ""))
        .map((line) => ({
          "S.N.": line[0] ?? "",
          "Student Name": line[1] ?? "",
          "Class": line[2] ?? sheetName,
          "Date of Birth": line[3] ?? "",
          "Father's Name": line[4] ?? "",
          "Mother's Name": line[5] ?? "",
          "Guardian Phone": line[6] ?? "",
          "Address": line[7] ?? "",
          "Notes": line[8] ?? "",
        }));
    });
  return rows.flatMap((row) => {
    const entries = Object.entries(row);
    const normalized = Object.fromEntries(entries.map(([key, value]) => [key.trim().toLowerCase().replace(/[^a-z0-9]+/g, ""), value]));
    const originalValue = (...fragments: string[]) => entries.find(([key]) => fragments.some((fragment) => key.includes(fragment)))?.[1];
    const fullName = text(normalized.studentname ?? normalized.fullname ?? normalized.name);
    const schoolClass = classNumber(normalized.class ?? normalized.classnumber ?? normalized.grade) ?? defaultClass;
    if (!fullName || schoolClass === undefined) return [];
    const fatherName = text(normalized.fathersname ?? normalized.fathername);
    const motherName = text(normalized.mothersname ?? normalized.mothername);
    return [{ fullName, classNumber: schoolClass, dateOfBirth: dateText(normalized.dateofbirth ?? normalized.dateofbirthbs ?? normalized.dob ?? normalized.birthdate ?? originalValue("जन्म")), parentNames: text(normalized.parentnames ?? normalized.parents) || [fatherName, motherName].filter(Boolean).join(" / "), guardianName: text(normalized.guardianname ?? normalized.guardian) || fatherName, guardianPhone: text(normalized.guardianphone ?? normalized.phone ?? normalized.mobileno ?? normalized.mobile ?? normalized.phonenumber ?? originalValue("मोबाइल", "फोन")), address: text(normalized.address) || text(originalValue("ठेगाना")) || undefined, notes: text(normalized.notes) || undefined, isActive: true }];
  });
}

export function studentImportKey(student: Pick<Student, "fullName" | "classNumber">) {
  return `${student.classNumber}:${student.fullName.trim().toLowerCase().replace(/\s+/g, " ")}`;
}
