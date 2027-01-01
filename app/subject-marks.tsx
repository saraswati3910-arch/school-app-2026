import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, PillSelector, SectionTitle, schoolStyles } from "@/components/school-ui";
import { CLASS_NUMBERS, getDirectExamSubject, getExamComponentMax, getExamRecord, isSchoolClass, usesSplitInternalEvaluation, type ExamMarksComponent, type ExamTerm, type SchoolClass } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

const CLASS_OPTIONS = CLASS_NUMBERS.map((classNumber) => ({ label: `Class ${classNumber}`, value: classNumber }));
const TERM_OPTIONS = [{ label: "Yearly · Final Exam 2083", value: "Yearly" as ExamTerm }];
function splitActivityOptions(subjectName: string) {
  const name = subjectName.toLowerCase();
  const activity20 = /nepali|english/.test(name) ? "Listening & speaking (20)" : /mathematics/.test(name) ? "Problem-solving & application (20)" : "Practical investigation (20)";
  const activity16 = /nepali|english/.test(name) ? "Reading & writing (16)" : /mathematics/.test(name) ? "Presentation & record keeping (16)" : "Project / report (16)";
  return [
    { label: "Participation (4)", value: "participation" as const },
    { label: activity20, value: "practical" as const },
    { label: activity16, value: "project" as const },
    { label: "Internal / terminal exam (10)", value: "internalExam" as const },
    { label: "Final exam (50)", value: "external" as const },
  ];
}
const COMPONENT_OPTIONS_6_8_COMBINED = [
  { label: "Participation (4)", value: "participation" as const },
  { label: "Project / practical work (36)", value: "projectPractical" as const },
  { label: "Internal / trimester exam (10)", value: "internalExam" as const },
  { label: "Final exam (50)", value: "external" as const },
];
const COMPONENT_OPTIONS_9_10 = [
  { label: "Participation (3)", value: "participation" as const },
  { label: "Project / practical work (16)", value: "project" as const },
  { label: "Internal / trimester exam (6)", value: "internalExam" as const },
  { label: "Final exam (75)", value: "final" as const },
];
export default function SubjectMarksScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ classNumber?: string; term?: string; subjectId?: string; component?: string }>();
  const { access, state, saveSubjectMarks } = useSchoolData();
  const routeClass = Number(params.classNumber);
  const [classNumber, setClassNumber] = useState<SchoolClass>(isSchoolClass(routeClass) ? routeClass : 1);
  const [term, setTerm] = useState<ExamTerm>("Yearly");
  const [subjectId, setSubjectId] = useState(params.subjectId ?? "");
  const requestedComponent = params.component as ExamMarksComponent;
  const requestedInternal = ["internal", "participation", "project", "practical", "projectPractical", "internalExam"].includes(requestedComponent);
  const [component, setComponent] = useState<ExamMarksComponent>(
    term === "Yearly" && requestedInternal ? requestedComponent : (classNumber >= 9 ? "final" : "external"),
  );
  const previousClass = useRef(classNumber);
  const subjects = useMemo(() => state.examSubjects.filter((subject) => subject.classNumber === classNumber).sort((left, right) => left.name.localeCompare(right.name)), [classNumber, state.examSubjects]);
  const subject = subjects.find((item) => item.id === subjectId) ?? subjects[0];
  const directSubject = subject ? getDirectExamSubject(subject, classNumber) : undefined;
  const splitInternal = Boolean(subject && usesSplitInternalEvaluation(subject.name));
  const yearlyComponents = classNumber <= 5
    ? [{ label: "Internal marks (50)", value: "internal" as const }, { label: "Final exam (50)", value: "external" as const }]
    : classNumber <= 8
      ? (splitInternal && subject ? splitActivityOptions(subject.name) : COMPONENT_OPTIONS_6_8_COMBINED)
      : COMPONENT_OPTIONS_9_10;
  const componentOptions = term === "Yearly"
    ? yearlyComponents
    : [{ label: `Direct marks (${classNumber <= 8 ? 50 : 75})`, value: (classNumber >= 9 ? "final" : "external") as ExamMarksComponent }];
  const isInternalEntry = ["internal", "participation", "project", "practical", "projectPractical", "internalExam"].includes(component);
  const students = useMemo(() => state.students.filter((student) => student.isActive !== false && student.classNumber === classNumber).sort((left, right) => left.fullName.localeCompare(right.fullName)), [classNumber, state.students]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const savingRef = useRef(false);
  const combinedKey = (studentId: string, field: ExamMarksComponent) => `${studentId}::${field}`;
  const combinedEntry = term === "Yearly" && classNumber >= 6;

  useEffect(() => {
    if (subjects[0] && !subjects.some((item) => item.id === subjectId)) setSubjectId(subjects[0].id);
  }, [subjectId, subjects]);

  useEffect(() => {
    if (previousClass.current !== classNumber) {
      setComponent(classNumber >= 9 ? "final" : "external");
      previousClass.current = classNumber;
    }
  }, [classNumber]);

  useEffect(() => {
    if (term !== "Yearly") {
      const direct = classNumber >= 9 ? "final" : "external";
      if (component !== direct) setComponent(direct);
      return;
    }
    if (!yearlyComponents.some((option) => option.value === component)) setComponent(classNumber >= 9 ? "final" : "external");
  }, [classNumber, component, term, yearlyComponents]);

  useEffect(() => {
    if (savingRef.current) return;
    if (!subject) {
      setDrafts({});
      return;
    }
    const fields: ExamMarksComponent[] = classNumber >= 9
      ? ["participation", "project", "internalExam", "final"]
      : splitInternal
        ? ["participation", "practical", "project", "internalExam", "external"]
        : ["participation", "projectPractical", "internalExam", "external"];
    const next: Record<string, string> = {};
    students.forEach((student) => {
      const record = getExamRecord(state.examRecords, student.id, term);
      const read = (field: ExamMarksComponent) => {
        if (!record) return undefined;
        if (field === "internal") return record.internalMarks?.[subject.id];
        if (field === "participation") return record.participationMarks?.[subject.id];
        if (field === "project") return record.projectMarks?.[subject.id];
        if (field === "practical") return record.practicalMarks?.[subject.id];
        if (field === "projectPractical") return record.projectPracticalMarks?.[subject.id];
        if (field === "internalExam") return record.internalExamMarks?.[subject.id];
        if (field === "final") return record.marks[subject.id] ?? record.finalMarks?.[subject.id];
        return record.marks[subject.id] ?? record.externalMarks?.[subject.id];
      };
      next[student.id] = read(component) === undefined ? "" : String(read(component));
      fields.forEach((field) => {
        const saved = read(field);
        next[combinedKey(student.id, field)] = saved === undefined ? "" : String(saved);
      });
    });
    setDrafts(next);
  }, [state.examRecords, students, subject, term, component, classNumber, splitInternal]);

  const canEdit = Boolean(subject && access.canEditMarks(classNumber, term, subject.id));
  const enteredCount = students.filter((student) => combinedEntry
    ? componentOptions.some((option) => (drafts[combinedKey(student.id, option.value)] ?? "").trim() !== "")
    : (drafts[student.id] ?? "").trim() !== "").length;
  const componentMax = getExamComponentMax(classNumber, component, subject?.name ?? "");
  const save = async () => {
    if (!canEdit) {
      Alert.alert("Marks are read-only", "The administrator has not assigned this Gmail to this class, subject, and examination term.");
      return;
    }
    if (!subject) return;
    savingRef.current = true;
    try {
      if (combinedEntry) {
        const pending: Array<{ field: ExamMarksComponent; marks: Record<string, number | null> }> = [];
        let savedCount = 0;
        // Validate every entered cell before the first save, preventing avoidable partial saves.
        for (const option of componentOptions) {
          const marksByStudent: Record<string, number | null> = {};
          const field = option.value as ExamMarksComponent;
          const maximum = getExamComponentMax(classNumber, field, subject.name);
          students.forEach((student) => {
            const value = (drafts[combinedKey(student.id, field)] ?? "").trim();
            // Empty inputs are deliberately omitted so existing saved marks are never deleted.
            if (!value) return;
            const mark = Number(value);
            if (!Number.isFinite(mark) || mark < 0 || mark > maximum) {
              throw new Error(`${student.fullName}: ${option.label} मा 0 देखि ${maximum} सम्मको अंक राख्नुहोस्।`);
            }
            marksByStudent[student.id] = mark;
          });
          if (Object.keys(marksByStudent).length) pending.push({ field, marks: marksByStudent });
        }
        if (!pending.length) {
          Alert.alert("अंक राखिएको छैन", "कम्तीमा एक जना विद्यार्थीको अंक भरेर मात्र सुरक्षित गर्नुहोस्।");
          return;
        }
        for (const item of pending) {
          await saveSubjectMarks(classNumber, term, subject.id, item.marks, item.field);
          savedCount += Object.keys(item.marks).length;
        }
        if (!savedCount) {
          Alert.alert("अंक राखिएको छैन", "कम्तीमा एक जना विद्यार्थीको अंक भरेर मात्र सुरक्षित गर्नुहोस्।");
          return;
        }
        Alert.alert("अंक सुरक्षित भयो", `${subject.name} का आन्तरिक र बाह्य अंक सुरक्षित गरियो।`);
        return;
      }
      const marksByStudent: Record<string, number | null> = {};
      for (const student of students) {
        const value = drafts[student.id]?.trim() ?? "";
        if (!value) continue;
        const mark = Number(value);
        if (!Number.isFinite(mark) || mark < 0 || mark > componentMax) {
          Alert.alert("Check marks", `${student.fullName}: enter a mark between 0 and ${componentMax} for ${component}.`);
          return;
        }
        marksByStudent[student.id] = mark;
      }
      if (!Object.keys(marksByStudent).length) {
        Alert.alert("No marks entered", "Enter at least one student's mark before saving.");
        return;
      }
      await saveSubjectMarks(classNumber, term, subject.id, marksByStudent, component);
      Alert.alert("Subject marks saved", `${subject.name} marks were updated for Class ${classNumber}, ${term}.`);
    } catch (error) {
      Alert.alert("Marks could not be saved", error instanceof Error ? error.message : "Please try again.");
    } finally {
      savingRef.current = false;
    }
  };

  return (
    <ScreenContainer>
      <View style={schoolStyles.page}>
        <FlatList
          contentContainerStyle={schoolStyles.listContent}
          data={students}
          keyExtractor={(student) => student.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<EmptyState icon="groups" title="No students in this class" message="Add students before entering subject marks." />}
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.navRow}>
                <Pressable accessibilityLabel="Back to exams" onPress={() => router.back()} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}><MaterialIcons color="#102A43" name="arrow-back" size={22} /></Pressable>
                <View style={styles.navCopy}><SectionTitle title="Subject-wise marks" subtitle="Choose one subject, then enter marks for all students." /></View>
              </View>
              <PillSelector items={CLASS_OPTIONS} label="Class" onChange={setClassNumber} value={classNumber} />
              <PillSelector items={TERM_OPTIONS} label="Examination" onChange={setTerm} value={term} />
              <View style={styles.internalNotice}>
                <MaterialIcons color="#1D4ED8" name="info-outline" size={18} />
                <Text style={styles.internalNoticeText}>{term !== "Yearly"
                  ? "First Term and Second Term use direct marks only. Internal evaluation is not added."
                  : classNumber <= 5
                    ? "Final GPA combines internal marks (50) + final exam marks (50). Enter each separately."
                    : classNumber <= 8
                      ? "Final GPA combines internal evaluation (50) + final exam (50). Complete every internal component."
                      : "Final GPA combines internal evaluation (25) + final exam (75). Complete every internal component."}</Text>
              </View>
              {term === "Yearly" && classNumber >= 6 ? <View style={styles.combinedIntro}>
                <View style={styles.componentPanelHeading}>
                  <View style={styles.componentPanelCopy}>
                    <Text style={styles.componentPanelTitle}>एकै ठाउँमा सबै अंक प्रविष्टि</Text>
                    <Text style={styles.componentPanelHint}>प्रत्येक विद्यार्थीको कार्डमै आन्तरिक र बाह्य दुवै अंक भर्नुहोस्। खाली बाकसले पहिलेको अंक मेटाउँदैन।</Text>
                  </View>
                  <View style={styles.totalBadge}><Text style={styles.totalBadgeNumber}>{classNumber <= 8 ? "100" : "100"}</Text><Text style={styles.totalBadgeLabel}>कुल अंक</Text></View>
                </View>
                <View style={styles.combinedLegend}><Text style={styles.internalLegend}>आन्तरिक {classNumber <= 8 ? "50" : "25"}</Text><Text style={styles.externalLegend}>बाह्य {classNumber <= 8 ? "50" : "75"}</Text></View>
              </View> : <PillSelector items={componentOptions} label={term === "Yearly" ? "Final examination component" : "Marks type"} onChange={(value) => setComponent(value as ExamMarksComponent)} value={component} />}
              {subjects.length ? <PillSelector items={subjects.map((item) => ({ label: item.name.split("(")[0].trim(), value: item.id }))} label="Subject" onChange={setSubjectId} value={subject?.id ?? ""} /> : null}
              {subject && directSubject ? <View style={[schoolStyles.card, styles.subjectBanner]}><View><Text style={styles.subjectBannerTitle}>{subject.name}</Text><Text style={styles.subjectBannerText}>{combinedEntry ? `आन्तरिक ${classNumber <= 8 ? 50 : 25} + बाह्य ${classNumber <= 8 ? 50 : 75} · सबै अंक एउटै कार्डमा` : `${isInternalEntry ? "Internal component" : term === "Yearly" ? "Final exam" : "Direct exam"} · Maximum ${componentMax} marks · Subject total ${term === "Yearly" ? 100 : directSubject.fullMarks}`}</Text></View><View style={styles.entryBadge}><Text style={styles.entryBadgeText}>{enteredCount}/{students.length}</Text><Text style={styles.entryBadgeCaption}>entered</Text></View></View> : <EmptyState icon="menu-book" title="Set up subjects first" message="Go back to Exams and use Add or edit subjects for this class." />}
              {subject && !combinedEntry ? <View style={styles.columnLabels}><Text style={styles.studentColumn}>Student name</Text><Text style={styles.markColumn}>Marks</Text></View> : null}
              {!canEdit ? <View style={styles.readOnlyNotice}><Text style={styles.readOnlyText}>Read-only access: the administrator must assign this Gmail to this class, subject, and examination term.</Text></View> : null}
            </View>
          }
          renderItem={({ item, index }) => {
            if (!subject) return null;
            if (!combinedEntry) return <View style={[schoolStyles.card, styles.studentRow]}><View style={styles.studentCopy}><Text style={styles.rollNumber}>{String(index + 1).padStart(2, "0")}</Text><View style={styles.studentNameBlock}><Text style={schoolStyles.itemTitle}>{item.fullName}</Text><Text style={schoolStyles.itemSubtitle}>Class {item.classNumber}</Text></View></View><TextInput accessibilityLabel={`${item.fullName} ${subject.name} marks`} editable={canEdit} keyboardType="decimal-pad" onChangeText={(value) => setDrafts((previous) => ({ ...previous, [item.id]: value }))} placeholder={`0–${componentMax}`} placeholderTextColor="#8290A5" returnKeyType="next" style={[styles.markInput, !canEdit && styles.markInputDisabled]} value={drafts[item.id] ?? ""} /></View>;
            const internalFields = componentOptions.filter((option) => option.value !== "external" && option.value !== "final");
            const externalField = componentOptions.find((option) => option.value === "external" || option.value === "final");
            const internalValues = internalFields.map((option) => (drafts[combinedKey(item.id, option.value)] ?? "").trim());
            const internalComplete = internalValues.every((value) => value !== "");
            const internalTotal = internalComplete ? internalValues.reduce((sum, value) => sum + Number(value), 0) : null;
            const externalValue = externalField ? (drafts[combinedKey(item.id, externalField.value)] ?? "") : "";
            return <View style={[schoolStyles.card, styles.combinedStudentCard]}>
              <View style={styles.combinedStudentHeading}>
                <View style={styles.studentCopy}><Text style={styles.rollNumber}>{String(index + 1).padStart(2, "0")}</Text><View style={styles.studentNameBlock}><Text style={styles.combinedStudentName}>{item.fullName}</Text><Text style={schoolStyles.itemSubtitle}>कक्षा {item.classNumber}</Text></View></View>
                <View style={styles.studentTotalBadge}><Text style={styles.studentTotalValue}>{internalTotal === null ? "—" : internalTotal}</Text><Text style={styles.studentTotalLabel}>आन्तरिक / {classNumber <= 8 ? 50 : 25}</Text></View>
              </View>
              <View style={styles.inputSection}>
                <View style={styles.inputSectionTitleRow}><Text style={styles.internalSectionTitle}>आन्तरिक मूल्याङ्कन</Text><Text style={styles.inputSectionTotal}>पूर्णाङ्क {classNumber <= 8 ? 50 : 25}</Text></View>
                <View style={styles.marksGrid}>
                  {internalFields.map((option) => <View key={option.value} style={styles.markField}>
                    <Text style={styles.markFieldLabel}>{option.label.replace(/\s*\(\d+\)$/, "")}</Text>
                    <View style={styles.markInputRow}><TextInput accessibilityLabel={`${item.fullName} ${option.label}`} editable={canEdit} keyboardType="decimal-pad" selectTextOnFocus onChangeText={(value) => setDrafts((previous) => ({ ...previous, [combinedKey(item.id, option.value)]: value }))} placeholder="0" placeholderTextColor="#8A9AAF" style={[styles.largeMarkInput, styles.internalMarkInput, !canEdit && styles.markInputDisabled]} value={drafts[combinedKey(item.id, option.value)] ?? ""} /><Text style={styles.markMax}>/ {getExamComponentMax(classNumber, option.value, subject.name)}</Text></View>
                  </View>)}
                </View>
              </View>
              {externalField ? <View style={[styles.inputSection, styles.externalInputSection]}>
                <View style={styles.inputSectionTitleRow}><Text style={styles.externalSectionTitle}>बाह्य / अन्तिम परीक्षा</Text><Text style={styles.inputSectionTotal}>पूर्णाङ्क {getExamComponentMax(classNumber, externalField.value, subject.name)}</Text></View>
                <View style={styles.externalInputRow}><TextInput accessibilityLabel={`${item.fullName} external exam marks`} editable={canEdit} keyboardType="decimal-pad" selectTextOnFocus onChangeText={(value) => setDrafts((previous) => ({ ...previous, [combinedKey(item.id, externalField.value)]: value }))} placeholder="अंक लेख्नुहोस्" placeholderTextColor="#8A9AAF" style={[styles.largeMarkInput, styles.externalMarkInput, !canEdit && styles.markInputDisabled]} value={externalValue} /><Text style={styles.markMax}>/ {getExamComponentMax(classNumber, externalField.value, subject.name)}</Text></View>
              </View> : null}
            </View>;
          }}
          ListFooterComponent={subject && students.length ? <View style={styles.footer}><Text style={styles.footerHint}>{term === "Yearly"
            ? isInternalEntry
              ? "Internal scores are used only for the separate final GPA report. They are never added to First Term or Second Term results."
              : "Final exam marks are saved separately. Print with Internal Marks combines them with completed internal scores without displaying the marks."
            : "First Term and Second Term results use these direct marks only; internal evaluation is not included."}</Text>{canEdit ? <AppButton icon="save" label={combinedEntry ? "सबै आन्तरिक + बाह्य अंक सुरक्षित गर्नुहोस्" : `Save ${subject.name.split("(")[0].trim()} ${isInternalEntry ? "internal" : "final"} marks`} onPress={() => { void save(); }} /> : null}</View> : null}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 14, marginBottom: 2 },
  navRow: { alignItems: "flex-start", flexDirection: "row", gap: 11 },
  navCopy: { flex: 1 },
  backButton: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 18, height: 36, justifyContent: "center", marginTop: 2, width: 36 },
  pressed: { opacity: 0.72 },
  internalNotice: { alignItems: "flex-start", backgroundColor: "#EEF5FF", borderColor: "#C9D9F7", borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, padding: 10 },
  componentPanel: { backgroundColor: "#F6F9FE", borderColor: "#DCE7F5", borderRadius: 15, borderWidth: 1, gap: 12, padding: 12 },
  combinedIntro: { backgroundColor: "#F6F9FE", borderColor: "#DCE7F5", borderRadius: 15, borderWidth: 1, gap: 12, padding: 14 },
  combinedLegend: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  internalLegend: { backgroundColor: "#E7F0FF", borderRadius: 9, color: "#174A85", fontSize: 13, fontWeight: "900", overflow: "hidden", paddingHorizontal: 12, paddingVertical: 8 },
  externalLegend: { backgroundColor: "#E5F7EE", borderRadius: 9, color: "#17613A", fontSize: 13, fontWeight: "900", overflow: "hidden", paddingHorizontal: 12, paddingVertical: 8 },
  combinedStudentCard: { borderColor: "#D9E3F0", borderRadius: 17, borderWidth: 1, gap: 14, padding: 14 },
  combinedStudentHeading: { alignItems: "center", flexDirection: "row", gap: 10, justifyContent: "space-between" },
  combinedStudentName: { color: "#102A43", flexShrink: 1, fontSize: 17, fontWeight: "900", lineHeight: 23 },
  studentTotalBadge: { alignItems: "center", backgroundColor: "#EDF4FF", borderColor: "#D4E3F8", borderRadius: 12, borderWidth: 1, minWidth: 82, paddingHorizontal: 9, paddingVertical: 7 },
  studentTotalValue: { color: "#174A85", fontSize: 21, fontWeight: "900" },
  studentTotalLabel: { color: "#42658C", fontSize: 9, fontWeight: "800" },
  inputSection: { backgroundColor: "#F4F8FF", borderColor: "#DCE8F8", borderRadius: 13, borderWidth: 1, gap: 10, padding: 11 },
  externalInputSection: { backgroundColor: "#F0FAF4", borderColor: "#CFEBDD" },
  inputSectionTitleRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", gap: 8 },
  internalSectionTitle: { color: "#174A85", fontSize: 14, fontWeight: "900" },
  externalSectionTitle: { color: "#17613A", fontSize: 14, fontWeight: "900" },
  inputSectionTotal: { color: "#62738C", fontSize: 11, fontWeight: "800" },
  marksGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  markField: { flexBasis: "47%", flexGrow: 1, gap: 6, minWidth: 118 },
  markFieldLabel: { color: "#40566F", fontSize: 12, fontWeight: "800", lineHeight: 16, minHeight: 32 },
  markInputRow: { alignItems: "center", flexDirection: "row", gap: 6 },
  externalInputRow: { alignItems: "center", flexDirection: "row", gap: 10 },
  largeMarkInput: { borderRadius: 12, borderWidth: 1.5, fontSize: 23, fontWeight: "900", height: 62, paddingHorizontal: 12, textAlign: "center" },
  internalMarkInput: { backgroundColor: "#FFFFFF", borderColor: "#AFC7E8", color: "#123E70", flex: 1, minWidth: 0 },
  externalMarkInput: { backgroundColor: "#FFFFFF", borderColor: "#A8D8BA", color: "#14532D", flex: 1, maxWidth: 180 },
  markMax: { color: "#60748D", fontSize: 12, fontWeight: "800", minWidth: 32 },
  componentPanelHeading: { alignItems: "center", flexDirection: "row", gap: 10 },
  componentPanelCopy: { flex: 1, gap: 4 },
  componentPanelTitle: { color: "#173B63", fontSize: 15, fontWeight: "900" },
  componentPanelHint: { color: "#60748D", fontSize: 12, lineHeight: 17 },
  totalBadge: { alignItems: "center", backgroundColor: "#E1EDFF", borderRadius: 11, minWidth: 55, paddingHorizontal: 8, paddingVertical: 6 },
  totalBadgeNumber: { color: "#174A85", fontSize: 20, fontWeight: "900" },
  totalBadgeLabel: { color: "#42658C", fontSize: 10, fontWeight: "800" },
  componentGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  componentTile: { backgroundColor: "#FFFFFF", borderColor: "#D7E1EF", borderRadius: 12, borderWidth: 1, flexBasis: "47%", flexGrow: 1, gap: 5, minHeight: 112, padding: 10 },
  componentTileSelected: { backgroundColor: "#164E8A", borderColor: "#164E8A" },
  componentTileTop: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  componentStep: { color: "#66809E", fontSize: 11, fontWeight: "900" },
  componentSaved: { color: "#18804A", fontSize: 10, fontWeight: "800" },
  componentTileTitle: { color: "#173B63", fontSize: 14, fontWeight: "900", lineHeight: 18 },
  componentTileMarks: { color: "#275D91", fontSize: 12, fontWeight: "800" },
  componentTileAction: { color: "#71839A", fontSize: 10, fontWeight: "700" },
  componentSelectedText: { color: "#FFFFFF" },
  internalNoticeText: { color: "#24415F", flex: 1, fontSize: 12, fontWeight: "700", lineHeight: 17 },
  subjectBanner: { alignItems: "center", backgroundColor: "#F3F7FF", borderColor: "#C9D9F7", flexDirection: "row", justifyContent: "space-between", padding: 14 },
  subjectBannerTitle: { color: "#102A43", fontSize: 15, fontWeight: "800", lineHeight: 20, maxWidth: 232 },
  subjectBannerText: { color: "#486581", fontSize: 12, fontWeight: "700", lineHeight: 17, marginTop: 2 },
  entryBadge: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 10, minWidth: 53, paddingHorizontal: 7, paddingVertical: 5 },
  entryBadgeText: { color: "#1D4ED8", fontSize: 14, fontWeight: "800", lineHeight: 18 },
  entryBadgeCaption: { color: "#486581", fontSize: 9, fontWeight: "700", lineHeight: 11 },
  columnLabels: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 8 },
  studentColumn: { color: "#62738C", flex: 1, fontSize: 11, fontWeight: "800", letterSpacing: 0.7, lineHeight: 14 },
  markColumn: { color: "#62738C", fontSize: 11, fontWeight: "800", letterSpacing: 0.7, lineHeight: 14, width: 86 },
  studentRow: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 70, padding: 12 },
  studentCopy: { alignItems: "center", flex: 1, flexDirection: "row", gap: 10 },
  rollNumber: { color: "#62738C", fontSize: 11, fontWeight: "800", width: 20 },
  studentNameBlock: { flex: 1 },
  markInput: { backgroundColor: "#F8FAFD", borderColor: "#B9C9DF", borderRadius: 11, borderWidth: 1, color: "#102A43", fontSize: 17, fontWeight: "800", height: 46, paddingHorizontal: 12, textAlign: "center", width: 86 },
  markInputDisabled: { backgroundColor: "#EEF2F7", color: "#62738C" },
  readOnlyNotice: { backgroundColor: "#F3F7FC", borderRadius: 12, padding: 11 },
  readOnlyText: { color: "#486581", fontSize: 12, fontWeight: "700", lineHeight: 17 },
  footer: { gap: 10, marginTop: 4, paddingBottom: 8 },
  footerHint: { color: "#62738C", fontSize: 12, lineHeight: 17, textAlign: "center" },
});
