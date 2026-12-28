import type { SchoolClass } from "./school-data";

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
  /** Number of billable periods in the selected academic year. */
  periods?: number;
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
  updatedAt: string;
};

export type NepaliMonth = "Baisakh" | "Jestha" | "Asar" | "Shrawan" | "Bhadau" | "Asoj" | "Kartik" | "Mangsir" | "Poush" | "Magh" | "Falgun" | "Chaitra";

export const NEPALI_MONTHS: { value: NepaliMonth; label: string }[] = [
  { value: "Baisakh", label: "बैशाख" }, { value: "Jestha", label: "जेठ" }, { value: "Asar", label: "असार" },
  { value: "Shrawan", label: "साउन" }, { value: "Bhadau", label: "भदौ" }, { value: "Asoj", label: "असोज" },
  { value: "Kartik", label: "कार्तिक" }, { value: "Mangsir", label: "मंसिर" }, { value: "Poush", label: "पुष" },
  { value: "Magh", label: "माघ" }, { value: "Falgun", label: "फागुन" }, { value: "Chaitra", label: "चैत" },
];

/** Formats receipt month allocations in the school's Nepali calendar order. */
export function formatCoveredNepaliMonths(months?: NepaliMonth[]): string {
  if (!months?.length) return "Not specified";
  const selected = new Set(months);
  return NEPALI_MONTHS.filter((month) => selected.has(month.value)).map((month) => month.label).join(", ");
}

export type FeePaymentMethod = "cash" | "bank" | "online" | "cheque";

export type FeePayment = {
  id: string;
  receiptNumber: string;
  studentId: string;
  academicYear: string;
  paidAt: string;
  method: FeePaymentMethod;
  amount: number;
  /** Nepali B.S. months covered by this payment, in school-year order. */
  coveredMonths?: NepaliMonth[];
  receivedBy: string;
  note?: string;
  /** Reversals are separate entries; a posted payment is never silently deleted. */
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
  updatedAt: string;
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
    const defaultPeriods = item.frequency === "monthly" ? 12 : item.frequency === "termly" ? 3 : 1;
    const periods = item.periods ?? defaultPeriods;
    if (!Number.isSafeInteger(periods) || periods < 1 || periods > 24) throw new Error("Fee periods must be between 1 and 24.");
    return sum + item.amount * periods;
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
    .filter((item) => item.studentId === studentId && item.academicYear === academicYear && !item.reversedAt)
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

export function validateFeePayment(amount: number, summary: FeeAccountSummary): void {
  validateMoney(amount, "Payment");
  if (amount <= 0) throw new Error("Payment must be greater than zero.");
  if (amount > summary.balance) throw new Error("Payment cannot be greater than the outstanding balance.");
}

export function reverseFeePayment(
  payment: FeePayment,
  reason: string,
  reversedBy: string,
  reversedAt = new Date().toISOString(),
): FeePayment {
  const cleanReason = reason.trim();
  const cleanActor = reversedBy.trim();
  if (!cleanReason) throw new Error("A reason is required to reverse a payment.");
  if (!cleanActor) throw new Error("The administrator identity is required to reverse a payment.");
  if (payment.reversedAt) throw new Error("This payment has already been reversed.");
  return {
    ...payment,
    reversedAt,
    reversedBy: cleanActor,
    reversalReason: cleanReason,
    updatedAt: reversedAt,
  };
}

export function nextReceiptNumber(sequence: number, year: string): string {
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new Error("Receipt sequence must be a positive whole number.");
  }
  const safeYear = year.trim().replace(/[^a-zA-Z0-9-]/g, "");
  if (!safeYear) throw new Error("Academic year is required.");
  return `FEE-${safeYear}-${String(sequence).padStart(6, "0")}`;
}
