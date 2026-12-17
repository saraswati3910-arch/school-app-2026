import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, AppModal, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { ROUTINE_DAYS, ROUTINE_TERMS, ROUTINE_PERIODS, getRoutineForClass, getRoutinePeriod } from "@/lib/class-routine";
import { exportRoutineExcel, exportRoutinePdf } from "@/lib/routine-export";
import { CLASS_NUMBERS, getClassLabel, type RoutineDay, type RoutineEntry, type SchoolClass } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

const CLASS_OPTIONS = CLASS_NUMBERS.map((classNumber) => ({ label: getClassLabel(classNumber), value: classNumber }));
const DAY_OPTIONS = ROUTINE_DAYS.map((day) => ({ label: day, value: day }));
const PERIOD_OPTIONS = ROUTINE_PERIODS.map((period) => ({ label: `P${period.id} · ${period.time}`, value: period.id }));

type RoutineImageDraft = {
  classNumber: SchoolClass;
  day: RoutineDay;
  period: string;
  subject: string;
  teacherIds: string[];
  teacherNames: string[];
  unmatchedTeacherNames: string[];
};

export default function RoutineScreen() {
  const router = useRouter();
  const { access, schoolIdentity, state } = useSchoolData();
  const [classNumber, setClassNumber] = useState<SchoolClass>(1);
  const [term, setTerm] = useState("Term 1");
  const [day, setDay] = useState<RoutineDay>("All days");
  const [editorVisible, setEditorVisible] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<RoutineEntry | undefined>();
  const analyzeRoutineImage = trpc.schoolRoutine.analyzeImage.useMutation();
  const [routineReviewVisible, setRoutineReviewVisible] = useState(false);
  const [routineDrafts, setRoutineDrafts] = useState<RoutineImageDraft[]>([]);
  const [routineImageUri, setRoutineImageUri] = useState("");
  const [routineImportTerm, setRoutineImportTerm] = useState("Term 1");
  const [ignoredRoutineRows, setIgnoredRoutineRows] = useState(0);

  const importRoutineImage = async () => {
    if (!access.canManageSchool || analyzeRoutineImage.isPending) return;
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.82,
        base64: true,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      if (!asset.base64) throw new Error("फोटो पढ्न सकिएन। JPEG वा PNG तस्वीर छानेर फेरि प्रयास गर्नुहोस्।");
      if (asset.base64.length > 4_800_000) throw new Error("फोटो धेरै ठूलो छ। Crop गरेर वा कम resolution को JPEG पठाउनुहोस्।");
      const mimeType = asset.mimeType === "image/png" ? "image/png" : asset.mimeType === "image/webp" ? "image/webp" : "image/jpeg";
      const result = await analyzeRoutineImage.mutateAsync({ mimeType, base64: asset.base64 });
      setRoutineDrafts(result.entries.map((entry) => ({
        classNumber: entry.classNumber as SchoolClass,
        day: entry.day as RoutineDay,
        period: entry.period,
        subject: entry.subject,
        teacherIds: entry.teacherIds,
        teacherNames: entry.teacherNames,
        unmatchedTeacherNames: entry.unmatchedTeacherNames,
      })));
      setRoutineImportTerm(result.term || term);
      setIgnoredRoutineRows(result.ignoredRows);
      setRoutineImageUri(asset.uri);
      setRoutineReviewVisible(true);
    } catch (error) {
      Alert.alert("Routine पढ्न सकिएन", error instanceof Error ? error.message : "JPEG/PNG फोटो फेरि छानेर प्रयास गर्नुहोस्।");
    }
  };
  const terms = useMemo(() => Array.from(new Set([...ROUTINE_TERMS, ...state.routineEntries.map((entry) => entry.term)])), [state.routineEntries]);
  useEffect(() => {
    if (access.role === "guardian" && state.students[0]) {
      setClassNumber(state.students[0].classNumber);
    }
  }, [access.role, state.students]);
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
              {access.role === "guardian" ? <Text style={schoolStyles.pageSubtitle}>Your child’s timetable · {getClassLabel(state.students[0]?.classNumber ?? classNumber)}</Text> : <PillSelector items={CLASS_OPTIONS} label="Class" onChange={setClassNumber} value={classNumber} />}
              <Field autoCapitalize="words" label="Term" onChangeText={setTerm} placeholder="e.g. Term 1" value={term} />
              <PillSelector items={terms.map((item) => ({ label: item, value: item }))} label="Saved terms" onChange={setTerm} value={term} />
              <PillSelector items={DAY_OPTIONS} label="Routine day" onChange={setDay} value={day} />
              <View style={styles.linkCard}>
                <MaterialIcons color="#166534" name="link" size={20} />
                <Text style={styles.linkText}>The Proxy tab uses this term and day routine. Updating a lesson immediately changes the teachers who are eligible to cover that period.</Text>
              </View>
              {day !== "All days" ? <View style={styles.overrideCard}><Text style={styles.overrideTitle}>{day} manual override</Text><Text style={styles.overrideText}>Save a period for this weekday to replace the All days period for the same class, term, and period. Proxy will follow this override.</Text></View> : null}
              {access.canManageSchool ? <AppButton icon="add" label={day === "All days" ? "Add base routine period" : `Add ${day} override`} onPress={openNew} /> : <View style={styles.readOnlyCard}><Text style={styles.readOnlyText}>Read-only access: timetable changes are available to the administrator only.</Text></View>}
              {access.canManageSchool ? <AppButton disabled={analyzeRoutineImage.isPending} icon="image" label={analyzeRoutineImage.isPending ? "Reading timetable image…" : "Bulk import routine from JPEG"} onPress={() => void importRoutineImage()} variant="secondary" /> : null}
              <View style={styles.exportRow}><View style={styles.exportButton}><AppButton icon="table-view" label="Export Excel" onPress={() => { void exportRoutineExcel(routineReport).catch(() => Alert.alert("Excel export unavailable", "The class routine workbook could not be created or shared.")); }} variant="outline" /></View><View style={styles.exportButton}><AppButton icon="picture-as-pdf" label="Export PDF" onPress={() => { void exportRoutinePdf(routineReport).catch(() => Alert.alert("PDF export unavailable", "The class routine PDF could not be created or shared.")); }} variant="outline" /></View></View>
              {lessons.length ? <Text style={styles.sectionLabel}>SCHEDULED PERIODS</Text> : null}
            </View>
          }
          renderItem={({ item }) => <RoutineRow editable={access.canManageSchool} entry={item} onPress={() => { if (access.canManageSchool) { setSelectedEntry(item); setEditorVisible(true); } }} teachers={state.teachers} />}
          showsVerticalScrollIndicator={false}
        />
      </View>
      <RoutineEditor classNumber={classNumber} defaultDay={day} defaultTerm={term} entry={selectedEntry} onClose={() => setEditorVisible(false)} visible={editorVisible} />
      <RoutineImageReviewModal
        entries={routineDrafts}
        teachers={state.teachers}
        ignoredRows={ignoredRoutineRows}
        imageUri={routineImageUri}
        onClose={() => setRoutineReviewVisible(false)}
        onSaved={(savedTerm) => { setRoutineReviewVisible(false); setClassNumber(routineDrafts[0]?.classNumber ?? classNumber); setTerm(savedTerm); setDay(routineDrafts[0]?.day ?? "All days"); }}
        setEntries={setRoutineDrafts}
        term={routineImportTerm}
        visible={routineReviewVisible}
      />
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

 
function RoutineImageReviewModal({ entries, setEntries, teachers, imageUri, ignoredRows, term, visible, onClose, onSaved }: {
  entries: RoutineImageDraft[];
  setEntries: (entries: RoutineImageDraft[]) => void;
  teachers: { id: string; fullName: string }[];
  imageUri: string;
  ignoredRows: number;
  term: string;
  visible: boolean;
  onClose: () => void;
  onSaved: (savedTerm: string) => void;
}) {
  const { saveRoutineEntriesBulk, state } = useSchoolData();
  const [activeTerm, setActiveTerm] = useState(term);

  useEffect(() => {
    if (visible) setActiveTerm(term);
  }, [term, visible]);

  const updateEntry = (index: number, patch: Partial<RoutineImageDraft>) => {
    setEntries(entries.map((entry, entryIndex) => entryIndex === index ? { ...entry, ...patch } : entry));
  };

  const save = () => {
    if (!activeTerm.trim()) {
      Alert.alert("Term आवश्यक छ", "Routine कुन Term को हो लेख्नुहोस्।");
      return;
    }
    const incompleteIndex = entries.findIndex((entry) => !entry.subject.trim() || entry.teacherIds.length === 0);
    if (incompleteIndex >= 0) {
      Alert.alert("Teacher/Subject मिलाउनुहोस्", `क्रम संख्या ${incompleteIndex + 1} मा Subject वा Teacher छुटेको छ। सबै मिलाएर मात्र Save गर्नुहोस्।`);
      return;
    }
    const withinImageKeys = new Set<string>();
    const duplicate = entries.find((entry) => {
      const key = `${entry.classNumber}|${entry.day}|${entry.period}`;
      if (withinImageKeys.has(key)) return true;
      withinImageKeys.add(key);
      return false;
    });
    if (duplicate) {
      Alert.alert("Duplicate period भेटियो", `${getClassLabel(duplicate.classNumber)}, ${duplicate.day}, Period ${duplicate.period} दोहोरिएको छ। Import अघि duplicate सच्याउनुहोस्।`);
      return;
    }
    const existingKeys = new Set(state.routineEntries.map((entry) => `${entry.classNumber}|${entry.term}|${entry.day}|${entry.period}`));
    const overwrites = entries.filter((entry) => existingKeys.has(`${entry.classNumber}|${activeTerm.trim()}|${entry.day}|${entry.period}`)).length;
    Alert.alert(
      "Routine Import पुष्टि गर्नुहोस्",
      `${entries.length} वटा period save हुन्छन्। ${overwrites} वटा पुराना Class + Term + Day + Period entry replace हुनेछन्।`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Import & Save",
          onPress: () => {
            saveRoutineEntriesBulk(entries.map((entry) => ({
              classNumber: entry.classNumber,
              term: activeTerm.trim(),
              day: entry.day,
              period: entry.period,
              subject: entry.subject.trim(),
              teacherIds: entry.teacherIds,
            })));
            Alert.alert("Routine Import सफल", `${entries.length} वटा period सुरक्षित गरियो। अब Teacher/Class अनुसार Routine र Proxy मा प्रयोग हुन्छ।`);
            onSaved(activeTerm.trim());
          },
        },
      ],
    );
  };

  return (
    <AppModal onClose={onClose} title={`Review timetable · ${entries.length} periods`} visible={visible}>
      <ScrollView contentContainerStyle={schoolStyles.formContent} keyboardShouldPersistTaps="handled" style={schoolStyles.formScroll}>
        <Text style={styles.importIntro}>AI ले JPEG बाट पढेको Routine जाँच्नुहोस्। कक्षा, दिन, Period, Subject र Teacher सच्याएर मात्र Save हुन्छ।</Text>
        {imageUri ? <Image resizeMode="contain" source={{ uri: imageUri }} style={styles.importImage} /> : null}
        <Field label="Term" onChangeText={setActiveTerm} placeholder="e.g. Term 1" value={activeTerm} />
        {ignoredRows > 0 ? <View style={styles.importWarning}><Text style={styles.importWarningText}>{ignoredRows} वटा अस्पष्ट/अपूर्ण cell छुटाइएको छ। Original timetable सँग तुलना गर्नुहोस्।</Text></View> : null}
        {entries.map((entry, index) => (
          <View key={`${entry.classNumber}-${entry.day}-${entry.period}-${index}`} style={styles.importEntryCard}>
            <View style={styles.importEntryHead}>
              <Text style={styles.importEntryTitle}>Entry {index + 1}</Text>
              <Pressable accessibilityRole="button" onPress={() => setEntries(entries.filter((_, entryIndex) => entryIndex !== index))}>
                <Text style={styles.importRemoveText}>Remove</Text>
              </Pressable>
            </View>
            <PillSelector items={CLASS_OPTIONS} label="Class" onChange={(value) => updateEntry(index, { classNumber: value })} value={entry.classNumber} />
            <PillSelector items={DAY_OPTIONS} label="Day" onChange={(value) => updateEntry(index, { day: value })} value={entry.day} />
            <PillSelector items={PERIOD_OPTIONS} label="Period" onChange={(value) => updateEntry(index, { period: value })} value={entry.period} />
            <Field label="Subject" onChangeText={(value) => updateEntry(index, { subject: value })} value={entry.subject} />
            {entry.unmatchedTeacherNames.length ? <View style={styles.importWarning}><Text style={styles.importWarningText}>नमिलेको नाम: {entry.unmatchedTeacherNames.join(", ")}। तलबाट सही Teacher छान्नुहोस्।</Text></View> : null}
            <TeacherMultiSelect selectedIds={entry.teacherIds} teachers={teachers} onChange={(value) => updateEntry(index, { teacherIds: value, unmatchedTeacherNames: value.length ? [] : entry.unmatchedTeacherNames })} />
          </View>
        ))}
        <View style={schoolStyles.formActions}>
          <AppButton icon="save" label={`Save all ${entries.length} periods`} onPress={save} />
          <AppButton label="Cancel" onPress={onClose} variant="outline" />
        </View>
      </ScrollView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  header: { gap: 15, marginBottom: 2 },
  importIntro: { color: "#334E68", fontSize: 13, lineHeight: 19, fontWeight: "600" },
  importImage: { width: "100%", height: 170, backgroundColor: "#F3F7FC", borderRadius: 12 },
  importEntryCard: { borderColor: "#D9E2EF", borderWidth: 1, borderRadius: 14, padding: 12, gap: 10 },
  importEntryHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  importEntryTitle: { color: "#1D4ED8", fontSize: 13, fontWeight: "800" },
  importRemoveText: { color: "#B42318", fontSize: 12, fontWeight: "800", padding: 5 },
  importWarning: { backgroundColor: "#FFF7E6", borderColor: "#F6D79B", borderWidth: 1, borderRadius: 10, padding: 10 },
  importWarningText: { color: "#7A4A00", fontSize: 12, lineHeight: 17, fontWeight: "700" },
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
