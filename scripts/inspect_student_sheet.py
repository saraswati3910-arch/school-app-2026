from pathlib import Path

from openpyxl import load_workbook


SOURCE = Path("/home/ubuntu/upload/StudentDetails.xlsx")
workbook = load_workbook(SOURCE, read_only=True, data_only=True)

for worksheet in workbook.worksheets:
    rows = worksheet.iter_rows(values_only=True)
    header = next(rows, None)
    print(f"SHEET: {worksheet.title}")
    print(f"DIMENSIONS: {worksheet.max_row} rows x {worksheet.max_column} columns")
    print("HEADER:", list(header) if header else None)
    print("SAMPLE:")
    for index, row in enumerate(rows, start=1):
        print(list(row))
        if index >= 12:
            break
    print("---")
