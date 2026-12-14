import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { CLASS_NUMBERS, getTodayKey, type SchoolClass } from "@/lib/school-data";
import { exportMonthlyAttendanceExcel } from "@/lib/monthly-attendance-export";
import { buildMonthlyAttendanceSummary } from "@/lib/school-operations";
import { useSchoolData } from "@/lib/school-store";

const CLASS_OPTIONS = [{ label: "All", value: "all" as const }, ...CLASS_NUMBERS.map((classNumber) => ({ label: `Class ${classNumber}`, value: classNumber }))];

export default function MonthlyAttendanceScreen() {
  const router = useRouter();
  const { access, schoolIdentity, state } = useSchoolData();
  const [month, setMonth] = useState(getTodayKey().slice(0, 7));
  const [classNumber, setClassNumber] = useState<SchoolClass | "all">("all");
  const rows = useMemo(() => buildMonthlyAttendanceSummary(state.students, state.attendanceRecords, month).filter((row) => classNumber === "all" || row.classNumber === classNumber), [classNumber, month, state.attendanceRecords, state.students]);
  const followUpCount = rows.filter((row) => row.absent > 0 || row.late > 0).length;
  const download = async () => {
    if (!/^\d{4}-\d{2}$/.test(month)) { Alert.alert("Use a B.S. month", "Enter the month as YYYY-MM, for example 2083-05."); return; }
    try {
      await exportMonthlyAttendanceExcel({ schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, month, classNumber, students: state.students, records: state.attendanceRecords });
    } catch (error) { Alert.alert("Report download could not start", error instanceof Error ? error.message : "Please try again."); }
  };

  return <ScreenContainer><View style={schoolStyles.page}><FlatList
    contentContainerStyle={schoolStyles.listContent}
    data={rows}
    keyExtractor={(item) => item.studentId}
    ListEmptyComponent={<EmptyState icon="assessment" title="No attendance marks" message="No attendance records match this B.S. month and class." />}
    ListHeaderComponent={<View style={styles.header}>
      <AppButton compact icon="arrow-back" label="Back" onPress={() => router.back()} variant="secondary" />
      <Text style={schoolStyles.pageTitle}>Monthly attendance</Text>
      <Text style={schoolStyles.pageSubtitle}>Review attendance and guardian contact details for follow-up.</Text>
      <Field autoCapitalize="none" keyboardType="numeric" label="Month (B.S.)" onChangeText={setMonth} placeholder="YYYY-MM" value={month} />
      <PillSelector items={CLASS_OPTIONS} label="Class" onChange={setClassNumber} value={classNumber} />
      <View style={styles.summary}><Text style={styles.summaryTitle}>{rows.length} students · {followUpCount} need follow-up</Text><Text style={styles.summaryText}>Present rates use recorded attendance marks for {month}.</Text></View>
      {!access.sharedGuest ? <AppButton icon="file-download" label="Download monthly Excel" onPress={() => void download()} variant="secondary" /> : null}
    </View>}
    renderItem={({ item }) => <View style={[schoolStyles.card, styles.row]}><View style={styles.copy}><Text style={schoolStyles.itemTitle}>{item.fullName} · C{item.classNumber}</Text>{!access.sharedGuest ? <Text style={schoolStyles.itemSubtitle}>{item.guardianPhone || "Guardian phone not added"}</Text> : null}</View><View style={styles.metrics}><Text style={styles.rate}>{item.rate === null ? "—" : `${item.rate}%`}</Text><Text style={styles.metric}>{item.present} P · {item.absent} A · {item.late} L</Text></View></View>}
  /></View></ScreenContainer>;
}

const styles = StyleSheet.create({
  header: { gap: 13, marginBottom: 4 },
  summary: { backgroundColor: "#E7EFFD", borderRadius: 14, padding: 13 },
  summaryTitle: { color: "#1E3A8A", fontSize: 14, fontWeight: "800" },
  summaryText: { color: "#334E68", fontSize: 12, lineHeight: 17, marginTop: 3 },
  row: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 70 },
  copy: { flex: 1 },
  metrics: { alignItems: "flex-end" },
  rate: { color: "#15803D", fontSize: 16, fontWeight: "800" },
  metric: { color: "#62738C", fontSize: 11, marginTop: 2 },
});
