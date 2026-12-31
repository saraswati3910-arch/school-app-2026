import { useEffect, useMemo, useState } from "react";
import { useRouter, type ErrorBoundaryProps } from "expo-router";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { CLASS_NUMBERS, getClassLabel, type SchoolClass } from "@/lib/school-data";
import { NEPALI_MONTHS, nextReceiptNumber, reverseFeePayment, summarizeFeeAccount, validateFeePayment, type ClassFeeStructure, type FeePayment, type FeePaymentMethod, type NepaliMonth, type StudentFeeAdjustment } from "@/lib/accounting";
import type { CustomBillLine } from "@/lib/accounting-export";
import { useSchoolData } from "@/lib/school-store";
import { buildFinancialReport, type FinancialPeriod } from "@/lib/accounting-reports";

type Frequency = "one_time" | "monthly" | "termly" | "yearly";
type FeeDraft = { amount: string; frequency: Frequency; periods: string };
const FREQUENCIES = [
  { label: "One time", value: "one_time" as const },
  { label: "Monthly", value: "monthly" as const },
  { label: "Termly", value: "termly" as const },
  { label: "Yearly", value: "yearly" as const },
];
const PAYMENT_METHODS = [
  { label: "Cash", value: "cash" as const },
  { label: "Bank", value: "bank" as const },
  { label: "Online", value: "online" as const },
  { label: "Cheque", value: "cheque" as const },
];
const CLASS_OPTIONS = CLASS_NUMBERS.map((value) => ({ label: getClassLabel(value), value: String(value) }));
const DEFAULT_FEE_HEADS = ["Admission Fee", "Monthly Tuition", "Exam Fee", "Computer Fee", "Library Fee", "Transportation Fee"];
const timestamp = () => new Date().toISOString();
const localDateInput = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const periodDefault = (frequency: Frequency) => frequency === "monthly" ? "12" : frequency === "termly" ? "3" : "1";

export default function AccountingScreen() {
  const router = useRouter();
  const { access, state, schoolIdentity, saveAccountingData, cloudSync } = useSchoolData();
  const yearDefault = state.academicYear || schoolIdentity.academicYear || "2083";
  const [academicYear, setAcademicYear] = useState(yearDefault);
  const [classValue, setClassValue] = useState(String(CLASS_NUMBERS[0]));
  const classNumber = Number(classValue) as SchoolClass;
  const [newFeeHead, setNewFeeHead] = useState("");
  const [feeDrafts, setFeeDrafts] = useState<Record<string, FeeDraft>>({});
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [adjustmentHeadId, setAdjustmentHeadId] = useState("");
  const [adjustmentKind, setAdjustmentKind] = useState<"discount" | "additional_charge">("discount");
  const [adjustmentAmount, setAdjustmentAmount] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<FeePaymentMethod>("cash");
  const [paymentNote, setPaymentNote] = useState("");
  const [coveredMonths, setCoveredMonths] = useState<NepaliMonth[]>([]);
  const [customBillTitle, setCustomBillTitle] = useState("अन्य शुल्क बिल");
  const [customRecipientName, setCustomRecipientName] = useState("");
  const [customBillNumber, setCustomBillNumber] = useState("");
  const [customLineTitle, setCustomLineTitle] = useState("");
  const [customLineAmount, setCustomLineAmount] = useState("");
  const [customBillNote, setCustomBillNote] = useState("");
  const [customBillLines, setCustomBillLines] = useState<CustomBillLine[]>([]);
  const [customBillGenerating, setCustomBillGenerating] = useState(false);
  const [reversalReason, setReversalReason] = useState("");
  const [receiptFormat, setReceiptFormat] = useState<"a4-two-copy" | "thermal">("a4-two-copy");
  const [saving, setSaving] = useState(false);
  const [financialPeriod, setFinancialPeriod] = useState<FinancialPeriod>("day");
  const [financialDate, setFinancialDate] = useState(localDateInput());

  const feeHeads = state.feeHeads ?? [];
  const activeFeeHeads = feeHeads.filter((head) => head.isActive);
  const classStructure = (state.classFeeStructures ?? []).find((item) => item.classNumber === classNumber && item.academicYear === academicYear && item.isActive);
  const studentsInClass = state.students.filter((student) => student.classNumber === classNumber && student.isActive !== false);
  const selectedStudent = state.students.find((student) => student.id === selectedStudentId && student.isActive !== false);
  const visibleStudents = useMemo(() => {
    const query = studentSearch.trim().toLocaleLowerCase();
    if (!query) return studentsInClass.slice(0, 12);
    return studentsInClass.filter((student) => `${student.fullName} ${student.guardianName}`.toLocaleLowerCase().includes(query)).slice(0, 12);
  }, [studentSearch, studentsInClass]);
  const adjustments = state.studentFeeAdjustments ?? [];
  const payments = state.feePayments ?? [];
  const classItems = classStructure?.items ?? [];
  const summary = selectedStudent ? summarizeFeeAccount(classItems, adjustments, payments, selectedStudent.id, academicYear) : null;
  const studentAdjustments = selectedStudent ? adjustments.filter((item) => item.studentId === selectedStudent.id && item.academicYear === academicYear) : [];
  const studentPayments = selectedStudent ? payments.filter((item) => item.studentId === selectedStudent.id && item.academicYear === academicYear).sort((a, b) => b.paidAt.localeCompare(a.paidAt)) : [];
  const financialReport = useMemo(() => buildFinancialReport(state, academicYear, financialPeriod, new Date(`${financialDate}T12:00:00`)), [state, academicYear, financialPeriod, financialDate]);
  const canUseAccounting = access.canManageAccounting && !access.sharedGuest;

  useEffect(() => {
    setFeeDrafts(Object.fromEntries(activeFeeHeads.map((head) => {
      const existing = classItems.find((item) => item.feeHeadId === head.id);
      const frequency = existing?.frequency ?? "monthly";
      return [head.id, { amount: existing ? String(existing.amount) : "", frequency, periods: String(existing?.periods ?? Number(periodDefault(frequency))) }];
    })));
  }, [classNumber, academicYear, state.classFeeStructures, state.feeHeads]);

  useEffect(() => {
    if (!studentsInClass.some((student) => student.id === selectedStudentId)) {
      setSelectedStudentId("");
    }
  }, [classNumber, state.students, selectedStudentId]);

  const persist = async (input: Parameters<typeof saveAccountingData>[0]) => {
    setSaving(true);
    try {
      return await saveAccountingData(input);
    } catch (error) {
      Alert.alert("Could not save accounting data", error instanceof Error ? error.message : "Please try again.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const addFeeHead = async () => {
    const name = newFeeHead.trim();
    if (!name) return;
    if (feeHeads.some((head) => head.name.trim().toLowerCase() === name.toLowerCase())) {
      Alert.alert("Already exists", "A fee head with this name already exists.");
      return;
    }
    const now = timestamp();
    const ok = await persist({ feeHeads: [...feeHeads, { id: makeId("fee-head"), name, isActive: true, createdAt: now, updatedAt: now }] });
    if (ok) setNewFeeHead("");
  };

  const saveClassFees = async () => {
    if (!academicYear.trim()) { Alert.alert("Academic year required", "Enter the academic year first."); return; }
    try {
    const items = activeFeeHeads.flatMap((head) => {
      const draft = feeDrafts[head.id];
      if (!draft || draft.amount.trim() === "") return [];
      const amount = Number(draft.amount);
      const periods = Number(draft.periods);
      if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(periods) || periods < 1 || periods > 24) {
        throw new Error("Enter whole-rupee amounts and 1–24 billable periods for every fee.");
      }
      return [{ feeHeadId: head.id, amount, frequency: draft.frequency, periods }];
    });
    const now = timestamp();
    const existing = classStructure;
    const nextStructure: ClassFeeStructure = {
      id: existing?.id ?? makeId("class-fee"), classNumber, academicYear: academicYear.trim(), items,
      isActive: true, createdAt: existing?.createdAt ?? now, updatedAt: now,
    };
    const structures = (state.classFeeStructures ?? []).filter((item) => item.id !== nextStructure.id && !(item.classNumber === classNumber && item.academicYear === academicYear.trim()));
    await persist({ classFeeStructures: [...structures, nextStructure] });
    } catch (error) {
      Alert.alert("Check fee structure", error instanceof Error ? error.message : "Please check the amounts.");
    }
  };

  const addAdjustment = async () => {
    if (!selectedStudent) { Alert.alert("Choose a student", "Select a student before adding a discount or extra charge."); return; }
    const amount = Number(adjustmentAmount);
    const feeHeadId = adjustmentHeadId || activeFeeHeads[0]?.id || "";
    if (!feeHeadId || !Number.isSafeInteger(amount) || amount <= 0 || !adjustmentReason.trim()) {
      Alert.alert("Complete adjustment details", "Select the fee head, enter a whole-rupee amount, and explain the reason.");
      return;
    }
    const now = timestamp();
    const record: StudentFeeAdjustment = {
      id: makeId("fee-adjustment"), studentId: selectedStudent.id, feeHeadId, academicYear,
      kind: adjustmentKind, amount, reason: adjustmentReason.trim(), approvedBy: access.email ?? "Administrator", createdAt: now, updatedAt: now,
    };
    const ok = await persist({ studentFeeAdjustments: [...adjustments, record] });
    if (ok) { setAdjustmentAmount(""); setAdjustmentReason(""); }
  };

  const collectPayment = async () => {
    if (!selectedStudent || !summary) { Alert.alert("Choose a student", "Select a student before recording a payment."); return; }
    const amount = Number(paymentAmount);
    try { validateFeePayment(amount, summary); } catch (error) { Alert.alert("Check payment amount", error instanceof Error ? error.message : "Enter a valid amount."); return; }
    const sequence = payments.filter((item) => item.academicYear === academicYear).reduce((max, item) => {
      const found = /-(\d{6})$/.exec(item.receiptNumber);
      return Math.max(max, found ? Number(found[1]) : 0);
    }, 0) + 1;
    const now = timestamp();
    const payment: FeePayment = {
      id: makeId("fee-payment"), receiptNumber: nextReceiptNumber(sequence, academicYear), studentId: selectedStudent.id, academicYear,
      paidAt: now, method: paymentMethod, amount, coveredMonths: coveredMonths.length ? [...coveredMonths] : undefined, receivedBy: access.email ?? "School Accountant", note: paymentNote.trim() || undefined, updatedAt: now,
    };
    const nextPayments = [...payments, payment];
    // Reserve the PDF print window while this function still has the button's
    // user gesture; cloud confirmation can take long enough for popup blocking.
    const receiptWindow = Platform.OS === "web" ? window.open("", "_blank") : undefined;
    const savedState = await persist({ feePayments: nextPayments });
    if (savedState) {
      setPaymentAmount(""); setPaymentNote(""); setCoveredMonths([]);
      const savedPayment = (savedState.feePayments ?? []).find((item) => item.id === payment.id) ?? payment;
      const paymentsAtReceipt = (savedState.feePayments ?? []).filter((item) => item.studentId === selectedStudent.id && item.academicYear === academicYear && item.paidAt <= savedPayment.paidAt);
      const savedSummary = summarizeFeeAccount(classItems, adjustments, paymentsAtReceipt, selectedStudent.id, academicYear);
      try {
        const { exportFeeReceipt } = await import("@/lib/accounting-export");
        await exportFeeReceipt({ payment: savedPayment, student: selectedStudent, school: schoolIdentity, summary: savedSummary, format: receiptFormat, pdfWindow: receiptWindow });
      } catch (error) {
        Alert.alert("Payment saved; receipt not opened", error instanceof Error ? error.message : "Open the payment history and print the receipt again.");
      }
    } else if (receiptWindow && !receiptWindow.closed) {
      receiptWindow.close();
    }
  };

  const printExistingReceipt = async (payment: FeePayment) => {
    if (!selectedStudent || !summary) return;
    const pdfWindow = Platform.OS === "web" ? window.open("", "_blank") : null;
    const paymentsAtReceipt = payments.filter((item) => item.studentId === selectedStudent.id && item.academicYear === academicYear && item.paidAt <= payment.paidAt);
    const receiptSummary = summarizeFeeAccount(classItems, adjustments, paymentsAtReceipt, selectedStudent.id, academicYear);
    try {
      const { exportFeeReceipt } = await import("@/lib/accounting-export");
      await exportFeeReceipt({ payment, student: selectedStudent, school: schoolIdentity, summary: receiptSummary, format: receiptFormat, pdfWindow });
    }
    catch (error) { Alert.alert("Receipt unavailable", error instanceof Error ? error.message : "Please try again."); }
  };

  const generateCustomBill = async () => {
    if (customBillGenerating) return;
    // Reserve the browser tab synchronously during the button click. Waiting
    // for the lazy-loaded PDF module first makes browsers block window.open().
    const desktopBridge = Platform.OS === "web"
      ? (window as Window & { schoolDesktop?: { openPdf?: unknown } }).schoolDesktop
      : undefined;
    const pdfWindow = Platform.OS === "web" && typeof desktopBridge?.openPdf !== "function"
      ? window.open("", "_blank")
      : null;
    setCustomBillGenerating(true);
    try {
      const { exportCustomBill } = await import("@/lib/accounting-export");
      await exportCustomBill({
        title: customBillTitle,
        recipientName: customRecipientName,
        billNumber: customBillNumber,
        academicYear,
        lines: customBillLines,
        note: customBillNote,
        school: schoolIdentity,
        pdfWindow,
      });
    } catch (error) {
      Alert.alert(
        "Could not create custom bill",
        error instanceof Error ? error.message : "Please check the internet connection and try again.",
      );
    } finally {
      setCustomBillGenerating(false);
    }
  };

  const defaultHeads = async () => {
    const now = timestamp();
    const missing = DEFAULT_FEE_HEADS.filter((name) => !feeHeads.some((head) => head.name.toLowerCase() === name.toLowerCase()));
    if (!missing.length) return;
    await persist({ feeHeads: [...feeHeads, ...missing.map((name) => ({ id: makeId("fee-head"), name, isActive: true, createdAt: now, updatedAt: now }))] });
  };

  if (cloudSync.accessLoading) {
    return <ScreenContainer><EmptyState icon="lock" title="Checking accounting access" message="Please wait while the school confirms your signed-in account permissions." /></ScreenContainer>;
  }

  if (!canUseAccounting) {
    const message = cloudSync.accessError
      ? `The school could not verify this account's permission: ${cloudSync.accessError}`
      : `Current account role: ${access.role}. Only the school administrator and assigned accountant can view fee records, collect payments, and print bills.`;
    return (
      <ScreenContainer>
        <View style={{ padding: 16, gap: 12 }}>
          <EmptyState icon="lock" title="Accounting access required" message={message} />
          {cloudSync.accessError ? (
            <AppButton compact icon="refresh" label="Retry permission check" onPress={() => {
              void cloudSync.retryAccess().catch((error) => Alert.alert("Permission check failed", error instanceof Error ? error.message : "Please check the internet connection and try again."));
            }} variant="outline" />
          ) : null}
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppButton compact icon="arrow-back" label="Back to Dashboard" onPress={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/(tabs)" as never);
        }} variant="outline" />
        <Text style={schoolStyles.pageTitle}>School Accounting</Text>
        <Text style={schoolStyles.pageSubtitle}>Fee settings, student ledger, installment collection, receipts, and due reports.</Text>
        <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>Academic year and class</Text>
          <Field label="Academic year" onChangeText={setAcademicYear} value={academicYear} placeholder="e.g. 2083" />
          <PillSelector items={CLASS_OPTIONS} label="Select class" onChange={setClassValue} value={classValue} />
        </View>

        <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>1. Fee heads</Text>
          <Text style={styles.hint}>Create the charge categories used in your school. You can start with common fee heads below.</Text>
          <View style={styles.row}><View style={styles.grow}><Field label="New fee head" onChangeText={setNewFeeHead} value={newFeeHead} placeholder="e.g. Monthly tuition" /></View><AppButton compact disabled={saving || !newFeeHead.trim()} icon="add" label="Add" onPress={() => void addFeeHead()} /></View>
          {feeHeads.length === 0 ? <AppButton compact disabled={saving} icon="playlist-add" label="Add common fee heads" onPress={() => void defaultHeads()} variant="outline" /> : null}
          {feeHeads.map((head) => <View key={head.id} style={styles.feeHeadRow}><Text style={styles.bodyText}>{head.name}</Text><Text style={styles.hint}>{head.isActive ? "Active" : "Inactive"}</Text></View>)}
        </View>

        <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>2. Class-wise fee structure</Text>
          <Text style={styles.hint}>Enter the fee amount for one billable period. Monthly fees default to 12 months and termly fees to 3 terms. Change the period count when needed.</Text>
          {activeFeeHeads.length === 0 ? <EmptyState icon="receipt-long" title="No fee heads yet" message="Add fee heads above before setting class fees." /> : activeFeeHeads.map((head) => {
            const draft = feeDrafts[head.id] ?? { amount: "", frequency: "monthly" as const, periods: "12" };
            return <View key={head.id} style={styles.feeDraftRow}>
              <Text style={styles.bodyText}>{head.name}</Text>
              <Field label="Amount (Rs.)" keyboardType="number-pad" onChangeText={(value) => setFeeDrafts((previous) => ({ ...previous, [head.id]: { ...draft, amount: value } }))} placeholder="0" value={draft.amount} />
              <PillSelector items={FREQUENCIES} label="Frequency" onChange={(value) => setFeeDrafts((previous) => ({ ...previous, [head.id]: { ...draft, frequency: value, periods: periodDefault(value) } }))} value={draft.frequency} />
              <Field label="Number of periods in this academic year" keyboardType="number-pad" onChangeText={(value) => setFeeDrafts((previous) => ({ ...previous, [head.id]: { ...draft, periods: value } }))} value={draft.periods} />
            </View>;
          })}
          <AppButton disabled={saving || activeFeeHeads.length === 0} icon="save" label={saving ? "Saving..." : "Save class fee structure"} onPress={() => void saveClassFees()} />
        </View>

        <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>3. Select student account</Text>
          <Field label={`Search ${getClassLabel(classNumber)} student`} onChangeText={setStudentSearch} value={studentSearch} placeholder="Type student name" />
          {visibleStudents.map((student) => <Pressable key={student.id} onPress={() => { setSelectedStudentId(student.id); setStudentSearch(student.fullName); }} style={[styles.studentOption, student.id === selectedStudentId && styles.studentOptionSelected]}><Text style={styles.bodyText}>{student.fullName}</Text><Text style={styles.hint}>{student.guardianName || "Guardian not listed"}</Text></Pressable>)}
          {studentsInClass.length === 0 ? <Text style={styles.hint}>No active students in this class.</Text> : null}
          {selectedStudent && summary ? <View style={styles.balancePanel}>
            <Text style={styles.studentName}>{selectedStudent.fullName}</Text>
            <Text style={styles.hint}>{getClassLabel(selectedStudent.classNumber)} · {selectedStudent.guardianName || "Guardian not listed"}</Text>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Annual fee total</Text><Text style={styles.summaryValue}>{`Rs. ${summary.totalDue.toLocaleString("en-IN")}`}</Text></View>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Total paid</Text><Text style={styles.summaryValue}>{`Rs. ${summary.paid.toLocaleString("en-IN")}`}</Text></View>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Outstanding balance</Text><Text style={[styles.summaryValue, styles.balanceValue]}>{`Rs. ${summary.balance.toLocaleString("en-IN")}`}</Text></View>
          </View> : null}
        </View>

        {selectedStudent ? <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>4. Student discount or additional charge</Text>
          {activeFeeHeads.length ? <PillSelector items={activeFeeHeads.map((head) => ({ label: head.name, value: head.id }))} label="Fee head" onChange={setAdjustmentHeadId} value={adjustmentHeadId || activeFeeHeads[0].id} /> : <Text style={styles.hint}>Create a fee head first.</Text>}
          <PillSelector items={[{ label: "Discount", value: "discount" as const }, { label: "Additional charge", value: "additional_charge" as const }]} label="Adjustment type" onChange={setAdjustmentKind} value={adjustmentKind} />
          <Field label="Amount (Rs.)" keyboardType="number-pad" onChangeText={setAdjustmentAmount} value={adjustmentAmount} placeholder="0" />
          <Field label="Reason" onChangeText={setAdjustmentReason} value={adjustmentReason} placeholder="Scholarship, transport, etc." />
          <AppButton disabled={saving || !activeFeeHeads.length} icon="add-circle" label="Save student adjustment" onPress={() => void addAdjustment()} />
          {studentAdjustments.map((item) => <Text key={item.id} style={styles.historyText}>{item.kind === "discount" ? "Discount" : "Additional"} · Rs. {item.amount.toLocaleString("en-IN")} · {item.reason}</Text>)}
        </View> : null}

        {selectedStudent && summary ? <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>5. Collect installment</Text>
          <Field label="Amount received (Rs.)" keyboardType="number-pad" onChangeText={setPaymentAmount} value={paymentAmount} placeholder="0" />
          <PillSelector items={PAYMENT_METHODS} label="Payment method" onChange={setPaymentMethod} value={paymentMethod} />
          <Text style={styles.hint}>यो रकमले कुन नेपाली महिनाको शुल्क तिरेको हो छान्नुहोस्। एकभन्दा बढी महिना पनि छान्न मिल्छ।</Text>
          <View style={styles.monthGrid}>{NEPALI_MONTHS.map((month) => { const selected = coveredMonths.includes(month.value); return <Pressable key={month.value} onPress={() => setCoveredMonths((previous) => selected ? previous.filter((item) => item !== month.value) : [...previous, month.value])} style={[styles.monthChip, selected && styles.monthChipSelected]}><Text style={[styles.monthChipText, selected && styles.monthChipTextSelected]}>{month.label}</Text></Pressable>; })}</View>
          <Field label="Note (optional)" onChangeText={setPaymentNote} value={paymentNote} placeholder="Installment / remarks" />
          <PillSelector items={[{ label: "A4 · 2 copies", value: "a4-two-copy" as const }, { label: "Thermal", value: "thermal" as const }]} label="Receipt print format" onChange={setReceiptFormat} value={receiptFormat} />
          <AppButton disabled={saving || summary.balance <= 0 || !paymentAmount.trim()} icon="payments" label={saving ? "Saving..." : "Save payment and print receipt"} onPress={() => void collectPayment()} />
        </View> : null}

        {selectedStudent ? <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>6. Payment history</Text>
          {access.isAdministrator && studentPayments.some((payment) => !payment.reversedAt) ? <Field label="Reason required to reverse a receipt" onChangeText={setReversalReason} value={reversalReason} placeholder="e.g. Duplicate receipt / wrong student" /> : null}
          {studentPayments.length ? studentPayments.map((payment) => <View key={payment.id} style={styles.paymentRow}>
            <View style={styles.grow}>
              <Text style={styles.bodyText}>{payment.receiptNumber}</Text>
              <Text style={styles.hint}>{new Date(payment.paidAt).toLocaleDateString("en-GB")} · {payment.method.toUpperCase()}{payment.coveredMonths?.length ? ` · महिना: ${payment.coveredMonths.map((month) => NEPALI_MONTHS.find((item) => item.value === month)?.label ?? month).join(", ")}` : ""}</Text>
              <Text style={styles.bodyText}>Rs. {payment.amount.toLocaleString("en-IN")}{payment.reversedAt ? " · REVERSED" : ""}</Text>
              {payment.reversedAt ? <Text style={styles.hint}>Reversed by {payment.reversedBy ?? "administrator"} · {payment.reversalReason ?? "No reason recorded"}</Text> : null}
            </View>
            <View style={{ gap: 6 }}>
              <AppButton compact icon="print" label="Print" onPress={() => void printExistingReceipt(payment)} variant="outline" />
              {access.isAdministrator && !payment.reversedAt ? <AppButton compact disabled={saving || !reversalReason.trim()} icon="undo" label="Reverse" onPress={() => Alert.alert("Reverse this receipt?", "The original payment will remain in history, but it will no longer reduce the student's balance.", [{ text: "Cancel", style: "cancel" }, { text: "Reverse", style: "destructive", onPress: () => {
                try {
                  const reversed = reverseFeePayment(payment, reversalReason, access.email ?? "Administrator");
                  void persist({ feePayments: payments.map((item) => item.id === payment.id ? reversed : item) }).then((ok) => { if (ok) setReversalReason(""); });
                } catch (error) {
                  Alert.alert("Could not reverse payment", error instanceof Error ? error.message : "Please try again.");
                }
              } }])} variant="outline" /> : null}
            </View>
          </View>) : <Text style={styles.hint}>No payments recorded for this student in this academic year.</Text>}
        </View> : null}

        <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>7. Class-wise due report</Text>
          <Text style={styles.hint}>Active students with an outstanding balance in {academicYear}.</Text>
          {studentsInClass.map((student) => {
            const rowSummary = summarizeFeeAccount(classItems, adjustments, payments, student.id, academicYear);
            return rowSummary.balance > 0 ? <Pressable key={student.id} onPress={() => { setSelectedStudentId(student.id); setStudentSearch(student.fullName); }} style={styles.dueRow}><Text style={styles.bodyText}>{student.fullName}</Text><Text style={styles.balanceValue}>Rs. {rowSummary.balance.toLocaleString("en-IN")}</Text></Pressable> : null;
          })}
        </View>

        <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>8. आम्दानी तथा बाँकी शुल्क रिपोर्ट</Text>
          <Text style={styles.hint}>दैनिक, मासिक वा वार्षिक रूपमा उठेको शुल्क र कक्षागत बाँकी रकम हेर्नुहोस्।</Text>
          <PillSelector items={[{label:"दैनिक",value:"day" as const},{label:"मासिक",value:"month" as const},{label:"वार्षिक",value:"year" as const}]} label="रिपोर्ट अवधि" onChange={setFinancialPeriod} value={financialPeriod} />
          <Field label="मिति (ई.सं. YYYY-MM-DD)" onChangeText={setFinancialDate} value={financialDate} placeholder="2026-12-31" />
          <View style={styles.balancePanel}>
            <Text style={styles.studentName}>{financialPeriod === "day" ? "छानिएको दिनको आम्दानी" : financialPeriod === "month" ? "छानिएको महिनाको आम्दानी" : "छानिएको वर्षको आम्दानी"}</Text>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>जम्मा उठेको</Text><Text style={styles.summaryValue}>Rs. {financialReport.collected.toLocaleString("en-IN")}</Text></View>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>रसिद संख्या</Text><Text style={styles.summaryValue}>{financialReport.paymentCount}</Text></View>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>नगद</Text><Text style={styles.summaryValue}>Rs. {financialReport.cash.toLocaleString("en-IN")}</Text></View>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>बैंक</Text><Text style={styles.summaryValue}>Rs. {financialReport.bank.toLocaleString("en-IN")}</Text></View>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>अनलाइन</Text><Text style={styles.summaryValue}>Rs. {financialReport.online.toLocaleString("en-IN")}</Text></View>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>चेक</Text><Text style={styles.summaryValue}>Rs. {financialReport.cheque.toLocaleString("en-IN")}</Text></View>
          </View>
          <Text style={styles.sectionTitle}>शैक्षिक वर्ष {academicYear} को कक्षागत शुल्क अवस्था</Text>
          <View style={styles.summaryRow}><Text style={styles.summaryLabel}>कुल शुल्क</Text><Text style={styles.summaryValue}>Rs. {financialReport.totalDue.toLocaleString("en-IN")}</Text></View>
          <View style={styles.summaryRow}><Text style={styles.summaryLabel}>हालसम्म उठेको</Text><Text style={styles.summaryValue}>Rs. {financialReport.paidAllTime.toLocaleString("en-IN")}</Text></View>
          <View style={styles.summaryRow}><Text style={styles.summaryLabel}>कुल बाँकी</Text><Text style={[styles.summaryValue,styles.balanceValue]}>Rs. {financialReport.balance.toLocaleString("en-IN")}</Text></View>
          {financialReport.classes.map((item) => <View key={item.classNumber} style={styles.dueRow}>
            <View style={styles.grow}><Text style={styles.bodyText}>{item.classLabel} · {item.students} विद्यार्थी</Text><Text style={styles.hint}>तिरेको Rs. {item.paid.toLocaleString("en-IN")} · बाँकी Rs. {item.balance.toLocaleString("en-IN")}</Text></View>
            <Text style={styles.balanceValue}>Rs. {item.collectedInPeriod.toLocaleString("en-IN")}</Text>
          </View>)}
          {financialPeriod !== "day" ? <>
            <Text style={styles.sectionTitle}>महिनागत आम्दानी</Text>
            {financialReport.months.map((item) => <View key={item.month} style={styles.dueRow}><Text style={styles.bodyText}>{item.month}</Text><Text style={styles.summaryValue}>Rs. {item.collected.toLocaleString("en-IN")} · {item.count} रसिद</Text></View>)}
          </> : null}
          <Text style={styles.sectionTitle}>यस अवधिमा भएका भुक्तानी</Text>
          {financialReport.payments.length ? financialReport.payments.map((item) => <View key={item.receiptNumber} style={styles.dueRow}>
            <View style={styles.grow}><Text style={styles.bodyText}>{item.studentName} · {item.classLabel}</Text><Text style={styles.hint}>{item.date} · {item.receiptNumber} · {item.method.toUpperCase()}</Text></View>
            <Text style={styles.summaryValue}>Rs. {item.amount.toLocaleString("en-IN")}</Text>
          </View>) : <Text style={styles.hint}>यो अवधिमा कुनै भुक्तानी भेटिएन।</Text>}
        </View>

        <View style={schoolStyles.card}>
          <Text style={styles.hint}>विद्यार्थीको खातासँग नजोडिएको आफ्नै शीर्षक, नाम र रकम राखेर छुट्टै बिल बनाउनुहोस्। जस्तै: Certificate Fee, Character Certificate, ID Card, Recommendation आदि।</Text>
          <Field label="Bill title / बिलको शीर्षक" onChangeText={setCustomBillTitle} value={customBillTitle} placeholder="Certificate / Other charges" />
          <Field label="Name on bill / कसको नाममा" onChangeText={setCustomRecipientName} value={customRecipientName} placeholder="पूरा नाम लेख्नुहोस्" />
          <Field label="Bill number (optional)" onChangeText={setCustomBillNumber} value={customBillNumber} placeholder="आफैँ लेख्नुहोस्" />
          <Field label="New item / शुल्क शीर्षक" onChangeText={setCustomLineTitle} value={customLineTitle} placeholder="e.g. Character Certificate Fee" />
          <Field label="Amount (Rs.)" keyboardType="number-pad" onChangeText={setCustomLineAmount} value={customLineAmount} placeholder="0" />
          <AppButton compact disabled={!customLineTitle.trim() || !customLineAmount.trim() || customBillLines.length >= 8} icon="add" label="Add bill item" onPress={() => {
            const amount = Number(customLineAmount);
            if (!customLineTitle.trim() || !Number.isSafeInteger(amount) || amount < 0) { Alert.alert("Check bill item", "Enter a title and a whole-rupee amount."); return; }
            setCustomBillLines((previous) => [...previous, { title: customLineTitle.trim(), amount }]);
            setCustomLineTitle(""); setCustomLineAmount("");
          }} />
          {customBillLines.map((item, index) => <View key={index} style={styles.customLineRow}><View style={styles.grow}><Text style={styles.bodyText}>{item.title}</Text><Text style={styles.hint}>Rs. {item.amount.toLocaleString("en-IN")}</Text></View><Pressable onPress={() => setCustomBillLines((previous) => previous.filter((_, itemIndex) => itemIndex !== index))}><Text style={styles.removeText}>Remove</Text></Pressable></View>)}
          <Field label="Note (optional)" onChangeText={setCustomBillNote} value={customBillNote} placeholder="थप विवरण" />
          <Text style={styles.summaryValue}>Total: Rs. {customBillLines.reduce((sum, item) => sum + item.amount, 0).toLocaleString("en-IN")}</Text>
          <AppButton disabled={customBillGenerating || !customRecipientName.trim() || !customBillTitle.trim() || customBillLines.length === 0} icon="print" label={customBillGenerating ? "Preparing PDF..." : "Generate blank / custom bill (A4 2 copies)"} onPress={() => void generateCustomBill()} />
          {customBillGenerating ? <Text style={styles.hint}>PDF बनाउँदैछु। तयार भएपछि Windows को PDF viewer खुल्नेछ।</Text> : null}
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <ScreenContainer>
      <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 14 }}>
        <EmptyState
          icon="error-outline"
          title="Accounting could not load"
          message={error.message || "An unexpected error occurred while opening the accounting page."}
        />
        <AppButton icon="refresh" label="Try again" onPress={retry} />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, gap: 12 },
  sectionTitle: { color: "#102A43", fontSize: 16, fontWeight: "800", marginBottom: 8 },
  hint: { color: "#62738C", fontSize: 12, lineHeight: 17 },
  bodyText: { color: "#243B53", fontSize: 13, fontWeight: "700" },
  row: { alignItems: "flex-end", flexDirection: "row", gap: 8 },
  grow: { flex: 1 },
  feeHeadRow: { alignItems: "center", borderBottomColor: "#E5EAF1", borderBottomWidth: 1, flexDirection: "row", justifyContent: "space-between", paddingVertical: 8 },
  feeDraftRow: { borderBottomColor: "#E5EAF1", borderBottomWidth: 1, gap: 6, paddingVertical: 10 },
  studentOption: { borderBottomColor: "#E5EAF1", borderBottomWidth: 1, paddingVertical: 9 },
  studentOptionSelected: { backgroundColor: "#EFF6FF", borderRadius: 8, paddingHorizontal: 8 },
  balancePanel: { backgroundColor: "#F1F5FB", borderRadius: 12, gap: 6, marginTop: 12, padding: 12 },
  studentName: { color: "#102A43", fontSize: 17, fontWeight: "800" },
  summaryRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  summaryLabel: { color: "#486581", fontSize: 12 },
  summaryValue: { color: "#243B53", fontSize: 13, fontWeight: "800" },
  balanceValue: { color: "#B45309", fontSize: 14, fontWeight: "800" },
  historyText: { color: "#486581", fontSize: 12, marginTop: 6 },
  paymentRow: { alignItems: "center", borderBottomColor: "#E5EAF1", borderBottomWidth: 1, flexDirection: "row", gap: 8, paddingVertical: 10 },
  dueRow: { alignItems: "center", borderBottomColor: "#E5EAF1", borderBottomWidth: 1, flexDirection: "row", justifyContent: "space-between", paddingVertical: 9 },
  monthGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginVertical: 8 },
  monthChip: { borderColor: "#CBD5E1", borderRadius: 18, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
  monthChipSelected: { backgroundColor: "#DBEAFE", borderColor: "#2563EB" },
  monthChipText: { color: "#334E68", fontSize: 12, fontWeight: "700" },
  monthChipTextSelected: { color: "#1D4ED8" },
  customLineRow: { alignItems: "center", borderBottomColor: "#E5EAF1", borderBottomWidth: 1, flexDirection: "row", paddingVertical: 8 },
  removeText: { color: "#B91C1C", fontSize: 12, fontWeight: "700", padding: 8 },
});
