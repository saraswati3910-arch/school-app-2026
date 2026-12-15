import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import { AppButton, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { exportStudentFinalGpaPdf, exportStudentInternalEvaluationPdf, exportStudentLedgerExcel, exportStudentReportCardPdf } from "@/lib/exam-export";
import { EXAM_TERMS, calculateExamResult, calculateFinalExamResult, calculateWeightedExamResult, calculateSubjectGrade, getDirectExamSubject, getExamRecord, getWeightedSubjectMark, type ExamTerm } from "@/lib/school-data";
import { buildTermComparison } from "@/lib/exam-export-builders";
import { useSchoolData } from "@/lib/school-store";

const TERM_OPTIONS = EXAM_TERMS.map((term) => ({ label: term, value: term }));

export default function StudentLedgerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ studentId?: string; term?: string }>();
  const { access, schoolIdentity, state, saveExamMarks } = useSchoolData();
  const student = state.students.find((item) => item.id === params.studentId);
  const initialTerm = EXAM_TERMS.includes(params.term as ExamTerm) ? params.term as ExamTerm : "First Term";
  const [term, setTerm] = useState<ExamTerm>(initialTerm);
  const subjects = useMemo(() => student ? state.examSubjects.filter((subject) => subject.classNumber === student.classNumber).sort((left, right) => left.name.localeCompare(right.name)) : [], [state.examSubjects, student]);
  const assessmentRecords = useMemo(() => student && student.classNumber >= 1 && student.classNumber <= 5
    ? (state.continuousAssessments ?? []).filter((record) => record.studentId === student.id).map((record) => ({ area: record.area, rating: record.rating, grade: record.rating >= 4 ? "Advanced" : record.rating >= 3 ? "Proficient" : record.rating >= 2 ? "Basic" : "Below basic", assessedDate: record.assessedDate }))
    : [], [state.continuousAssessments, student]);
  const existing = student ? getExamRecord(state.examRecords, student.id, term) : undefined;
  const [draftMarks, setDraftMarks] = useState<Record<string, string>>({});

  useEffect(() => {
    setDraftMarks(Object.fromEntries(subjects.map((subject) => {
      const saved = getWeightedSubjectMark(subject, student?.classNumber ?? subject.classNumber, existing);
      return [subject.id, saved === undefined ? "" : String(saved)];
    })));
  }, [existing, student?.classNumber, subjects, term]);

  const numericMarks = useMemo(() => Object.fromEntries(Object.entries(draftMarks).filter(([, value]) => value.trim() !== "" && Number.isFinite(Number(value))).map(([id, value]) => [id, Number(value)])), [draftMarks]);
  const directRecord = student
    ? {
        ...(existing ?? {
          id: `draft-${student.id}-${term}`,
          studentId: student.id,
          classNumber: student.classNumber,
          term,
          updatedAt: "",
          marks: {},
        }),
        marks: numericMarks,
        externalMarks: {},
        finalMarks: {},
      }
    : undefined;
  const comparison = student ? buildTermComparison(subjects, student.classNumber, state.examRecords.filter((record) => record.studentId === student.id)) : undefined;
  const result = student ? calculateWeightedExamResult(subjects, student.classNumber, directRecord) : calculateExamResult(subjects, numericMarks);
  const finalInternalResult = student && term === "Yearly"
    ? calculateFinalExamResult(subjects, student.classNumber, directRecord)
    : undefined;
  const save = () => {
    if (!access.canManageSchool) {
      Alert.alert("Marks are read-only", "Only the school administrator can enter or update examination marks.");
      return;
    }
    if (!student) return;
    for (const subject of subjects) {
      const entry = draftMarks[subject.id]?.trim();
      if (!entry) continue;
      const mark = Number(entry);
      const maximum = getDirectExamSubject(subject, student.classNumber).fullMarks;
      if (!Number.isFinite(mark) || mark < 0 || mark > maximum) {
        Alert.alert("Check marks", `${subject.name} must be between 0 and ${maximum}.`);
        return;
      }
    }
    saveExamMarks(student.id, student.classNumber, term, numericMarks);
    Alert.alert("Marks saved", `${student.fullName}'s ${term} marks and result have been updated.`);
  };
  const downloadExcel = async () => {
    if (!student) return;
    try {
      await exportStudentLedgerExcel({
        schoolName: schoolIdentity.name,
        schoolAddress: schoolIdentity.address,
        student,
        term,
        subjects,
        marks: numericMarks,
        result,
        record: directRecord,
        schoolMetadata: schoolIdentity,
      });
    } catch (error) {
      Alert.alert("Excel download could not start", error instanceof Error ? error.message : "Please try again.");
    }
  };
  const downloadInternalPdf = async () => {
    if (!student || student.classNumber < 6) return;
    try {
      await exportStudentInternalEvaluationPdf({ schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, student, term, subjects, marks: numericMarks, result, record: existing, schoolMetadata: schoolIdentity });
    } catch (error) {
      Alert.alert("Internal evaluation sheet unavailable", error instanceof Error ? error.message : "Please try again.");
    }
  };
  const downloadPdf = async () => {
    if (!student) return;
    try {
      await exportStudentReportCardPdf({
        schoolName: schoolIdentity.name,
        schoolAddress: schoolIdentity.address,
        student,
        term,
        subjects,
        marks: numericMarks,
        result,
        assessmentRecords,
        record: directRecord,
        schoolMetadata: schoolIdentity,
      });
    } catch (error) {
      Alert.alert("Report card PDF could not start", error instanceof Error ? error.message : "Please try again.");
    }
  };
  const downloadFinalGpaPdf = async () => {
    if (!student || term !== "Yearly" || !directRecord || !finalInternalResult) return;
    if (finalInternalResult.provisional || finalInternalResult.enteredSubjects !== subjects.length) {
      Alert.alert("Final GPA is incomplete", "Enter the internal evaluation and final exam marks for every subject before printing this report.");
      return;
    }
    try {
      await exportStudentFinalGpaPdf({
        schoolName: schoolIdentity.name,
        schoolAddress: schoolIdentity.address,
        student,
        term: "Yearly",
        subjects,
        marks: numericMarks,
        result: finalInternalResult,
        record: directRecord,
        schoolMetadata: schoolIdentity,
      });
    } catch (error) {
      Alert.alert("Final GPA PDF could not start", error instanceof Error ? error.message : "Please try again.");
    }
  };

  if (!student) {
    return <View style={schoolStyles.page}><EmptyState icon="person-off" title="Student not found" message="Return to the Exam section and select a student ledger." /></View>;
  }

  if (access.sharedGuest) {
    return <View style={schoolStyles.page}><EmptyState icon="lock" title="Student details are restricted" message="The shared guardian account can view class-level attendance, teachers, proxy, routine, and homework, but not personal details or examination marks." /></View>;
  }

  return (
    <View style={schoolStyles.page}>
      <FlatList
        contentContainerStyle={schoolStyles.listContent}
        data={subjects}
        keyExtractor={(subject) => subject.id}
        ListEmptyComponent={<EmptyState icon="menu-book" title="No subjects configured" message={`Set up Class ${student.classNumber} subjects first, then enter marks.`} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.navRow}><Pressable accessibilityLabel="Back to exams" onPress={() => router.back()} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}><MaterialIcons color="#102A43" name="arrow-back" size={22} /></Pressable><Text style={styles.title}>Student ledger</Text></View>
            <View style={[schoolStyles.card, styles.studentCard]}><View style={styles.studentAvatar}><Text style={styles.studentAvatarText}>{student.fullName.slice(0, 1).toUpperCase()}</Text></View><View style={styles.studentCopy}><Text style={schoolStyles.itemTitle}>{student.fullName}</Text><Text style={schoolStyles.itemSubtitle}>Class {student.classNumber} · {student.guardianName}</Text></View></View>
            <PillSelector items={TERM_OPTIONS} label="Examination" onChange={setTerm} value={term} />
            <View style={styles.ruleCard}>
              <Text style={styles.ruleTitle}>CDC assessment pathway</Text>
              <Text style={styles.ruleText}>{term !== "Yearly"
                ? "First Term and Second Term: direct marks only. Internal evaluation is not included."
                : student.classNumber <= 8
                  ? "Yearly Final Exam: internal marks out of 50 + final exam out of 50 for the separate final GPA report."
                  : "Yearly Final Exam: internal marks out of 25 + final exam out of 75 for the separate final GPA report."}</Text>
            </View>
            {comparison && student.classNumber >= 6 ? <View style={[schoolStyles.card, styles.comparisonCard]}><Text style={styles.resultTitle}>Term comparison / yearly consolidated GPA</Text><View style={styles.comparisonRow}><ResultStat label="First" value={comparison.first.gpa === null ? "Pending" : comparison.first.gpa.toFixed(2)} /><ResultStat label="Second" value={comparison.second.gpa === null ? "Pending" : comparison.second.gpa.toFixed(2)} /><ResultStat label="Yearly" value={comparison.yearly.gpa === null ? "Pending" : comparison.yearly.gpa.toFixed(2)} /></View><Text style={styles.comparisonHint}>First Term, Second Term and Yearly comparison use direct exam marks only; internal evaluation is not added.</Text></View> : null}
            <View style={[schoolStyles.card, styles.resultCard]}>
              <Text style={styles.resultTitle}>Automatic result</Text>
              <View style={styles.resultStats}><ResultStat label="Total" value={result.enteredSubjects ? `${result.obtainedMarks}/${result.fullMarks}` : "—"} /><ResultStat label="Percent" value={result.percentage === null ? "—" : `${result.percentage}%`} /><ResultStat label="Grade" value={result.grade} /><ResultStat label="GPA" value={result.gpa === null ? "—" : result.gpa.toFixed(2)} /></View>
              <Text style={[styles.resultStatus, result.enteredSubjects === subjects.length && result.passed ? styles.resultPass : styles.resultPending]}>{result.enteredSubjects === subjects.length ? (result.passed ? "Pass" : "Check failed subjects") : `${result.enteredSubjects}/${subjects.length} subjects entered`}</Text>
            </View>
            <Text style={styles.entryTitle}>Enter obtained marks</Text>
            <Text style={styles.entryHint}>{access.canManageSchool ? `Enter marks out of ${student.classNumber <= 8 ? 50 : 75} for each subject. The saved subject pass threshold is scaled to this total.` : "Read-only access: view results or download reports; the administrator manages marks."}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const directSubject = getDirectExamSubject(item, student.classNumber);
          const obtainedMark = numericMarks[item.id] ?? getWeightedSubjectMark(item, student.classNumber, directRecord);
          const subjectResult = calculateSubjectGrade(directSubject, obtainedMark);
          return <View style={[schoolStyles.card, styles.markRow]}><View style={styles.markCopy}><Text style={schoolStyles.itemTitle}>{item.name}</Text><Text style={schoolStyles.itemSubtitle}>Full {directSubject.fullMarks} · Pass {directSubject.passMarks} · Obtained {obtainedMark === undefined ? "—" : obtainedMark}</Text>{subjectResult.gradePoint !== null ? <Text style={styles.subjectGrade}>Grade {subjectResult.grade} · GP {subjectResult.gradePoint.toFixed(1)}</Text> : null}</View><View style={styles.markInput}><Field editable={access.canManageSchool} keyboardType="decimal-pad" label="Obtained" onChangeText={(value) => setDraftMarks((previous) => ({ ...previous, [item.id]: value }))} placeholder={`0–${directSubject.fullMarks}`} value={draftMarks[item.id] ?? ""} /></View></View>;
        }}
        ListFooterComponent={subjects.length ? <View style={styles.footer}>{access.canManageSchool ? <AppButton icon="save" label={`Save ${term} marks`} onPress={save} /> : null}<AppButton icon="picture-as-pdf" label="Print Marksheet / GPA Sheet" onPress={() => void downloadPdf()} variant="secondary" />{term === "Yearly" && student.classNumber >= 1 && student.classNumber <= 10 ? <AppButton icon="verified" label="Print with Internal Marks" onPress={() => void downloadFinalGpaPdf()} variant="outline" /> : null}{student.classNumber >= 6 ? <AppButton icon="assessment" label="Print Internal Evaluation Average Sheet" onPress={() => void downloadInternalPdf()} variant="outline" /> : null}<AppButton icon="download" label="Download ledger Excel" onPress={() => void downloadExcel()} variant="success" /></View> : null}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

function ResultStat({ label, value }: { label: string; value: string }) {
  return <View style={styles.resultStat}><Text style={styles.resultValue}>{value}</Text><Text style={styles.resultLabel}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  header: { gap: 14, marginBottom: 1 },
  navRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  backButton: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 18, height: 36, justifyContent: "center", width: 36 },
  title: { color: "#102A43", fontSize: 24, fontWeight: "800", lineHeight: 30 },
  pressed: { opacity: 0.72 },
  studentCard: { alignItems: "center", flexDirection: "row", gap: 11, padding: 14 },
  studentAvatar: { alignItems: "center", backgroundColor: "#102A43", borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  studentAvatarText: { color: "#FFFFFF", fontSize: 17, fontWeight: "800" },
  studentCopy: { flex: 1 },
  comparisonCard: { backgroundColor: "#F8FAFD", borderColor: "#D9E2EF", gap: 8, padding: 14 },
  comparisonRow: { flexDirection: "row", gap: 6 },
  comparisonHint: { color: "#62738C", fontSize: 11, lineHeight: 16 },
  resultCard: { backgroundColor: "#F3F7FF", borderColor: "#C9D9F7", gap: 10, padding: 14 },
  resultTitle: { color: "#1E3A8A", fontSize: 14, fontWeight: "800", lineHeight: 19 },
  resultStats: { flexDirection: "row", gap: 6 },
  resultStat: { flex: 1 },
  resultValue: { color: "#102A43", fontSize: 19, fontWeight: "800", lineHeight: 24 },
  resultLabel: { color: "#486581", fontSize: 11, fontWeight: "700", lineHeight: 14, marginTop: 1 },
  resultStatus: { alignSelf: "flex-start", borderRadius: 8, fontSize: 12, fontWeight: "800", lineHeight: 16, paddingHorizontal: 8, paddingVertical: 4 },
  resultPass: { backgroundColor: "#EAF7EE", color: "#15803D" },
  resultPending: { backgroundColor: "#FFF3E5", color: "#B45309" },
  ruleCard: { backgroundColor: "#F4F8FF", borderColor: "#C9D9F7", borderRadius: 12, borderWidth: 1, gap: 4, padding: 12 },
  ruleTitle: { color: "#1E3A8A", fontSize: 13, fontWeight: "800", lineHeight: 18 },
  ruleText: { color: "#486581", fontSize: 12, lineHeight: 17 },
  entryTitle: { color: "#102A43", fontSize: 18, fontWeight: "800", lineHeight: 23 },
  entryHint: { color: "#62738C", fontSize: 12, lineHeight: 17, marginTop: -9 },
  markRow: { alignItems: "flex-end", flexDirection: "row", gap: 10, padding: 13 },
  markCopy: { flex: 1, paddingBottom: 3 },
  subjectGrade: { color: "#1D4ED8", fontSize: 11, fontWeight: "800", lineHeight: 16, marginTop: 3 },
  markInput: { width: 110 },
  footer: { marginTop: 2, paddingBottom: 8 },
});
