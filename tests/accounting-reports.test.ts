import { describe, expect, it } from "vitest";
import NepaliDate from "nepali-date-converter";
import { buildFinancialReport } from "../lib/accounting-reports";
import type { SchoolState } from "../lib/school-data";

const paidAt = "2026-12-31T06:00:00.000Z";
const state = {
  students: [
    { id: "s1", fullName: "Asha", classNumber: 1, isActive: true },
    { id: "s2", fullName: "Bikash", classNumber: 1, isActive: true },
  ],
  feeHeads: [{ id: "tuition", name: "Tuition", isActive: false }],
  classFeeStructures: [{
    id: "fee-1", classNumber: 1, academicYear: "2083", isActive: true,
    items: [{ feeHeadId: "tuition", amount: 1000, frequency: "one_time" }],
  }],
  studentFeeAdjustments: [{ id: "discount", studentId: "s2", feeHeadId: "tuition", academicYear: "2083", kind: "discount", amount: 200, reason: "Scholarship", approvedBy: "admin", createdAt: paidAt, updatedAt: paidAt }],
  feePayments: [
    { id: "p1", receiptNumber: "R-1", studentId: "s1", academicYear: "2083", paidAt, method: "cash", amount: 400, receivedBy: "admin", updatedAt: paidAt },
    { id: "p2", receiptNumber: "R-2", studentId: "s2", academicYear: "2083", paidAt, method: "bank", amount: 300, receivedBy: "admin", updatedAt: paidAt },
    { id: "p3", receiptNumber: "R-3", studentId: "s1", academicYear: "2083", paidAt, method: "online", amount: 50, receivedBy: "admin", reversedAt: paidAt, updatedAt: paidAt },
  ],
} as unknown as SchoolState;

describe("financial accounting reports", () => {
  it("totals only active payments by method and excludes reversed receipts", () => {
    const report = buildFinancialReport(state, "2083", "day", new Date(paidAt));
    expect(report.collected).toBe(700);
    expect(report.paymentCount).toBe(2);
    expect(report.cash).toBe(400);
    expect(report.bank).toBe(300);
    expect(report.online).toBe(0);
  });

  it("calculates class-wise paid and outstanding including archived fee heads", () => {
    const report = buildFinancialReport(state, "2083", "day", new Date(paidAt));
    const classOne = report.classes.find((item) => item.classNumber === 1)!;
    expect(classOne.due).toBe(1800);
    expect(classOne.paid).toBe(700);
    expect(classOne.balance).toBe(1100);
    expect(report.totalDue).toBe(1800);
  });

  it("groups monthly collections using Nepali calendar month index", () => {
    const report = buildFinancialReport(state, "2083", "year", new Date(paidAt));
    const monthIndex = (Number(new NepaliDate(new Date(paidAt)).format("MM")) - 1);
    const expectedMonth = report.months[monthIndex];
    expect(expectedMonth.collected).toBe(700);
    expect(expectedMonth.count).toBe(2);
    expect(report.months.reduce((sum, month) => sum + month.collected, 0)).toBe(700);
  });
});
