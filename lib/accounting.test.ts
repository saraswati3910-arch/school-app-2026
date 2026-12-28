import { describe, expect, it } from "vitest";
import {
  nextReceiptNumber,
  formatCoveredNepaliMonths,
  reverseFeePayment,
  summarizeFeeAccount,
  validateFeePayment,
  type ClassFeeItem,
  type FeePayment,
  type StudentFeeAdjustment,
} from "./accounting";

const classItems: ClassFeeItem[] = [
  { feeHeadId: "monthly", amount: 1000, frequency: "monthly", periods: 12 },
  { feeHeadId: "exam", amount: 500, frequency: "termly", periods: 3 },
];
const adjustments: StudentFeeAdjustment[] = [
  {
    id: "discount-1",
    studentId: "student-1",
    feeHeadId: "monthly",
    academicYear: "2083",
    kind: "discount",
    amount: 300,
    reason: "Scholarship",
    approvedBy: "admin@example.com",
    createdAt: "2026-12-21T00:00:00.000Z",
    updatedAt: "2026-12-21T00:00:00.000Z",
  },
];
const payments: FeePayment[] = [
  {
    id: "payment-1",
    receiptNumber: "FEE-2083-000001",
    studentId: "student-1",
    academicYear: "2083",
    paidAt: "2026-12-21T00:00:00.000Z",
    method: "cash",
    amount: 700,
    receivedBy: "accountant@example.com",
    updatedAt: "2026-12-21T00:00:00.000Z",
  },
  {
    id: "payment-2",
    receiptNumber: "FEE-2083-000002",
    studentId: "student-1",
    academicYear: "2083",
    paidAt: "2026-12-21T00:00:00.000Z",
    method: "cash",
    amount: 200,
    receivedBy: "accountant@example.com",
    reversedAt: "2026-12-21T01:00:00.000Z",
    reversedBy: "admin@example.com",
    reversalReason: "Duplicate entry",
    updatedAt: "2026-12-21T01:00:00.000Z",
  },
];

describe("accounting fee calculations", () => {
  it("applies class charges, student discount, and non-reversed payments", () => {
    expect(summarizeFeeAccount(classItems, adjustments, payments, "student-1", "2083")).toEqual({
      baseCharges: 13500,
      additionalCharges: 0,
      discounts: 300,
      totalDue: 13200,
      paid: 700,
      balance: 12500,
    });
  });

  it("rejects a payment greater than the balance", () => {
    const summary = summarizeFeeAccount(classItems, adjustments, payments, "student-1", "2083");
    expect(() => validateFeePayment(12501, summary)).toThrow(/outstanding balance/);
    expect(() => validateFeePayment(12500, summary)).not.toThrow();
  });

  it("formats allocated Nepali months in calendar order", () => {
    expect(formatCoveredNepaliMonths(["Jestha", "Baisakh"])).toBe("बैशाख, जेठ");
    expect(formatCoveredNepaliMonths([])).toBe("Not specified");
  });

  it("creates readable sequential receipt numbers", () => {
    expect(nextReceiptNumber(12, "2083")).toBe("FEE-2083-000012");
  });

  it("requires a reason and does not allow a second payment reversal", () => {
    const original = payments[0];
    expect(() => reverseFeePayment(original, "  ", "admin@example.com")).toThrow(/reason is required/);
    const reversed = reverseFeePayment(original, "Duplicate receipt", "admin@example.com", "2026-12-21T02:00:00.000Z");
    expect(reversed.reversalReason).toBe("Duplicate receipt");
    expect(reversed.amount).toBe(original.amount);
    expect(() => reverseFeePayment(reversed, "Second attempt", "admin@example.com")).toThrow(/already been reversed/);
  });
});
