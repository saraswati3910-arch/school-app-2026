import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, AppModal, EmptyState, Field, PillSelector, SectionTitle, schoolStyles } from "@/components/school-ui";
import { exportClassLedgerExcel, exportClassMarksheetsPdf } from "@/lib/exam-export";
import { CLASS_NUMBERS, EXAM_TERMS, calculateExamResult, calculateWeightedExamResult, getClassLabel, getExamRecord, type ExamSubject, type ExamTerm, type SchoolClass } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

const CLASS_OPTIONS = CLASS_NUMBERS.map((classNumber) => ({ label: getClassLabel(classNumber), value: classNumber }));
const TERM_OPTIONS = [{ label: "Yearly · Final Exam 2083", value: "Yearly" as ExamTerm }];

export default function ExamsScreen() {
  const router = useRouter();
  const { access, state, schoolIdentity, addExamSubject, updateExamSubject, deleteExamSubject } = useSchoolData();
  const [classNumber, setClassNumber] = useState<SchoolClass>(1);
  const [term, setTerm] = useState<ExamTerm>("Yearly");
  const [showSubjects, setShowSubjects] = useState(false);

  const subjects = useMemo(
    () => state.examSubjects.filter((subject) => subject.classNumber === classNumber).sort((left, right) => left.name.localeCompare(right.name)),
    [classNumber, state.examSubjects],
  );
  const students = useMemo(
    () => state.students.filter((student) => student.isActive !== false && student.classNumber === classNumber).sort((left, right) => left.fullName.localeCompare(right.fullName)),
    [classNumber, state.students],
  );
  const downloadClassLedger = async () => {
    if (!students.length || !subjects.length) {
      Alert.alert("Set up the class first", "Add students and subjects before downloading the class-wise marks ledger.");
      return;
    }
    try {
      await exportClassLedgerExcel({
        schoolName: schoolIdentity.name,
        schoolAddress: schoolIdentity.address,
        classNumber,
        term,
        subjects,
        students,
        examRecords: state.examRecords,
        schoolMetadata: schoolIdentity,
      });
    } catch (error) {
      Alert.alert("Excel download unavailable", error instanceof Error ? error.message : "The class-wise marks ledger could not be created or shared.");
    }
  };

  const downloadBulkMarksheets = async () => {
    if (!students.length || !subjects.length) { Alert.alert("Set up the class first", "Add students and subjects before printing marksheets."); return; }
    try {
      await exportClassMarksheetsPdf(students.map((student) => {
        const record = getExamRecord(state.examRecords, student.id, term);
        return { schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, student, term, subjects, marks: record?.marks ?? {}, record, result: calculateWeightedExamResult(subjects, classNumber, record), schoolMetadata: schoolIdentity };
      }));
    } catch (error) { Alert.alert("Bulk PDF unavailable", error instanceof Error ? error.message : "The class marksheets could not be created or shared."); }
  };

  const openMarksEntry = (component?: "internal" | "participation" | "external" | "final") => {
    const suffix = `&component=${component ?? (classNumber <= 8 ? "external" : "final")}`;
    router.push(`/subject-marks?classNumber=${classNumber}&term=${encodeURIComponent(term)}${suffix}` as never);
  };

  const completedLedgers = students.filter((student) => {
    const result = calculateWeightedExamResult(subjects, classNumber, getExamRecord(state.examRecords, student.id, term));
    return result.enteredSubjects === subjects.length && subjects.length > 0;
  }).length;

  return (
    <ScreenContainer>
      <View style={schoolStyles.page}>
        <FlatList
          contentContainerStyle={schoolStyles.listContent}
          data={students}
          keyExtractor={(student) => student.id}
          ListEmptyComponent={<EmptyState icon="groups" title="No students in this class" message="Add students to the class register before entering exam marks." />}
          ListHeaderComponent={
            <View style={styles.header}>
              <SectionTitle title="Exam marks" subtitle="2083: Final Exam marks and internal evaluation by class." />
              <PillSelector items={CLASS_OPTIONS} label="Class" onChange={setClassNumber} value={classNumber} />
              <PillSelector items={TERM_OPTIONS} label="Examination" onChange={setTerm} value={term} />
              <View style={styles.ruleCard}>
                <Text style={styles.ruleTitle}>CDC assessment pathway</Text>
                <Text style={styles.ruleText}>{term !== "Yearly"
                  ? "First Term and Second Term: direct marks only; internal evaluation is not added."
                  : classNumber <= 5
                    ? "Final Exam: internal marks out of 50 + final exam out of 50."
                    : classNumber <= 8
                      ? "Final Exam: internal evaluation out of 50 + final exam out of 50."
                      : "Final Exam: internal evaluation out of 25 + final exam out of 75."}</Text>
              </View>
              <View style={[schoolStyles.card, styles.subjectCard]}>
                <View style={styles.subjectCardTop}>
                  <View style={styles.subjectIcon}><MaterialIcons color="#1D4ED8" name="tune" size={20} /></View>
                  <View style={styles.subjectCopy}>
                    <Text style={styles.subjectTitle}>{subjects.length} subjects configured</Text>
                    <Text style={styles.subjectText}>Add school subjects or edit the full and pass marks for {getClassLabel(classNumber)}.</Text>
                  </View>
                </View>
                <View style={styles.subjectButtons}>
                  {access.canManageSchool ? <><AppButton compact icon="edit" label="Add or edit subjects" onPress={() => setShowSubjects(true)} variant="outline" />
                  <AppButton compact icon="admin-panel-settings" label="Manage teacher marks access" onPress={() => router.push("/marks-access" as never)} variant="outline" /></> : null}
                  {subjects.some((subject) => access.canEditMarks(classNumber, term, subject.id)) ? term === "Yearly" ? <>
                    <AppButton compact icon="edit-note" label={classNumber <= 5 ? "Enter internal marks (50)" : "Enter internal evaluation"} onPress={() => openMarksEntry(classNumber <= 5 ? "internal" : "participation")} />
                    <AppButton compact icon="playlist-add" label={`Enter final exam marks (${classNumber <= 8 ? 50 : 75})`} onPress={() => openMarksEntry(classNumber <= 8 ? "external" : "final")} variant="outline" />
                  </> : <AppButton compact icon="edit-note" label={`Enter direct marks (${classNumber <= 8 ? 50 : 75})`} onPress={() => openMarksEntry(classNumber <= 8 ? "external" : "final")} /> : null}
                  <AppButton compact icon="picture-as-pdf" label="Print all marksheets (PDF)" onPress={() => { void downloadBulkMarksheets(); }} variant="secondary" />
                  <AppButton compact icon="download" label="Download class ledger (Excel)" onPress={() => { void downloadClassLedger(); }} variant="success" />
                  {!access.canManageSchool && !subjects.some((subject) => access.canEditMarks(classNumber, term, subject.id)) ? <Text style={styles.readOnlyText}>Read-only access: view results and ledgers; the administrator must assign a class, subject, and term before marks entry.</Text> : null}
                </View>
              </View>
              <View style={styles.progressRow}>
                <Text style={styles.progressText}>{completedLedgers}/{students.length} complete ledgers</Text>
                <Text style={styles.progressText}>{term}</Text>
              </View>
              <Text style={styles.listTitle}>Student marks ledger</Text>
              <Text style={styles.listHint}>Tap a student to enter marks or view the automatic result.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const result = calculateWeightedExamResult(subjects, classNumber, getExamRecord(state.examRecords, item.id, term));
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.fullName} marks ledger`}
                onPress={() => router.push(`/student-ledger?studentId=${item.id}&term=${encodeURIComponent(term)}` as never)}
                style={({ pressed }) => [schoolStyles.card, styles.studentRow, pressed && styles.pressed]}
              >
                <View style={styles.avatar}><Text style={styles.avatarText}>{item.fullName.slice(0, 1).toUpperCase()}</Text></View>
                <View style={styles.studentCopy}>
                  <Text style={schoolStyles.itemTitle}>{item.fullName}</Text>
                  <Text style={schoolStyles.itemSubtitle}>
                    {result.enteredSubjects ? `${result.obtainedMarks}/${result.fullMarks} · ${result.percentage}% · ${result.grade} · GPA ${result.gpa?.toFixed(2) ?? "—"}` : "Marks not entered"}
                  </Text>
                </View>
                {result.enteredSubjects === subjects.length && subjects.length ? <View style={[styles.resultPill, result.passed ? styles.passPill : styles.pendingPill]}><Text style={[styles.resultPillText, result.passed ? styles.passText : styles.pendingText]}>{result.passed ? "Pass" : "Check"}</Text></View> : null}
                <MaterialIcons color="#8290A5" name="chevron-right" size={23} />
              </Pressable>
            );
          }}
          showsVerticalScrollIndicator={false}
        />
      </View>
      <SubjectManager
        classNumber={classNumber}
        onAdd={addExamSubject}
        onClose={() => setShowSubjects(false)}
        onDelete={deleteExamSubject}
        onUpdate={updateExamSubject}
        subjects={subjects}
        visible={showSubjects}
      />
    </ScreenContainer>
  );
}

function SubjectManager({ classNumber, subjects, visible, onClose, onAdd, onUpdate, onDelete }: {
  classNumber: SchoolClass;
  subjects: ExamSubject[];
  visible: boolean;
  onClose: () => void;
  onAdd: (input: Omit<ExamSubject, "id" | "createdAt" | "updatedAt">) => void;
  onUpdate: (id: string, input: Omit<ExamSubject, "id" | "createdAt" | "updatedAt">) => void;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState<ExamSubject | null>(null);
  const [name, setName] = useState("");
  const [fullMarks, setFullMarks] = useState("100");
  const [passMarks, setPassMarks] = useState("35");
  const reset = () => { setEditing(null); setName(""); setFullMarks("100"); setPassMarks("35"); };
  const select = (subject: ExamSubject) => { setEditing(subject); setName(subject.name); setFullMarks(String(subject.fullMarks)); setPassMarks(String(subject.passMarks)); };
  const save = () => {
    const full = Number(fullMarks);
    const pass = Number(passMarks);
    if (!name.trim() || !Number.isFinite(full) || full <= 0 || !Number.isFinite(pass) || pass < 0 || pass > full) {
      Alert.alert("Check subject details", "Enter a subject name, valid full marks, and pass marks not greater than the full marks.");
      return;
    }
    const input = { classNumber, name: name.trim(), fullMarks: full, passMarks: pass };
    if (editing) onUpdate(editing.id, input); else onAdd(input);
    reset();
  };
  const remove = () => {
    if (!editing) return;
    Alert.alert("Remove subject?", `${editing.name} and its entered marks will be removed from this class.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { onDelete(editing.id); reset(); } },
    ]);
  };

  return (
    <AppModal onClose={() => { reset(); onClose(); }} title={`${getClassLabel(classNumber)} subjects`} visible={visible}>
      <FlatList
        contentContainerStyle={schoolStyles.formContent}
        data={subjects}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <View style={styles.formHeader}>
            <Text style={styles.modalHint}>{editing ? "Update the selected subject and marks." : "Add a subject, then set its full and pass marks."}</Text>
            <Field autoCapitalize="words" label="Subject name" onChangeText={setName} placeholder="e.g. Nepali" value={name} />
            <View style={styles.markFields}>
              <View style={styles.markField}><Field keyboardType="decimal-pad" label="Full marks" onChangeText={setFullMarks} placeholder="100" value={fullMarks} /></View>
              <View style={styles.markField}><Field keyboardType="decimal-pad" label="Pass marks" onChangeText={setPassMarks} placeholder="35" value={passMarks} /></View>
            </View>
            <View style={styles.formActions}>
              <AppButton icon={editing ? "save" : "add"} label={editing ? "Update subject" : "Add subject"} onPress={save} />
              {editing ? <><AppButton icon="delete-outline" label="Remove subject" onPress={remove} variant="danger" /><AppButton label="Cancel edit" onPress={reset} variant="outline" /></> : null}
              <Text style={styles.configuredTitle}>Configured subjects</Text>
            </View>
          </View>
        }
        ListEmptyComponent={<EmptyState icon="menu-book" title="No subjects yet" message="Add the subjects before entering student marks." />}
        renderItem={({ item }) => <Pressable onPress={() => select(item)} style={({ pressed }) => [styles.subjectRow, editing?.id === item.id && styles.subjectRowSelected, pressed && styles.pressed]}><View style={styles.subjectListCopy}><Text style={styles.subjectListName}>{item.name}</Text><Text style={styles.subjectListMarks}>Full {item.fullMarks} · Pass {item.passMarks}</Text></View><MaterialIcons color="#1D4ED8" name="edit" size={19} /></Pressable>}
      />
    </AppModal>
  );
}

const styles = StyleSheet.create({
  header: { gap: 14, marginBottom: 2 },
  ruleCard: { backgroundColor: "#F4F8FF", borderColor: "#C9D9F7", borderRadius: 12, borderWidth: 1, gap: 4, padding: 12 },
  ruleTitle: { color: "#1E3A8A", fontSize: 13, fontWeight: "800", lineHeight: 18 },
  ruleText: { color: "#486581", fontSize: 12, lineHeight: 17 },
  subjectCard: { gap: 14, padding: 14 },
  subjectCardTop: { flexDirection: "row", gap: 11 },
  subjectIcon: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 12, height: 38, justifyContent: "center", width: 38 },
  subjectCopy: { flex: 1 },
  subjectTitle: { color: "#102A43", fontSize: 14, fontWeight: "800", lineHeight: 19 },
  subjectText: { color: "#62738C", fontSize: 12, lineHeight: 17, marginTop: 2 },
  subjectButtons: { gap: 8 },
  readOnlyText: { color: "#486581", fontSize: 12, fontWeight: "700", lineHeight: 17 },
  progressRow: { flexDirection: "row", justifyContent: "space-between" },
  progressText: { color: "#486581", fontSize: 12, fontWeight: "700", lineHeight: 17 },
  listTitle: { color: "#102A43", fontSize: 18, fontWeight: "800", lineHeight: 23, marginTop: 2 },
  listHint: { color: "#62738C", fontSize: 12, lineHeight: 17, marginTop: -9 },
  studentRow: { alignItems: "center", flexDirection: "row", gap: 10, padding: 13 },
  pressed: { opacity: 0.72 },
  avatar: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 18, height: 36, justifyContent: "center", width: 36 },
  avatarText: { color: "#1D4ED8", fontSize: 14, fontWeight: "800" },
  studentCopy: { flex: 1 },
  resultPill: { borderRadius: 9, paddingHorizontal: 8, paddingVertical: 5 },
  passPill: { backgroundColor: "#EAF7EE" },
  pendingPill: { backgroundColor: "#FFF3E5" },
  resultPillText: { fontSize: 11, fontWeight: "800", lineHeight: 14 },
  passText: { color: "#15803D" },
  pendingText: { color: "#B45309" },
  formHeader: { gap: 14 },
  modalHint: { color: "#62738C", fontSize: 13, lineHeight: 19 },
  markFields: { flexDirection: "row", gap: 10 },
  markField: { flex: 1 },
  formActions: { gap: 9, marginTop: 2 },
  configuredTitle: { color: "#334E68", fontSize: 13, fontWeight: "800", lineHeight: 18, marginTop: 4 },
  subjectRow: { alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "#E4EAF3", borderRadius: 14, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", marginBottom: 8, padding: 13 },
  subjectRowSelected: { borderColor: "#1D4ED8", backgroundColor: "#F3F7FF" },
  subjectListCopy: { flex: 1 },
  subjectListName: { color: "#102A43", fontSize: 15, fontWeight: "800", lineHeight: 20 },
  subjectListMarks: { color: "#62738C", fontSize: 12, lineHeight: 17, marginTop: 1 },
});
