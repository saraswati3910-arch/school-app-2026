import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, AppModal, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { ROUTINE_DAYS, ROUTINE_TERMS, ROUTINE_PERIODS, getRoutineForClass, getRoutinePeriod } from "@/lib/class-routine";
import { exportRoutineExcel, exportRoutinePdf } from "@/lib/routine-export";
import { CLASS_NUMBERS, getClassLabel, type RoutineDay, type RoutineEntry, type SchoolClass } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

const CLASS_OPTIONS = CLASS_NUMBERS.map((classNumber) => ({ label: getClassLabel(classNumber), value: classNumber }));
const DAY_OPTIONS = ROUTINE_DAYS.map((day) => ({ label: day, value: day }));
const PERIOD_OPTIONS = ROUTINE_PERIODS.map((period) => ({ label: `P${period.id} · ${period.time}`, value: period.id }));

export default function RoutineScreen() {
  const router = useRouter();
  const { access, schoolIdentity, state } = useSchoolData();
  const [classNumber, setClassNumber] = useState<SchoolClass>(1);
  const [term, setTerm] = useState("Term 1");
  const [day, setDay] = useState<RoutineDay>("All days");
  const [editorVisible, setEditorVisible] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<RoutineEntry | undefined>();
  const terms = useMemo(() => Array.from(new Set([...ROUTINE_TERMS, ...state.routineEntries.map((entry) => entry.term)])), [state.routineEntries]);
  const lessons = useMemo(() => getRoutineForClass(state.routineEntries, classNumber, term, day), [classNumber, day, state.routineEntries, term]);
  const routineReport = useMemo(() => ({ schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, classNumber, term, day, rows: lessons.map((lesson) => ({ period: lesson.period, time: getRoutinePeriod(lesson.period)?.time ?? "", subject: lesson.subject, teachers: lesson.teacherIds.map((teacherId) => state.teachers.find((teacher) => teacher.id === teacherId)?.fullName ?? "Removed teacher").join(" · ") })) }), [classNumber, day, lessons, schoolIdentity.address, schoolIdentity.name, state.teachers, term]);

  const openNew = () => {
    if (!access.canManageSchool) {
      Alert.alert("Routine is read-only", "Only the school administrator can edit the timetable or create a weekday override.");
      return;
    }
    setSelectedEntry(undefined);
    setEditorVisible(true);
  };

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <View style={schoolStyles.page}>
        <FlatList
          contentContainerStyle={schoolStyles.listContent}
          data={lessons}
          keyExtractor={(lesson) => lesson.id}
          ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyTitle}>No timetable entries</Text><Text style={styles.emptyText}>Add a class period for this term and day, then it will be used immediately by proxy assignments.</Text>{access.canManageSchool ? <AppButton icon="add" label="Add routine period" onPress={openNew} /> : null}</View>}
          ListHeaderComponent={
            <View style={styles.header}>
              <AppButton compact icon="arrow-back" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/")} variant="outline" />
              <View>
                <Text style={schoolStyles.pageTitle}>Class routine</Text>
                <Text style={schoolStyles.pageSubtitle}>Edit the base timetable or a one-day override by term and weekday.</Text>
              </View>
              <PillSelector items={CLASS_OPTIONS} label="Class" onChange={setClassNumber} value={classNumber} />
              <Field autoCapitalize="words" label="Term" onChangeText={setTerm} placeholder="e.g. Term 1" value={term} />
              <PillSelector items={terms.map((item) => ({ label: item, value: item }))} label="Saved terms" onChange={setTerm} value={term} />
              <PillSelector items={DAY_OPTIONS} label="Routine day" onChange={setDay} value={day} />
              <View style={styles.linkCard}>
                <MaterialIcons color="#166534" name="link" size={20} />
                <Text style={styles.linkText}>The Proxy tab uses this term and day routine. Updating a lesson immediately changes the teachers who are eligible to cover that period.</Text>
              </View>
              {day !== "All days" ? <View style={styles.overrideCard}><Text style={styles.overrideTitle}>{day} manual override</Text><Text style={styles.overrideText}>Save a period for this weekday to replace the All days period for the same class, term, and period. Proxy will follow this override.</Text></View> : null}
              {access.canManageSchool ? <AppButton icon="add" label={day === "All days" ? "Add base routine period" : `Add ${day} override`} onPress={openNew} /> : <View style={styles.readOnlyCard}><Text style={styles.readOnlyText}>Read-only access: timetable changes are available to the administrator only.</Text></View>}
              <View style={styles.exportRow}><View style={styles.exportButton}><AppButton icon="table-view" label="Export Excel" onPress={() => { void exportRoutineExcel(routineReport).catch(() => Alert.alert("Excel export unavailable", "The class routine workbook could not be created or shared.")); }} variant="outline" /></View><View style={styles.exportButton}><AppButton icon="picture-as-pdf" label="Export PDF" onPress={() => { void exportRoutinePdf(routineReport).catch(() => Alert.alert("PDF export unavailable", "The class routine PDF could not be created or shared.")); }} variant="outline" /></View></View>
              {lessons.length ? <Text style={styles.sectionLabel}>SCHEDULED PERIODS</Text> : null}
            </View>
          }
          renderItem={({ item }) => <RoutineRow editable={access.canManageSchool} entry={item} onPress={() => { if (access.canManageSchool) { setSelectedEntry(item); setEditorVisible(true); } }} teachers={state.teachers} />}
          showsVerticalScrollIndicator={false}
        />
      </View>
      <RoutineEditor classNumber={classNumber} defaultDay={day} defaultTerm={term} entry={selectedEntry} onClose={() => setEditorVisible(false)} visible={editorVisible} />
    </ScreenContainer>
  );
}

function RoutineRow({ entry, teachers, onPress, editable }: { entry: RoutineEntry; teachers: { id: string; fullName: string }[]; onPress: () => void; editable: boolean }) {
  const routinePeriod = getRoutinePeriod(entry.period);
  const teacherNames = entry.teacherIds.map((teacherId) => teachers.find((teacher) => teacher.id === teacherId)?.fullName).filter(Boolean).join(" · ");
  return (
    <Pressable disabled={!editable} onPress={onPress} style={({ pressed }) => [schoolStyles.card, styles.lessonCard, pressed && styles.pressed]}>
      <View style={schoolStyles.rowBetween}>
        <View style={styles.periodBadge}><Text style={styles.periodBadgeText}>P{entry.period}</Text></View>
        <View style={styles.metaWrap}><Text style={styles.metaText}>{entry.day}</Text><Text style={styles.time}>{routinePeriod?.time}</Text></View>
      </View>
      <Text style={styles.subject}>{entry.subject}</Text>
      <View style={styles.teacherLine}><MaterialIcons color="#1D4ED8" name="person" size={18} /><Text style={styles.teacherText}>{teacherNames || "No teacher selected"}</Text>{editable ? <MaterialIcons color="#8290A5" name="edit" size={18} /> : null}</View>
    </Pressable>
  );
}

function RoutineEditor({ entry, visible, onClose, classNumber, defaultTerm, defaultDay }: { entry?: RoutineEntry; visible: boolean; onClose: () => void; classNumber: SchoolClass; defaultTerm: string; defaultDay: RoutineDay }) {
  const { state, saveRoutineEntry, deleteRoutineEntry } = useSchoolData();
  const [term, setTerm] = useState(defaultTerm);
  const [day, setDay] = useState<RoutineDay>(defaultDay);
  const [period, setPeriod] = useState("1");
  const [subject, setSubject] = useState("");
  const [teacherIds, setTeacherIds] = useState<string[]>([]);

  useEffect(() => {
    setTerm(entry?.term ?? defaultTerm);
    setDay(entry?.day ?? defaultDay);
    setPeriod(entry?.period ?? "1");
    setSubject(entry?.subject ?? "");
    setTeacherIds(entry?.teacherIds ?? []);
  }, [defaultDay, defaultTerm, entry, visible]);

  const save = () => {
    if (!term.trim() || !subject.trim() || !teacherIds.length) {
      Alert.alert("Complete routine details", "Enter the term and subject, then select at least one scheduled teacher.");
      return;
    }
    saveRoutineEntry({ classNumber, term: term.trim(), day, period, subject: subject.trim(), teacherIds });
    onClose();
  };

  const remove = () => {
    if (!entry) return;
    Alert.alert("Remove this routine period?", "This lesson will no longer be used to restrict proxy teacher availability.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { deleteRoutineEntry(entry.id); onClose(); } },
    ]);
  };

  return (
    <AppModal onClose={onClose} title={entry ? "Edit routine period" : "Add routine period"} visible={visible}>
      <ScrollView contentContainerStyle={schoolStyles.formContent} keyboardShouldPersistTaps="handled" style={schoolStyles.formScroll}>
        <Text style={styles.editorClass}>{getClassLabel(classNumber)}</Text>
        <Field autoCapitalize="words" label="Term" onChangeText={setTerm} placeholder="e.g. Term 2" value={term} />
        <PillSelector items={DAY_OPTIONS} label="Day" onChange={setDay} value={day} />
        <PillSelector items={PERIOD_OPTIONS} label="Period" onChange={setPeriod} value={period} />
        <Field label="Subject" onChangeText={setSubject} placeholder="e.g. Mathematics" value={subject} />
        <TeacherMultiSelect selectedIds={teacherIds} teachers={state.teachers} onChange={setTeacherIds} />
        <View style={schoolStyles.formActions}><AppButton icon="save" label={entry ? "Save routine period" : "Add routine period"} onPress={save} />{entry ? <AppButton label="Remove routine period" onPress={remove} variant="danger" /> : null}</View>
      </ScrollView>
    </AppModal>
  );
}

function TeacherMultiSelect({ teachers, selectedIds, onChange }: { teachers: { id: string; fullName: string }[]; selectedIds: string[]; onChange: (ids: string[]) => void }) {
  return (
    <View style={styles.teacherPicker}>
      <Text style={styles.pickerLabel}>Scheduled teacher(s)</Text>
      <View style={styles.teacherPills}>{teachers.map((teacher) => { const selected = selectedIds.includes(teacher.id); return <Pressable key={teacher.id} onPress={() => onChange(selected ? selectedIds.filter((id) => id !== teacher.id) : [...selectedIds, teacher.id])} style={({ pressed }) => [styles.teacherPill, selected && styles.teacherPillSelected, pressed && styles.pressed]}><Text style={[styles.teacherPillText, selected && styles.teacherPillTextSelected]}>{teacher.fullName}</Text></Pressable>; })}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 15, marginBottom: 2 },
  linkCard: { alignItems: "flex-start", backgroundColor: "#EAF7EE", borderRadius: 14, flexDirection: "row", gap: 10, padding: 13 },
  linkText: { color: "#166534", flex: 1, fontSize: 13, fontWeight: "600", lineHeight: 18 },
  overrideCard: { backgroundColor: "#FFF7E6", borderColor: "#F6D79B", borderRadius: 14, borderWidth: 1, gap: 4, padding: 13 },
  overrideTitle: { color: "#7A4A00", fontSize: 13, fontWeight: "800" },
  overrideText: { color: "#7A4A00", fontSize: 12, lineHeight: 17 },
  readOnlyCard: { backgroundColor: "#F3F7FC", borderRadius: 14, padding: 12 },
  readOnlyText: { color: "#486581", fontSize: 12, fontWeight: "700", lineHeight: 17 },
  sectionLabel: { color: "#62738C", fontSize: 11, fontWeight: "800", letterSpacing: 1.1, lineHeight: 14, marginTop: 2 },
  lessonCard: { gap: 10 },
  pressed: { opacity: 0.7 },
  periodBadge: { backgroundColor: "#E7EFFD", borderRadius: 9, paddingHorizontal: 9, paddingVertical: 5 },
  periodBadgeText: { color: "#1D4ED8", fontSize: 12, fontWeight: "800" },
  metaWrap: { alignItems: "flex-end", gap: 2 },
  metaText: { color: "#62738C", fontSize: 11, fontWeight: "700" },
  time: { color: "#62738C", fontSize: 13, fontWeight: "700" },
  subject: { color: "#102A43", fontSize: 17, lineHeight: 22, fontWeight: "800" },
  teacherLine: { alignItems: "center", flexDirection: "row", gap: 7 },
  teacherText: { color: "#334E68", flex: 1, fontSize: 13, lineHeight: 18, fontWeight: "600" },
  empty: { alignItems: "center", gap: 12, paddingHorizontal: 24, paddingVertical: 28 },
  emptyTitle: { color: "#102A43", fontSize: 18, fontWeight: "800" },
  emptyText: { color: "#62738C", fontSize: 14, lineHeight: 20, textAlign: "center" },
  editorClass: { color: "#1D4ED8", fontSize: 14, fontWeight: "800" },
  teacherPicker: { gap: 8 },
  pickerLabel: { color: "#334E68", fontSize: 13, fontWeight: "700" },
  teacherPills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  teacherPill: { backgroundColor: "#FFFFFF", borderColor: "#D9E2EF", borderRadius: 18, borderWidth: 1, minHeight: 36, paddingHorizontal: 12, justifyContent: "center" },
  teacherPillSelected: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  teacherPillText: { color: "#486581", fontSize: 13, fontWeight: "700" },
  teacherPillTextSelected: { color: "#FFFFFF" },
  exportRow: { flexDirection: "row", gap: 10 },
  exportButton: { flex: 1 },
});
