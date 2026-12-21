# Accounting module implementation plan

Target: Shree Saraswati Secondary School App

## Agreed requirements
- Fee structure is defined per class and academic year.
- A student's account inherits the active fee structure for their class.
- Admin/Principal can apply student-specific discounts or additional charges with a reason.
- Admin and Accountant can record payments and print receipts.
- Receipts support A4 and thermal printer layouts.
- Installments are supported; each payment receives a unique receipt number.
- Reversed payments remain in history and are excluded from paid totals.
- Existing attendance, exam, routine, guardian, and authentication behavior must remain unchanged.
- Web, Android APK, and later Windows desktop builds use the same school workspace data.

## Current isolated foundation
- `lib/accounting.ts` defines fee heads, class fee structures, student adjustments, payments, account summaries, payment validation, and receipt numbering.
- `lib/accounting.test.ts` covers fee totals, reversed payments, overpayment prevention, and receipt numbering.

## Integration work still required
1. Add accounting collections to `SchoolState` and its safe parser/merge logic.
2. Add server-side Zod validation and workspace-scoped tRPC procedures.
3. Enforce Admin/Accountant authorization on the server, not only in the UI.
4. Add accountant role/member management without changing teacher/guardian permissions.
5. Add Accounting screens: dashboard, fee heads, class fee setup, student ledger, payment entry, due list, reports.
6. Generate printable A4 and 58/80mm thermal receipts with school identity and receipt audit data.
7. Add tests for access control, workspace isolation, concurrency-safe receipt numbering, and migration/backward compatibility.
8. Run typecheck, lint, tests, web build, and Android build before release.

## Data integrity rules
- Never silently delete a posted payment.
- Corrections use a reversal record with actor, timestamp, and reason.
- Receipt sequence allocation must be atomic on the server before production use.
- All monetary values are stored as whole Nepalese rupees in the initial release.
- Student adjustments require a reason and the approving account identity.
- All reads and writes are scoped to the active school workspace.
- Existing app state must remain readable when accounting fields are absent (older APKs and backups).
