import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { ROUTINE_DAYS, ROUTINE_TERMS, getRoutineForTermDay, getRoutinePeriod } from "@/lib/class-routine";
import { isBsDateKey } from "@/lib/bs-date";
import { getClassLabel, getRoutineAvailableTeachers, getTodayKey, type ProxyAssignment, type RoutineDay, type RoutineEntry, type Teacher } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

const DAY_OPTIONS = ROUTINE_DAYS.map((day) => ({ label: day, value: day }));

type CoverSelections = Record<string, string>;
type ManualNames = Record<string, string>;

export default function ProxyScreen() {
  const router = useRouter();
  const { access, state, saveProxyAssignments, removeProxyAssignmentSecure } = useSchoolData();
  const canManageTeacherProxy = ["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher"].includes(access.role) && Boolean(access.teacherId);
  const canManageProxy = access.canManageSchool || access.role === "principal" || canManageTeacherProxy;
  const selectableAbsentTeachers = state.teachers;
  const [date, setDate] = useState(getTodayKey());
  const [term, setTerm] = useState("Term 1");
  const [day, setDay] = useState<RoutineDay>("All days");
  const [absentTeacherId, setAbsentTeacherId] = useState("");
  const [coverSelections, setCoverSelections] = useState<CoverSelections>({});
  const [manualNames, setManualNames] = useState<ManualNames>({});
  const [manualOverride, setManualOverride] = useState(false);

  const terms = useMemo(() => Array.from(new Set([...ROUTINE_TERMS, ...state.routineEntries.map((entry) => entry.term)])), [state.routineEntries]);
  const activeRoutine = useMemo(() => getRoutineForTermDay(state.routineEntries, term, day), [day, state.routineEntries, term]);
  const absentTeacher = state.teachers.find((teacher) => teacher.id === absentTeacherId);
  const absentTeacherLessons = useMemo(() => absentTeacherId ? activeRoutine.filter((entry) => entry.teacherIds.includes(absentTeacherId)) : [], [absentTeacherId, activeRoutine]);
  const assignments = useMemo(() => state.proxyAssignments.filter((assignment) => assignment.date === date).sort((left, right) => `${right.period}-${right.classNumber}`.localeCompare(`${left.period}-${left.classNumber}`)), [date, state.proxyAssignments]);

  useEffect(() => {
    setAbsentTeacherId(access.canManageSchool || access.role === "principal" ? "" : access.teacherId ?? "");
    setCoverSelections({});
    setManualNames({});
    setManualOverride(false);
  }, [access.canManageSchool, access.teacherId, date]);

  const updateCover = (key: string, value: string) => setCoverSelections((previous) => ({ ...previous, [key]: value }));
  const updateManualName = (key: string, value: string) => setManualNames((previous) => ({ ...previous, [key]: value }));

  const suggestCovers = () => {
    if (!canManageProxy) {
      Alert.alert("Proxy schedule is read-only", "An assigned teacher or administrator can use smart proxy suggestions.");
      return;
    }
    if (!isBsDateKey(date)) {
      Alert.alert("Use a valid B.S. date", "Enter the Bikram Sambat date in YYYY-MM-DD format.");
      return;
    }
    if (!absentTeacherId || !absentTeacherLessons.length) {
      Alert.alert("Select an absent teacher", "Choose an absent teacher first so the app can calculate every affected period.");
      return;
    }
    const nextSuggestions: CoverSelections = {};
    const occupiedSlots = new Set(state.proxyAssignments.filter((assignment) => assignment.date === date).map((assignment) => `${assignment.period}:${assignment.coverTeacherId}`));
    const workload = new Map<string, number>();
    state.proxyAssignments.forEach((assignment) => {
      if (assignment.date === date && assignment.coverTeacherId !== "manual-cover") workload.set(assignment.coverTeacherId, (workload.get(assignment.coverTeacherId) ?? 0) + 1);
    });
    const routineLoad = new Map<string, number>();
    activeRoutine.forEach((entry) => entry.teacherIds.forEach((teacherId) => routineLoad.set(teacherId, (routineLoad.get(teacherId) ?? 0) + 1)));
    let suggestedCount = 0;
    absentTeacherLessons.forEach((lesson) => {
      const key = rowKey(lesson);
      if (state.proxyAssignments.some((assignment) => assignment.date === date && assignment.classNumber === lesson.classNumber && assignment.period === lesson.period)) return;
      const candidates = getRoutineAvailableTeachers(state.teachers, state.proxyAssignments, activeRoutine, date, lesson.classNumber, lesson.period, absentTeacherId)
        .filter((teacher) => !occupiedSlots.has(`${lesson.period}:${teacher.id}`))
        .sort((left, right) => {
          const leftScore = (workload.get(left.id) ?? 0) * 100 + (routineLoad.get(left.id) ?? 0);
          const rightScore = (workload.get(right.id) ?? 0) * 100 + (routineLoad.get(right.id) ?? 0);
          return leftScore - rightScore || left.fullName.localeCompare(right.fullName);
        });
      const selected = candidates[0];
      if (!selected) return;
      nextSuggestions[key] = selected.id;
      occupiedSlots.add(`${lesson.period}:${selected.id}`);
      workload.set(selected.id, (workload.get(selected.id) ?? 0) + 1);
      suggestedCount += 1;
    });
    setManualOverride(false);
    setManualNames({});
    setCoverSelections((previous) => ({ ...previous, ...nextSuggestions }));
    const missingCount = absentTeacherLessons.filter((lesson) => !state.proxyAssignments.some((assignment) => assignment.date === date && assignment.classNumber === lesson.classNumber && assignment.period === lesson.period) && !nextSuggestions[rowKey(lesson)]).length;
    Alert.alert("Smart suggestions ready", `${suggestedCount} period${suggestedCount === 1 ? "" : "s"} suggested using free routine periods and lowest proxy workload.${missingCount ? ` ${missingCount} period${missingCount === 1 ? " has" : "s have"} no available teacher; choose Manual override for those rows.` : " Review the suggestions, then tap Save all proxy assignments."}`);
  };

  const assignAllCovers = async () => {
    if (!canManageProxy) {
      Alert.alert("Proxy schedule is read-only", "Only assigned teachers and the administrator can create proxy assignments.");
      return;
    }
    if (!isBsDateKey(date)) {
      Alert.alert("Use a valid B.S. date", "Enter the Bikram Sambat date in YYYY-MM-DD format.");
      return;
    }
    if (!absentTeacherId) {
      Alert.alert("Select an absent teacher", "Choose the teacher who is absent. The app will then show every class and period assigned to that teacher.");
      return;
    }
    if (!absentTeacherLessons.length) {
      Alert.alert("No routine periods found", `${absentTeacher?.fullName ?? "This teacher"} has no scheduled class in the selected term and day.`);
      return;
    }
    const pending = absentTeacherLessons.filter((lesson) => !state.proxyAssignments.some((assignment) => assignment.date === date && assignment.classNumber === lesson.classNumber && assignment.period === lesson.period));
    if (!pending.length) {
      Alert.alert("Already assigned", "This teacher's scheduled periods already have proxy assignments for the selected date. Remove an existing assignment below before creating a replacement.");
      return;
    }
    const missing = pending.filter((lesson) => !coverSelections[rowKey(lesson)] && !manualNames[rowKey(lesson)]?.trim());
    if (missing.length) {
      Alert.alert("Choose all proxy teachers", `${missing.length} period${missing.length === 1 ? " is" : "s are"} still missing a proxy teacher. Select one in each row, or use manual override.`);
      return;
    }
    try {
      const savedCount = await saveProxyAssignments({
        date,
        term,
        day,
        absentTeacherId,
        assignments: pending.map((lesson) => {
          const key = rowKey(lesson);
          const manualName = manualNames[key]?.trim();
          return {
            classNumber: lesson.classNumber,
            period: lesson.period,
            coverTeacherId: manualName ? "manual-cover" : coverSelections[key]!,
            coverTeacherName: manualName || undefined,
            manualOverride,
          };
        }),
      });
      setCoverSelections({});
      setManualNames({});
      Alert.alert("Proxy schedule saved", `${savedCount} period${savedCount === 1 ? "" : "s"} assigned for ${absentTeacher?.fullName ?? "the absent teacher"}. All teachers can now see the updated proxy schedule.`);
    } catch (error) {
      Alert.alert("Proxy save failed", error instanceof Error ? error.message : "Could not save the proxy schedule. Please retry.");
    }
  };

  return (
    <ScreenContainer>
      <View style={schoolStyles.page}>
        <FlatList
          contentContainerStyle={schoolStyles.listContent}
          data={assignments}
          keyExtractor={(assignment) => assignment.id}
          ListEmptyComponent={<EmptyState icon="event-available" message={access.role === "guardian" ? "No proxy class has been arranged for your child’s class on this date." : "Select an absent teacher above to arrange all of that teacher’s periods at once."} title="No proxy classes arranged" />}
          ListHeaderComponent={<View style={styles.header}>
            <View style={schoolStyles.rowBetween}><View style={styles.titleCopy}><Text style={schoolStyles.pageTitle}>Proxy class</Text><Text style={schoolStyles.pageSubtitle}>Select one absent teacher and assign cover teachers for every period in one view.</Text></View><AppButton compact icon="summarize" label="Summary" onPress={() => router.push("/proxy-summary" as never)} variant="secondary" /></View>
            {access.role === "guardian" ? (
              <View style={[schoolStyles.card, styles.formCard]}>
                <Text style={schoolStyles.itemTitle}>Proxy schedule · {getClassLabel(state.students[0]?.classNumber ?? 1)}</Text>
                <Text style={schoolStyles.itemSubtitle}>This page shows proxy arrangements for your child’s class only. Guardian accounts cannot create, change, or remove assignments.</Text>
                <Field autoCapitalize="none" label="Proxy date (B.S.)" onChangeText={setDate} placeholder="YYYY-MM-DD (B.S.)" value={date} />
              </View>
            ) : (
            <View style={[schoolStyles.card, styles.formCard]}>
              <Field autoCapitalize="none" label="Proxy date (B.S.)" onChangeText={setDate} placeholder="YYYY-MM-DD (B.S.)" value={date} />
              <PillSelector items={terms.map((item) => ({ label: item, value: item }))} label="Routine term" onChange={setTerm} value={term} />
              <PillSelector items={DAY_OPTIONS} label="Routine day" onChange={setDay} value={day} />
              <TeacherChoice label="Absent teacher" onChange={(value) => { setAbsentTeacherId(value); setCoverSelections({}); setManualNames({}); }} selectedId={absentTeacherId} teachers={selectableAbsentTeachers} emptyMessage="Add teachers and update the class routine first." />
              {absentTeacher ? <View style={styles.absentBanner}><MaterialIcons color="#B91C1C" name="person-off" size={20} /><View style={styles.bannerCopy}><Text style={styles.absentTitle}>{absentTeacher.fullName} · {absentTeacherLessons.length} scheduled period{absentTeacherLessons.length === 1 ? "" : "s"}</Text><Text style={styles.absentText}>Every class and period for this teacher is shown below.</Text></View></View> : <Text style={styles.helperText}>Choose an absent teacher to load all of their classes and periods for the selected date routine.</Text>}
              {absentTeacherLessons.length ? <><View style={styles.overrideRow}><Text style={styles.choiceLabel}>Proxy selection method</Text><View style={styles.methodActions}><AppButton compact icon="auto-awesome" label="Smart suggest" onPress={suggestCovers} variant="secondary" /><AppButton compact icon={manualOverride ? "edit" : "rule"} label={manualOverride ? "Manual override" : "Available teachers"} onPress={() => { setManualOverride((current) => !current); setCoverSelections({}); setManualNames({}); }} variant="outline" /></View></View><Text style={styles.batchHint}>Smart suggest checks each teacher’s empty routine period first, then balances the saved proxy workload. Review each row before saving.</Text>{absentTeacherLessons.map((lesson) => <PeriodCoverRow key={rowKey(lesson)} date={date} lesson={lesson} manualName={manualNames[rowKey(lesson)] ?? ""} manualOverride={manualOverride} onManualNameChange={(value) => updateManualName(rowKey(lesson), value)} onSelect={(value) => updateCover(rowKey(lesson), value)} selectedId={coverSelections[rowKey(lesson)] ?? ""} state={state} absentTeacherId={absentTeacherId} />)}<AppButton disabled={!canManageProxy} icon="assignment-ind" label="Save all proxy assignments" onPress={() => void assignAllCovers()} /></> : null}
              {!canManageProxy ? <Text style={styles.readOnlyText}>Read-only access: proxy assignments are managed by assigned teachers and the administrator.</Text> : null}
            </View>
            )}
            <Text style={styles.listTitle}>Saved proxy schedule · {date}</Text>
          </View>}
          renderItem={({ item }) => <AssignmentRow assignment={item} state={state} canDelete={canManageProxy} onDelete={() => void removeProxyAssignmentSecure(item.id).catch((error) => Alert.alert("Could not remove proxy", error instanceof Error ? error.message : "Please try again."))} />}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </ScreenContainer>
  );
}

function rowKey(lesson: RoutineEntry) {
  return `${lesson.classNumber}-${lesson.period}`;
}

function PeriodCoverRow({ lesson, date, manualOverride, selectedId, manualName, onSelect, onManualNameChange, state, absentTeacherId }: { lesson: RoutineEntry; date: string; manualOverride: boolean; selectedId: string; manualName: string; onSelect: (id: string) => void; onManualNameChange: (name: string) => void; state: { teachers: Teacher[]; routineEntries: RoutineEntry[]; proxyAssignments: ProxyAssignment[] }; absentTeacherId: string }) {
  const existing = state.proxyAssignments.find((assignment) => assignment.date === date && assignment.classNumber === lesson.classNumber && assignment.period === lesson.period);
  const activeRoutine = getRoutineForTermDay(state.routineEntries, lesson.term, lesson.day);
  const availableTeachers = manualOverride ? state.teachers : getRoutineAvailableTeachers(state.teachers, state.proxyAssignments, activeRoutine, date, lesson.classNumber, lesson.period, absentTeacherId);
  const existingCover = existing ? existing.coverTeacherName ?? state.teachers.find((teacher) => teacher.id === existing.coverTeacherId)?.fullName ?? "Unknown teacher" : "";
  return <View style={[styles.periodCard, existing && styles.existingCard]}><View style={styles.periodHeader}><View style={styles.periodCopy}><Text style={styles.periodTitle}>{getClassLabel(lesson.classNumber)} · P{lesson.period}</Text><Text numberOfLines={1} style={styles.periodSubtitle}>{getRoutinePeriod(lesson.period)?.time ?? ""} · {lesson.subject}</Text></View>{existing ? <View style={styles.existingBadge}><MaterialIcons color="#15803D" name="check-circle" size={14} /><Text style={styles.existingLabel}>Assigned</Text></View> : null}</View>{existing ? <Text numberOfLines={1} style={styles.existingText}>Proxy: {existingCover}</Text> : manualOverride ? <><CompactTeacherChoice label="Override proxy" onChange={onSelect} selectedId={selectedId} teachers={state.teachers} emptyMessage="No teachers" /><Field label="Manual name (optional)" onChangeText={onManualNameChange} placeholder="Type a name" value={manualName} /></> : <CompactTeacherChoice label="Available proxy" onChange={onSelect} selectedId={selectedId} teachers={availableTeachers} emptyMessage="No available teacher · use Manual override" />}</View>;
}

function TeacherChoice({ label, teachers, selectedId, onChange, emptyMessage }: { label: string; teachers: Teacher[]; selectedId: string; onChange: (id: string) => void; emptyMessage: string }) {
  if (!teachers.length) return <View style={styles.choiceBlock}><Text style={styles.choiceLabel}>{label}</Text><Text style={styles.choiceEmpty}>{emptyMessage}</Text></View>;
  return <PillSelector items={teachers.map((teacher) => ({ label: teacher.fullName, value: teacher.id }))} label={label} onChange={onChange} value={selectedId} />;
}

function CompactTeacherChoice({ label, teachers, selectedId, onChange, emptyMessage }: { label: string; teachers: Teacher[]; selectedId: string; onChange: (id: string) => void; emptyMessage: string }) {
  return <View style={styles.compactChoice}><Text style={styles.compactChoiceLabel}>{label}</Text>{teachers.length ? <ScrollView horizontal contentContainerStyle={styles.compactChipRow} showsHorizontalScrollIndicator={false}>{teachers.map((teacher) => { const selected = teacher.id === selectedId; return <Pressable accessibilityRole="button" accessibilityState={{ selected }} key={teacher.id} onPress={() => onChange(teacher.id)} style={({ pressed }) => [styles.compactChip, selected && styles.compactChipSelected, pressed && styles.rowPressed]}><Text numberOfLines={1} style={[styles.compactChipText, selected && styles.compactChipTextSelected]}>{teacher.fullName}</Text></Pressable>; })}</ScrollView> : <Text style={styles.compactEmpty}>{emptyMessage}</Text>}</View>;
}

function AssignmentRow({ assignment, state, canDelete, onDelete }: { assignment: ProxyAssignment; state: { teachers: Teacher[]; routineEntries: RoutineEntry[] }; canDelete: boolean; onDelete: () => void }) {
  const absentTeacher = state.teachers.find((teacher) => teacher.id === assignment.absentTeacherId);
  const coverTeacher = state.teachers.find((teacher) => teacher.id === assignment.coverTeacherId);
  return <View style={[schoolStyles.card, styles.assignmentCard]}><View style={schoolStyles.rowBetween}><View><Text style={schoolStyles.itemTitle}>{getClassLabel(assignment.classNumber)} · Period {assignment.period}</Text><Text style={schoolStyles.itemSubtitle}>{assignment.date} · {assignment.routineTerm ?? "Term 1"} · {assignment.routineDay ?? "All days"}</Text></View>{canDelete ? <Pressable accessibilityLabel="Remove proxy assignment" onPress={() => Alert.alert("Remove proxy assignment?", "The teacher will become available for this period again.", [{ text: "Cancel", style: "cancel" }, { text: "Remove", style: "destructive", onPress: onDelete }])} style={({ pressed }) => [styles.removeButton, pressed && styles.rowPressed]}><MaterialIcons color="#B91C1C" name="delete-outline" size={21} /></Pressable> : null}</View><View style={styles.assignmentDivider} /><View style={styles.assignmentLine}><MaterialIcons color="#B91C1C" name="person-off" size={18} /><Text style={styles.assignmentText}>Absent: {absentTeacher?.fullName ?? "Removed teacher"}</Text></View><View style={styles.assignmentLine}><MaterialIcons color="#15803D" name="person" size={18} /><Text style={styles.assignmentText}>Cover: {assignment.coverTeacherName ?? coverTeacher?.fullName ?? "Removed teacher"}</Text></View></View>;
}

const styles = StyleSheet.create({
  header: { gap: 15, marginBottom: 2 },
  titleCopy: { flex: 1, paddingRight: 8 },
  formCard: { gap: 15 },
  absentBanner: { alignItems: "flex-start", backgroundColor: "#FFF1F0", borderRadius: 13, flexDirection: "row", gap: 9, padding: 12 },
  bannerCopy: { flex: 1, gap: 3 },
  absentTitle: { color: "#8F1D14", fontSize: 14, fontWeight: "800" },
  absentText: { color: "#A33A30", fontSize: 12, lineHeight: 17 },
  helperText: { color: "#62738C", fontSize: 12, lineHeight: 17 },
  batchHint: { color: "#486581", fontSize: 12, lineHeight: 17 },
  periodCard: { backgroundColor: "#F8FAFD", borderColor: "#D9E2EF", borderRadius: 11, borderWidth: 1, gap: 7, padding: 9 },
  existingCard: { backgroundColor: "#F0FDF4", borderColor: "#A7D8B5" },
  periodHeader: { alignItems: "flex-start", flexDirection: "row", gap: 8 },
  periodCopy: { flex: 1, gap: 3 },
  periodTitle: { color: "#102A43", fontSize: 13, fontWeight: "800" },
  periodSubtitle: { color: "#62738C", fontSize: 11 },
  existingBadge: { alignItems: "center", flexDirection: "row", gap: 3 },
  existingLabel: { color: "#15803D", fontSize: 10, fontWeight: "800" },
  existingText: { color: "#276749", fontSize: 11, lineHeight: 15 },
  compactChoice: { gap: 4 },
  compactChoiceLabel: { color: "#62738C", fontSize: 10, fontWeight: "700" },
  compactChipRow: { gap: 6, paddingRight: 4 },
  compactChip: { backgroundColor: "#FFFFFF", borderColor: "#D9E2EF", borderRadius: 8, borderWidth: 1, maxWidth: 150, minHeight: 30, justifyContent: "center", paddingHorizontal: 9 },
  compactChipSelected: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  compactChipText: { color: "#486581", fontSize: 11, fontWeight: "700" },
  compactChipTextSelected: { color: "#FFFFFF" },
  compactEmpty: { color: "#8290A5", fontSize: 11, fontStyle: "italic" },
  overrideRow: { alignItems: "center", flexDirection: "row", gap: 8, justifyContent: "space-between" },
  methodActions: { alignItems: "center", flexDirection: "row", flexShrink: 1, gap: 6 },
  choiceBlock: { gap: 7 },
  choiceLabel: { color: "#334E68", fontSize: 13, lineHeight: 17, fontWeight: "700" },
  choiceEmpty: { color: "#8290A5", fontSize: 13, lineHeight: 18, fontStyle: "italic" },
  readOnlyText: { color: "#486581", fontSize: 12, fontWeight: "700", lineHeight: 17 },
  listTitle: { color: "#102A43", fontSize: 18, lineHeight: 23, fontWeight: "800", marginTop: 2 },
  assignmentCard: { gap: 9 },
  assignmentDivider: { height: 1, backgroundColor: "#E7EDF6" },
  assignmentLine: { flexDirection: "row", gap: 8, alignItems: "center" },
  assignmentText: { flex: 1, color: "#334E68", fontSize: 13, lineHeight: 18, fontWeight: "600" },
  removeButton: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#FDECEC" },
  rowPressed: { opacity: 0.65 },
});
