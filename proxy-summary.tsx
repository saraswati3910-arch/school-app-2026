import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, Field, schoolStyles } from "@/components/school-ui";
import { getRoutineEntry, getRoutinePeriod } from "@/lib/class-routine";
import { exportProxyHistoryExcel, exportProxyHistoryPdf, exportProxyScheduleExcel, exportProxySchedulePdf } from "@/lib/routine-export";
import { isBsDateKey } from "@/lib/bs-date";
import { getProxyAssignmentsForDate, getTodayKey, type ProxyAssignment } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

export default function ProxySummaryScreen() {
  const router = useRouter();
  const { schoolIdentity, state } = useSchoolData();
  const [date, setDate] = useState(getTodayKey());
  const assignments = useMemo(
    () => (isBsDateKey(date) ? getProxyAssignmentsForDate(state.proxyAssignments, date) : []),
    [date, state.proxyAssignments],
  );
  const uniqueCoverTeachers = new Set(assignments.map((assignment) => assignment.coverTeacherId)).size;
  const proxyScheduleReport = useMemo(() => ({ schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, date, rows: assignments.map((assignment) => { const lesson = getRoutineEntry(state.routineEntries, assignment.classNumber, assignment.period, assignment.routineTerm ?? "Term 1", assignment.routineDay ?? "All days"); return { classNumber: assignment.classNumber, term: assignment.routineTerm ?? "Term 1", day: assignment.routineDay ?? "All days", period: assignment.period, time: getRoutinePeriod(assignment.period)?.time ?? "", subject: lesson?.subject ?? "Scheduled cover", absentTeacher: state.teachers.find((teacher) => teacher.id === assignment.absentTeacherId)?.fullName ?? "Removed teacher", coverTeacher: assignment.coverTeacherName ?? state.teachers.find((teacher) => teacher.id === assignment.coverTeacherId)?.fullName ?? "Removed teacher" }; }) }), [assignments, date, schoolIdentity.address, schoolIdentity.name, state.routineEntries, state.teachers]);
  const proxyHistoryReport = useMemo(() => ({ schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, rows: state.proxyAssignments.map((assignment) => { const lesson = getRoutineEntry(state.routineEntries, assignment.classNumber, assignment.period, assignment.routineTerm ?? "Term 1", assignment.routineDay ?? "All days"); return { date: assignment.date, classNumber: assignment.classNumber, term: assignment.routineTerm ?? "Term 1", day: assignment.routineDay ?? "All days", period: assignment.period, time: getRoutinePeriod(assignment.period)?.time ?? "", subject: lesson?.subject ?? "Scheduled cover", absentTeacher: state.teachers.find((teacher) => teacher.id === assignment.absentTeacherId)?.fullName ?? "Removed teacher", coverTeacher: assignment.coverTeacherName ?? state.teachers.find((teacher) => teacher.id === assignment.coverTeacherId)?.fullName ?? "Removed teacher" }; }) }), [schoolIdentity.address, schoolIdentity.name, state.proxyAssignments, state.routineEntries, state.teachers]);

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <View style={schoolStyles.page}>
        <FlatList
          contentContainerStyle={schoolStyles.listContent}
          data={assignments}
          keyExtractor={(assignment) => assignment.id}
          ListEmptyComponent={
            <EmptyState
              icon="event-available"
              message={isBsDateKey(date) ? "No proxy cover is scheduled for this date. Add an assignment from the Proxy tab." : "Enter a valid Bikram Sambat date in YYYY-MM-DD format."}
              title={isBsDateKey(date) ? "No cover assignments" : "Check the date"}
            />
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <AppButton compact icon="arrow-back" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/proxy")} variant="outline" />
              <View>
                <Text style={schoolStyles.pageTitle}>Daily proxy summary</Text>
                <Text style={schoolStyles.pageSubtitle}>Track every cover teacher for one B.S. school day.</Text>
              </View>
              <View style={styles.dateCard}>
                <Field autoCapitalize="none" label="Summary date (B.S.)" onChangeText={setDate} placeholder="YYYY-MM-DD (B.S.)" value={date} />
              </View>
              <View style={styles.metricRow}>
                <Metric color="#1D4ED8" icon="assignment-ind" label="Cover classes" value={assignments.length} />
                <Metric color="#15803D" icon="person" label="Cover teachers" value={uniqueCoverTeachers} />
              </View>
              <View style={styles.exportRow}><View style={styles.exportButton}><AppButton icon="table-view" label="Export Excel" onPress={() => { void exportProxyScheduleExcel(proxyScheduleReport).catch(() => Alert.alert("Excel export unavailable", "The proxy schedule workbook could not be created or shared.")); }} variant="outline" /></View><View style={styles.exportButton}><AppButton icon="picture-as-pdf" label="Export PDF" onPress={() => { void exportProxySchedulePdf(proxyScheduleReport).catch(() => Alert.alert("PDF export unavailable", "The proxy schedule PDF could not be created or shared.")); }} variant="outline" /></View></View>
              <View style={styles.historyCard}><Text style={styles.historyTitle}>Saved proxy history</Text><Text style={styles.historyText}>{state.proxyAssignments.length} assignments saved by B.S. date. Download every date with summary and details.</Text><View style={styles.historyExportRow}><View style={styles.exportButton}><AppButton disabled={!state.proxyAssignments.length} icon="table-view" label="History Excel" onPress={() => { void exportProxyHistoryExcel(proxyHistoryReport).catch(() => Alert.alert("Excel export unavailable", "The saved proxy history workbook could not be created or shared.")); }} variant="secondary" /></View><View style={styles.exportButton}><AppButton disabled={!state.proxyAssignments.length} icon="picture-as-pdf" label="History PDF / Print" onPress={() => { void exportProxyHistoryPdf(proxyHistoryReport).catch(() => Alert.alert("PDF export unavailable", "The saved proxy history PDF could not be created or shared.")); }} variant="secondary" /></View></View></View>
              <Text style={styles.sectionLabel}>COVER ASSIGNMENTS</Text>
            </View>
          }
          renderItem={({ item }) => <SummaryAssignment assignment={item} />}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </ScreenContainer>
  );

  function SummaryAssignment({ assignment }: { assignment: ProxyAssignment }) {
    const absentTeacher = state.teachers.find((teacher) => teacher.id === assignment.absentTeacherId);
    const coverTeacher = state.teachers.find((teacher) => teacher.id === assignment.coverTeacherId);
    const routineEntry = getRoutineEntry(state.routineEntries, assignment.classNumber, assignment.period, assignment.routineTerm ?? "Term 1", assignment.routineDay ?? "All days");
    const routinePeriod = getRoutinePeriod(assignment.period);

    return (
      <View style={[schoolStyles.card, styles.assignmentCard]}>
        <View style={schoolStyles.rowBetween}>
          <View style={styles.classBadge}>
            <Text style={styles.classBadgeText}>Class {assignment.classNumber}</Text>
          </View>
          <Text style={styles.periodText}>{assignment.routineTerm ?? "Term 1"} · {assignment.routineDay ?? "All days"} · Period {assignment.period}</Text>
        </View>
        <Text style={styles.subjectText}>{routineEntry?.subject ?? "Scheduled cover"} · {routinePeriod?.time ?? "Routine time"}</Text>
        <View style={styles.peopleBlock}>
          <PersonLine icon="person-off" label="Absent teacher" name={absentTeacher?.fullName ?? "Removed teacher"} tone="absent" />
          <View style={styles.personDivider} />
          <PersonLine icon="person" label="Cover teacher" name={assignment.coverTeacherName ?? coverTeacher?.fullName ?? "Removed teacher"} tone="cover" />
        </View>
      </View>
    );
  }
}

function Metric({ icon, label, value, color }: { icon: keyof typeof MaterialIcons.glyphMap; label: string; value: number; color: string }) {
  return (
    <View style={styles.metric}>
      <MaterialIcons color={color} name={icon} size={20} />
      <View>
        <Text style={styles.metricValue}>{value}</Text>
        <Text style={styles.metricLabel}>{label}</Text>
      </View>
    </View>
  );
}

function PersonLine({ icon, label, name, tone }: { icon: keyof typeof MaterialIcons.glyphMap; label: string; name: string; tone: "absent" | "cover" }) {
  const color = tone === "absent" ? "#B91C1C" : "#15803D";
  return (
    <View style={styles.personLine}>
      <View style={[styles.personIcon, { backgroundColor: tone === "absent" ? "#FDECEC" : "#EAF7EE" }]}>
        <MaterialIcons color={color} name={icon} size={18} />
      </View>
      <View style={styles.personCopy}>
        <Text style={styles.personLabel}>{label}</Text>
        <Text style={styles.personName}>{name}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 15, marginBottom: 2 },
  dateCard: { backgroundColor: "#FFFFFF", borderRadius: 16, borderColor: "#E4EAF3", borderWidth: 1, padding: 14 },
  metricRow: { flexDirection: "row", gap: 10 },
  metric: { alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "#E4EAF3", borderRadius: 15, borderWidth: 1, flex: 1, flexDirection: "row", gap: 10, padding: 13 },
  metricValue: { color: "#102A43", fontSize: 19, lineHeight: 23, fontWeight: "800" },
  metricLabel: { color: "#62738C", fontSize: 11, lineHeight: 14, fontWeight: "700" },
  sectionLabel: { color: "#62738C", fontSize: 11, fontWeight: "800", letterSpacing: 1.1, lineHeight: 14, marginTop: 3 },
  assignmentCard: { gap: 11 },
  classBadge: { backgroundColor: "#E7EFFD", borderRadius: 9, paddingHorizontal: 10, paddingVertical: 5 },
  classBadgeText: { color: "#1D4ED8", fontSize: 12, fontWeight: "800" },
  periodText: { color: "#62738C", fontSize: 12, fontWeight: "700" },
  subjectText: { color: "#102A43", fontSize: 17, lineHeight: 22, fontWeight: "800" },
  peopleBlock: { backgroundColor: "#F8FAFD", borderColor: "#E7EDF6", borderRadius: 14, borderWidth: 1, paddingHorizontal: 12 },
  personLine: { alignItems: "center", flexDirection: "row", gap: 10, minHeight: 57 },
  personIcon: { alignItems: "center", borderRadius: 10, height: 34, justifyContent: "center", width: 34 },
  personCopy: { flex: 1 },
  personLabel: { color: "#62738C", fontSize: 11, lineHeight: 14, fontWeight: "700" },
  personName: { color: "#334E68", fontSize: 14, lineHeight: 19, fontWeight: "800", marginTop: 1 },
  personDivider: { backgroundColor: "#E1E8F0", height: 1 },
  exportRow: { flexDirection: "row", gap: 10 },
  exportButton: { flex: 1 },
  historyCard: { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE", borderRadius: 16, borderWidth: 1, gap: 8, padding: 14 },
  historyTitle: { color: "#1D4ED8", fontSize: 15, fontWeight: "800", lineHeight: 20 },
  historyText: { color: "#486581", fontSize: 12, lineHeight: 17 },
  historyExportRow: { flexDirection: "row", gap: 10 },
});
