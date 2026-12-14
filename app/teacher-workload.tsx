import { useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, PillSelector, schoolStyles } from "@/components/school-ui";
import { ROUTINE_DAYS, ROUTINE_TERMS, getRoutineForTermDay } from "@/lib/class-routine";
import { getClassLabel, getTodayKey, type RoutineDay, type Teacher } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

export default function TeacherWorkloadScreen() {
  const router = useRouter();
  const { access, state, cloudSync } = useSchoolData();
  const [term, setTerm] = useState("Term 1");
  const [day, setDay] = useState<RoutineDay>("All days");
  const date = getTodayKey();
  const terms = useMemo(() => Array.from(new Set([...ROUTINE_TERMS, ...state.routineEntries.map((entry) => entry.term)])), [state.routineEntries]);
  const routineEntries = useMemo(() => getRoutineForTermDay(state.routineEntries, term, day), [day, state.routineEntries, term]);
  const teachers = useMemo(() => {
    const linkedName = access.teacherName?.toLowerCase();
    if (access.isAdministrator || !linkedName) return state.teachers;
    return state.teachers.filter((teacher) => teacher.fullName.toLowerCase() === linkedName);
  }, [access.isAdministrator, access.teacherName, state.teachers]);
  const workload = useMemo(() => teachers.map((teacher) => {
    const lessons = routineEntries.filter((entry) => entry.teacherIds.includes(teacher.id));
    const lessonClasses = Array.from(new Set(lessons.map((entry) => entry.classNumber)));
    const proxyCount = state.proxyAssignments.filter((assignment) => assignment.date === date && assignment.coverTeacherId === teacher.id).length;
    const pendingAttendance = lessonClasses.filter((classNumber) => !state.attendanceRecords.some((record) => record.classNumber === classNumber && record.date === date)).length;
    return { teacher, lessons, lessonClasses, proxyCount, pendingAttendance };
  }).sort((left, right) => right.proxyCount - left.proxyCount || right.lessons.length - left.lessons.length || left.teacher.fullName.localeCompare(right.teacher.fullName)), [date, routineEntries, state.attendanceRecords, state.proxyAssignments, teachers]);

  return <ScreenContainer><View style={schoolStyles.page}><FlatList
    contentContainerStyle={schoolStyles.listContent}
    data={workload}
    keyExtractor={(item) => item.teacher.id}
    ListHeaderComponent={<View style={styles.header}>
      <View style={styles.titleRow}><View style={styles.titleCopy}><Text style={schoolStyles.pageTitle}>Teacher workload</Text><Text style={schoolStyles.pageSubtitle}>Routine periods, today’s proxy cover, and attendance still pending.</Text></View><AppButton compact icon="arrow-back" label="Back" onPress={() => router.back()} variant="secondary" /></View>
      <View style={styles.syncCard}><Text style={styles.syncTitle}>{cloudSync.status === "synced" ? "Shared workload view" : "Offline-first workload view"}</Text><Text style={styles.syncText}>{cloudSync.status === "synced" ? "Using the latest shared school register." : "Changes remain saved on this device and will sync when the connection returns."}</Text></View>
      <PillSelector items={terms.map((item) => ({ label: item, value: item }))} label="Routine term" onChange={setTerm} value={term} />
      <PillSelector items={ROUTINE_DAYS.map((item) => ({ label: item, value: item }))} label="Routine day" onChange={setDay} value={day} />
      <View style={styles.dateCard}><Text style={styles.dateTitle}>B.S. {date}</Text><Text style={styles.dateText}>{access.teacherName ? `Linked teacher: ${access.teacherName}` : "Administrator overview: all staff are shown."}</Text></View>
    </View>}
    ListEmptyComponent={<EmptyState icon="work-outline" title="No linked workload yet" message="Add teacher profiles and routine periods to see the workload dashboard." />}
    renderItem={({ item }) => <WorkloadCard item={item} />}
    showsVerticalScrollIndicator={false}
  /></View></ScreenContainer>;
}

function WorkloadCard({ item }: { item: { teacher: Teacher; lessons: { period: string; classNumber: number; subject: string }[]; lessonClasses: number[]; proxyCount: number; pendingAttendance: number } }) {
  return <View style={[schoolStyles.card, styles.card]}>
    <View style={styles.cardHeader}><View style={styles.avatar}><Text style={styles.avatarText}>{item.teacher.fullName.slice(0, 1).toUpperCase()}</Text></View><View style={styles.cardCopy}><Text style={schoolStyles.itemTitle}>{item.teacher.fullName}</Text><Text style={schoolStyles.itemSubtitle}>{item.teacher.subject || "School teacher"} · {item.lessons.length} routine period{item.lessons.length === 1 ? "" : "s"}</Text></View><View style={item.proxyCount ? styles.proxyBadge : styles.clearBadge}><Text style={item.proxyCount ? styles.proxyBadgeText : styles.clearBadgeText}>{item.proxyCount} proxy</Text></View></View>
    <View style={styles.stats}><Stat label="Classes" value={String(item.lessonClasses.length)} /><Stat label="Pending attendance" value={String(item.pendingAttendance)} /><Stat label="Available" value={item.teacher.isAvailable ? "Yes" : "No"} /></View>
    {item.lessons.length ? <View style={styles.lessonList}>{item.lessons.sort((left, right) => Number(left.period) - Number(right.period)).map((lesson) => <Text key={`${lesson.classNumber}-${lesson.period}`} style={styles.lesson}>P{lesson.period} · {getClassLabel(lesson.classNumber)} · {lesson.subject}</Text>)}</View> : <Text style={styles.emptyLesson}>No routine period in the selected term/day.</Text>}
  </View>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  header: { gap: 13, marginBottom: 8 },
  titleRow: { alignItems: "flex-start", flexDirection: "row", gap: 10 },
  titleCopy: { flex: 1 },
  syncCard: { backgroundColor: "#E7EFFD", borderRadius: 14, gap: 3, padding: 13 },
  syncTitle: { color: "#1E3A8A", fontSize: 13, fontWeight: "800" },
  syncText: { color: "#486581", fontSize: 12, lineHeight: 17 },
  dateCard: { backgroundColor: "#102A43", borderRadius: 14, gap: 3, padding: 13 },
  dateTitle: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  dateText: { color: "#D9E8F5", fontSize: 12, lineHeight: 17 },
  card: { gap: 12, padding: 14 },
  cardHeader: { alignItems: "center", flexDirection: "row", gap: 10 },
  avatar: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 20, height: 40, justifyContent: "center", width: 40 },
  avatarText: { color: "#1D4ED8", fontSize: 17, fontWeight: "800" },
  cardCopy: { flex: 1 },
  proxyBadge: { backgroundColor: "#FFF0D5", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  proxyBadgeText: { color: "#92400E", fontSize: 10, fontWeight: "800" },
  clearBadge: { backgroundColor: "#EAF7EE", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  clearBadgeText: { color: "#166534", fontSize: 10, fontWeight: "800" },
  stats: { flexDirection: "row", gap: 8 },
  stat: { backgroundColor: "#F5F8FC", borderRadius: 10, flex: 1, padding: 8 },
  statValue: { color: "#102A43", fontSize: 16, fontWeight: "800" },
  statLabel: { color: "#62738C", fontSize: 10, lineHeight: 14, marginTop: 2 },
  lessonList: { backgroundColor: "#F8FAFD", borderRadius: 11, gap: 5, padding: 10 },
  lesson: { color: "#334E68", fontSize: 12, fontWeight: "600", lineHeight: 17 },
  emptyLesson: { color: "#829AB1", fontSize: 12, fontStyle: "italic" },
});
