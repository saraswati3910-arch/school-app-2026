# Accounting module implementation status

Target: Shree Saraswati Secondary School App

## Agreed requirements
- Fee structure is defined per class and academic year.
- A student's account inherits the active fee structure for their class.
- Admin/Accountant can manage class fees, student-specific discounts or additional charges with reasons, payments, and receipts.
- Installments are supported; receipt numbers are assigned sequentially by the server.
- Receipts support A4 two-copy (School Copy + Guardian Copy on one A4 page) and thermal layouts.
- Receipt output includes school identity, student/guardian details, a fee/payment summary, and an authorized-signature line.
- Nepali Devanagari text is supported in the generated PDF.
- Existing attendance, exam, routine, guardian, and authentication behavior must remain unchanged.
- Web, Android APK, and later Windows desktop builds use the same school workspace data.

## Implemented on `feature/accounting-module`
- Accounting data types, safe parser defaults, merge logic, and state fingerprints for fee heads, class fee structures, student adjustments, and fee payments.
- Annual fee calculation for one-time, monthly, termly, and yearly items; student discounts/additional charges; balance calculation; and overpayment validation.
- Accountant workspace role in member assignment, login activity, schema, and database migration.
- Server-side Accountant authorization and restricted student-data projection. Accountant sync writes only accounting collections; other school registers remain server-authoritative.
- Server-side validation of students, fee heads, adjustments, and payments. Accountant cannot edit or delete a posted payment or adjustment.
- Sequential receipt numbers are allocated while the school workspace state row is locked.
- Accounting screen with fee heads, class fee schedules, student ledger, adjustments, installment entry, payment history, and class due list.
- A4 two-copy and thermal PDF receipt export; Devanagari font is embedded in the PDF.
- Unit tests cover annual fee totals, discounts, reversed payments, overpayment validation, receipt numbering, legacy ID collisions, duplicate import protection, and safe record matching.
- Administrator-only payment reversal UI requires a reason, retains the original receipt/payment record, and displays who reversed it and why.
- Administrator-only old-app migration screen accepts compatible JSON backups, previews record counts, and sends the import to the server.
- The server reconciles the current device state with Cloud, saves a pre-import cloud backup, then merges old records without deleting current records. Repeated imports of the exact same file are detected by a stable fingerprint.
- Legacy import matches students using the existing ID plus class/name, or a matching guardian phone and class/name; conflicting IDs are remapped. Existing student values and exam marks take priority, while missing old attendance marks and exam-mark fields are filled in.
- The source JSON file is read-only and is not modified or deleted by the import flow.

## Remaining before release
1. Apply and verify the Accountant-role database migration in a staging/production database.
2. Test Admin and Accountant sign-in, authorization, and workspace isolation using actual school accounts.
3. Print and inspect A4 two-copy receipts and thermal receipts on the school's real printers, including Nepali student/guardian names.
4. Build and test the Android APK. The Windows desktop build remains a separate later packaging step.
5. Test payment reversal with an actual administrator account and verify the audit trail and updated student balance.
6. Obtain a JSON export from the previous school app and verify its real data shape before importing any production records. The first importer supports backups with the same school-state array structure (including common state/data wrappers); an older app with a different JSON, Excel, or CSV layout must be mapped and tested against a copy first.
7. Test the legacy import with a copy of the old backup, verify student matching and historical attendance/exam/fee records, then retain the old app and its backup until the school signs off on the new register.

## Data integrity rules
- Never silently delete a posted payment.
- Accountant cannot alter or remove an existing posted payment; server checks the original receipt fields.
- Receipt sequence allocation is atomic within the workspace state transaction.
- All monetary values are whole Nepalese rupees.
- Student adjustments require a reason and approving account identity.
- All reads and writes are scoped to the active school workspace.
- Older app state and backups remain readable when accounting fields are absent.
- Legacy import is additive only: it never clears current arrays or imports old deletion tombstones. Conflicting IDs are remapped; matching data is kept rather than overwritten.
- Each imported source fingerprint is stored to prevent importing the same JSON file twice. A cloud pre-import snapshot is created before any merge.
- The old app is not uninstalled or changed by the importer. The original export file should be retained until the migrated register is fully verified.