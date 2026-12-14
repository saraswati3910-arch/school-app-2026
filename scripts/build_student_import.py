from datetime import date, datetime
import json
from pathlib import Path

from openpyxl import load_workbook


SOURCE = Path("/home/ubuntu/upload/StudentDetails.xlsx")
OUTPUT = Path(__file__).resolve().parents[1] / "lib" / "imported-students.ts"
CLASS_SHEETS = {
    "१": 1,
    "२": 2,
    "३": 3,
    "४": 4,
    "५": 5,
    "६": 6,
    "७": 7,
    "८": 8,
    "९": 9,
    "१०": 10,
}
IMPORT_TIMESTAMP = "2026-08-27T00:00:00.000Z"
NEPALI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")


def value_text(value):
    if value is None:
        return ""
    if isinstance(value, (datetime, date)):
        return value.strftime("%Y-%m-%d")
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def header_text(value):
    return value_text(value).lower().replace(" ", "").replace(".", "").replace("'", "")


def find_column(headers, candidates):
    for index, header in enumerate(headers):
        normalized = header_text(header)
        if any(candidate in normalized for candidate in candidates):
            return index
    return None


def value_at(row, index):
    if index is None or index >= len(row):
        return ""
    return value_text(row[index])


def header_row_index(rows):
    for index, row in enumerate(rows[:10]):
        headers = [header_text(value) for value in row]
        if any("nameofstudents" in header or "जन्ममिति" in header for header in headers):
            return index
    return None


def is_student_row(row):
    if not row:
        return False
    serial = value_text(row[0])
    return serial.isdigit() and len(row) > 1 and bool(value_text(row[1]))


def normalize_phone(value):
    return value.translate(NEPALI_DIGITS)


workbook = load_workbook(SOURCE, read_only=True, data_only=True)
students = []
summary = {}

for sheet_name, class_number in CLASS_SHEETS.items():
    worksheet = workbook[sheet_name]
    rows = list(worksheet.iter_rows(values_only=True))
    detected_header_index = header_row_index(rows)
    headers = rows[detected_header_index] if detected_header_index is not None else []
    data_rows = rows[detected_header_index + 1 :] if detected_header_index is not None else rows

    name_index = find_column(headers, ["nameofstudents"])
    date_of_birth_index = find_column(headers, ["जन्ममिति"])
    guardian_index = find_column(headers, ["guardian"])
    father_index = find_column(headers, ["father"])
    mother_index = find_column(headers, ["mother"])
    phone_index = find_column(headers, ["मोबाइल", "mobile"])
    address_index = find_column(headers, ["ठेगाना", "address"])

    # Class 7 has no column header row in the supplied sheet; use its observed data order.
    if detected_header_index is None:
        name_index, date_of_birth_index = 1, 3
        father_index, mother_index, phone_index, address_index = 4, 6, 7, 8

    imported_for_class = 0
    for row in data_rows:
        if not is_student_row(row):
            continue

        full_name = value_at(row, name_index if name_index is not None else 1)
        if not full_name:
            continue

        father_name = value_at(row, father_index)
        mother_name = value_at(row, mother_index)
        guardian_name = value_at(row, guardian_index) or father_name
        parent_names = " · ".join(name for name in [father_name, mother_name] if name)

        imported_for_class += 1
        students.append(
            {
                "id": f"import-c{class_number}-{imported_for_class}",
                "fullName": full_name,
                "classNumber": class_number,
                "dateOfBirth": value_at(row, date_of_birth_index),
                "parentNames": parent_names,
                "guardianName": guardian_name,
                "guardianPhone": normalize_phone(value_at(row, phone_index)),
                "address": value_at(row, address_index),
                "createdAt": IMPORT_TIMESTAMP,
                "updatedAt": IMPORT_TIMESTAMP,
            }
        )

    summary[class_number] = imported_for_class

serialized_students = json.dumps(students, ensure_ascii=False, indent=2)
OUTPUT.write_text(
    "import type { Student } from \"@/lib/school-data\";\n\n"
    "export const STUDENT_IMPORT_VERSION = \"student-details-2026-08-27\";\n\n"
    f"export const INITIAL_STUDENTS: Student[] = {serialized_students};\n",
    encoding="utf-8",
)

print(json.dumps({"importedStudents": len(students), "byClass": summary}, ensure_ascii=False))
