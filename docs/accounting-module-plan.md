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
- Unit tests cover annual fee totals, discounts, reversed payments, overpayment validation, and receipt numbering.

## Remaining before release
1. Apply and verify the Accountant-role database migration in a staging/production database.
2. Test Admin and Accountant sign-in, authorization, and workspace isolation using actual school accounts.
3. Print and inspect A4 two-copy receipts and thermal receipts on the school's real printers, including Nepali student/guardian names.
4. Build and test the Android APK. The Windows desktop build remains a separate later packaging step.
5. Add an administrator-facing payment reversal/correction workflow with a required reason before using reversals operationally.

## Data integrity rules
- Never silently delete a posted payment.
- Accountant cannot alter or remove an existing posted payment; server checks the original receipt fields.
- Receipt sequence allocation is atomic within the workspace state transaction.
- All monetary values are whole Nepalese rupees.
- Student adjustments require a reason and approving account identity.
- All reads and writes are scoped to the active school workspace.
- Older app state and backups remain readable when accounting fields are absent.