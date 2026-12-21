import type { SchoolClass } from "./school-data";

/**
 * Accounting domain model. These records are stored in the school's shared
 * workspace state in a later integration step; they deliberately do not alter
 * the existing student, attendance, exam, or guardian records.
 */

export type FeeHead = {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ClassFeeItem = {
  feeHeadId: string;
  amount: number;
  frequency: "one_time" | "monthly" | "termly" | "yearly";
};

export type ClassFeeStructure = {
  id: string;
  classNumber: SchoolClass;
  academicYear: string;
  items: ClassFeeItem[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type StudentFeeAdjustment = {
  id: string;
  studentId: string;
  feeHeadId: string;
  academicYear: string;
  kind: "discount" | "additional_charge";
  amount: number;
  reason: string;
  approvedBy: string;
  createdAt: string;
};

export type FeePaymentMethod = "cash" | "bank" | "online" | "cheque";

export type FeePayment = {
  id: string;
  receiptNumber: string;
  studentId: string;
  academicYear: string;
  paidAt: string;
  method: FeePaymentMethod;
  amount: number;
  receivedBy: string;
  note?: string;
  /** Reversals are separate entries; a posted payment is never silently deleted. */
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
};

export type FeeAccountSummary = {
  baseCharges: number;
  additionalCharges: number;
  discounts: number;
  totalDue: number;
  paid: number;
  balance: number;
};

export function validateMoney(value: number, field = "Amount"): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${field} must be a non-negative whole number of rupees.`);
  }
}

export function summarizeFeeAccount(
  classItems: ClassFeeItem[],
  adjustments: StudentFeeAdjustment[],
  payments: FeePayment[],
  studentId: string,
  academicYear: string,
): FeeAccountSummary {
  const baseCharges = classItems.reduce((sum, item) => {
    validateMoney(item.amount, "Class fee");
    return sum + item.amount;
  }, 0);

  const relevantAdjustments = adjustments.filter(
    (item) => item.studentId === studentId && item.academicYear === academicYear,
  );
  const additionalCharges = relevantAdjustments
    .filter((item) => item.kind === "additional_charge")
    .reduce((sum, item) => {
      validateMoney(item.amount, "Additional charge");
      return sum + item.amount;
    }, 0);
  const discounts = relevantAdjustments
    .filter((item) => item.kind === "discount")
    .reduce((sum, item) => {
      validateMoney(item.amount, "Discount");
      return sum + item.amount;
    }, 0);

  const totalDue = Math.max(0, baseCharges + additionalCharges - discounts);
  const paid = payments
    .filter(
      (item) =>
        item.studentId === studentId &&
        item.academicYear === academicYear &&
        !item.reversedAt,
    )
    .reduce((sum, item) => {
      validateMoney(item.amount, "Payment");
      return sum + item.amount;
    }, 0);

  return {
    baseCharges,
    additionalCharges,
    discounts,
    totalDue,
    paid,
    balance: Math.max(0, totalDue - paid),
  };
}

export function validateFeePayment(
  amount: number,
  summary: FeeAccountSummary,
): void {
  validateMoney(amount, "Payment");
  if (amount <= 0) throw new Error("Payment must be greater than zero.");
  if (amount > summary.balance) {
    throw new Error("Payment cannot be greater than the outstanding balance.");
  }
}

export function nextReceiptNumber(sequence: number, year: string): string {
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new Error("Receipt sequence must be a positive whole number.");
  }
  const safeYear = year.trim().replace(/[^a-zA-Z0-9-]/g, "");
  if (!safeYear) throw new Error("Academic year is required.");
  return `FEE-${safeYear}-${String(sequence).padStart(6, "0")}`;
}
