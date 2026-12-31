import NepaliDate from "nepali-date-converter";
import type { SchoolState, SchoolClass } from "./school-data";
import { CLASS_NUMBERS, getClassLabel } from "./school-data";
import { NEPALI_MONTHS, summarizeFeeAccount } from "./accounting";

export type FinancialPeriod = "day" | "month" | "year";
export type FinancialReport = {
  collected: number;
  paymentCount: number;
  cash: number;
  bank: number;
  online: number;
  cheque: number;
  charges: number;
  discounts: number;
  totalDue: number;
  paidAllTime: number;
  balance: number;
  classes: Array<{ classNumber: SchoolClass; classLabel: string; students: number; due: number; paid: number; balance: number; collectedInPeriod: number }>;
  payments: Array<{ date: string; receiptNumber: string; studentName: string; classLabel: string; method: string; amount: number; months: string }>;
  months: Array<{ month: string; collected: number; count: number }>;
};

const money = (n: number) => Number.isFinite(n) ? n : 0;
function dateParts(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const bs = new NepaliDate(date);
  return { date, day: bs.format("YYYY-MM-DD"), monthIndex: (Number(bs.format("MM")) - 1), year: bs.format("YYYY") };
}
export function buildFinancialReport(state: SchoolState, academicYear: string, period: FinancialPeriod, selectedDate = new Date()) : FinancialReport {
  const payments = state.feePayments ?? [];
  const adjustments = state.studentFeeAdjustments ?? [];
  const structures = state.classFeeStructures ?? [];
  const heads = state.feeHeads ?? [];
  const safeSelectedDate = Number.isFinite(selectedDate.getTime()) ? selectedDate : new Date();
  const selectedBs = new NepaliDate(safeSelectedDate);
  const selectedDay = selectedBs.format("YYYY-MM-DD");
  const selectedMonthIndex = (Number(selectedBs.format("MM")) - 1);
  const selectedYear = selectedBs.format("YYYY");
  const inPeriod = payments.filter((p) => {
    if (p.academicYear !== academicYear || p.reversedAt) return false;
    const parts = dateParts(p.paidAt);
    if (!parts) return false;
    if (period === "day") return parts.day === selectedDay;
    if (period === "month") return parts.monthIndex === selectedMonthIndex && parts.year === selectedYear;
    return parts.year === selectedYear;
  });
  const activeStudents = state.students.filter((s) => s.isActive !== false);
  const classes = CLASS_NUMBERS.map((classNumber) => {
    const students = activeStudents.filter((s) => s.classNumber === classNumber);
    const structure = structures.find((x) => x.classNumber === classNumber && x.academicYear === academicYear && x.isActive);
    const items = (structure?.items ?? []).filter((item) => heads.some((h) => h.id === item.feeHeadId));
    let due = 0, paid = 0;
    for (const student of students) {
      const summary = summarizeFeeAccount(items, adjustments, payments, student.id, academicYear);
      due += summary.totalDue;
      paid += summary.paid;
    }
    const collectedInPeriod = inPeriod.filter((p) => students.some((s) => s.id === p.studentId)).reduce((sum, p) => sum + p.amount, 0);
    return { classNumber, classLabel: getClassLabel(classNumber), students: students.length, due, paid, balance: Math.max(0, due - paid), collectedInPeriod };
  });
  const totalDue = classes.reduce((s, x) => s + x.due, 0);
  const paidAllTime = classes.reduce((s, x) => s + x.paid, 0);
  const monthRows = NEPALI_MONTHS.map((m) => {
    const rows = payments.filter((p) => {
      if (p.academicYear !== academicYear || p.reversedAt) return false;
      const parts = dateParts(p.paidAt);
      return !!parts && parts.year === selectedYear && parts.monthIndex === NEPALI_MONTHS.findIndex((month) => month.value === m.value);
    });
    return { month: m.label, collected: rows.reduce((s, p) => s + p.amount, 0), count: rows.length };
  });
  const rows = inPeriod.map((p) => {
    const student = state.students.find((s) => s.id === p.studentId);
    return { date: dateParts(p.paidAt)?.day ?? p.paidAt.slice(0,10), receiptNumber: p.receiptNumber, studentName: student?.fullName ?? "विद्यार्थी फेला परेन", classLabel: student ? getClassLabel(student.classNumber) : "-", method: p.method, amount: p.amount, months: (p.coveredMonths ?? []).join(", ") };
  }).sort((a,b) => b.date.localeCompare(a.date));
  return {
    collected: inPeriod.reduce((s,p) => s + money(p.amount), 0), paymentCount: inPeriod.length,
    cash: inPeriod.filter(p => p.method === "cash").reduce((s,p) => s+p.amount,0),
    bank: inPeriod.filter(p => p.method === "bank").reduce((s,p) => s+p.amount,0),
    online: inPeriod.filter(p => p.method === "online").reduce((s,p) => s+p.amount,0),
    cheque: inPeriod.filter(p => p.method === "cheque").reduce((s,p) => s+p.amount,0),
    charges: classes.reduce((s,x)=>s+x.due,0), discounts: adjustments.filter(a=>a.academicYear===academicYear && a.kind==="discount").reduce((s,a)=>s+a.amount,0),
    totalDue, paidAllTime, balance: Math.max(0,totalDue-paidAllTime), classes, payments: rows, months: monthRows,
  };
}
