import { useEffect, useMemo, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { createAttendanceReport } from "@/lib/attendance-report";
import { exportAttendanceExcel, exportAttendancePdf } from "@/lib/attendance-export";
import { isBsDateKey } from "@/lib/bs-date";
import { ROUTINE_DAYS, ROUTINE_TERMS, getRoutineForClass } from "@/lib/class-routine";
import { CLASS_NUMBERS, getAttendanceRecord, getTodayKey, getClassLabel, type AttendanceStatus, type RoutineDay, type SchoolClass, type Student } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

const CLASS_OPTIONS = CLASS_NUMBERS.map((classNumber) => ({ label: getClassLabel(classNumber), value: classNumber }));
const STATUS_OPTIONS: { label: string; value: AttendanceStatus }[] = [
  { label: "Present", value: "present" },
  { label: "Absent", value: "absent" },
  { label: "Late", value: "late" },
];

export default function AttendanceScreen() {
  const { access, schoolIdentity, state, saveAttendance, cloudSync } = useSchoolData();
  const router = useRouter();
  const params = useLocalSearchParams<{ classNumber?: string }>();
  const [classNumber, setClassNumber] = useState<SchoolClass>(access.homeClass ?? 1);
  // Teachers can inspect every class; canEditAttendance keeps saving scoped to Home Class.
  const classOptions = CLASS_OPTIONS;
  const [date, setDate] = useState(getTodayKey());
  const [term, setTerm] = useState("Term 1");
  const [day, setDay] = useState<RoutineDay>("All days");
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [absenceReasons, setAbsenceReasons] = useState<Record<string, string>>({});

  const students = useMemo(
    () => state.students.filter((student) => student.isActive !== false && student.classNumber === classNumber).sort((left, right) => left.fullName.localeCompare(right.fullName)),
    [classNumber, state.students],
  );
  const terms = useMemo(
    () => Array.from(new Set([...ROUTINE_TERMS, ...state.routineEntries.map((entry) => entry.term)])),
    [state.routineEntries],
  );

  useEffect(() => {
    const requestedClass = Number(params.classNumber);
    if (CLASS_NUMBERS.includes(requestedClass as SchoolClass)) {
      setClassNumber(requestedClass as SchoolClass);
    } else if (access.homeClass !== undefined) {
      setClassNumber(access.homeClass);
    }
  }, [access.homeClass, params.classNumber]);

  useEffect(() => {
    const previousRecord = getAttendanceRecord(state.attendanceRecords, classNumber, date);
    setMarks(Object.fromEntries(students.map((student) => [student.id, previousRecord?.marks[student.id] ?? "present"])));
    setAbsenceReasons(previousRecord?.absenceReasons ?? {});
  }, [classNumber, date, state.attendanceRecords, students]);

  const statusCount = (status: AttendanceStatus) => students.filter((student) => marks[student.id] === status).length;
  const existingRecord = getAttendanceRecord(state.attendanceRecords, classNumber, date);
  const canEditAttendance = access.canRecordAttendance(classNumber, term, day);
  const scheduledTeachers = useMemo(() => Array.from(new Set(getRoutineForClass(state.routineEntries, classNumber, term, day).flatMap((lesson) => lesson.teacherIds))).map((teacherId) => state.teachers.find((teacher) => teacher.id === teacherId)?.fullName).filter(Boolean), [classNumber, day, state.routineEntries, state.teachers, term]);
  const relatedProxyAssignments = existingRecord?.proxyAssignments ?? state.proxyAssignments.filter(
    (assignment) => assignment.classNumber === classNumber && assignment.date === date,
  );
  const report = useMemo(
    () => createAttendanceReport({
      schoolName: schoolIdentity.name,
      schoolAddress: schoolIdentity.address,
      classNumber,
      date,
      record: {
        id: existingRecord?.id ?? "unsaved-report",
        classNumber,
        date,
        marks,
        absenceReasons,
        proxyAssignments: relatedProxyAssignments,
        updatedAt: existingRecord?.updatedAt ?? "",
      },
      students: state.students,
      teachers: state.teachers,
      proxyAssignments: state.proxyAssignments,
    }),
    [absenceReasons, classNumber, date, existingRecord?.id, existingRecord?.updatedAt, marks, relatedProxyAssignments, schoolIdentity.address, schoolIdentity.name, state.proxyAssignments, state.students, state.teachers],
  );

  const handleSave = async () => {
    if (students.length === 0) {
      Alert.alert("No class list", `Add students to ${getClassLabel(classNumber)} before taking attendance.`);
      return;
    }
    if (!isBsDateKey(date)) {
      Alert.alert("Use a valid B.S. date", "Enter the Bikram Sambat date in YYYY-MM-DD format.");
      return;
    }
    if (!canEditAttendance) {
      Alert.alert("Attendance is read-only", "Choose a class where you are assigned in Period 1 for the selected routine term and day, or ask the administrator to update your access.");
      return;
    }
    try {
      await saveAttendance(classNumber, date, marks, { term, day }, absenceReasons);
      Alert.alert(
        "Attendance saved",
        cloudSync.isAuthenticated
          ? `${getClassLabel(classNumber)} attendance for ${date} is saved to the secure shared school register.`
          : `${getClassLabel(classNumber)} attendance for ${date} is saved locally. Sign in to sync it across devices.`,
      );
    } catch (error) {
      Alert.alert("Attendance saved locally", error instanceof Error ? error.message : "The shared school register could not be updated. Please try again.");
    }
  };

  const exportExcel = async () => {
    try {
      await exportAttendanceExcel(report);
    } catch {
      Alert.alert("Excel export unavailable", "The attendance workbook could not be created or shared on this device.");
    }
  };

  const exportPdf = async () => {
    try {
      await exportAttendancePdf(report);
    } catch {
      Alert.alert("PDF export unavailable", "The attendance PDF could not be created or shared on this device.");
    }
  };

  return (
    <ScreenContainer>
      <View style={schoolStyles.page}>
        <FlatList
          contentContainerStyle={schoolStyles.listContent}
          data={students}
          keyExtractor={(student) => student.id}
          ListEmptyComponent={<EmptyState icon="fact-check" message={`There are no students in ${getClassLabel(classNumber)}. Add them from the Students tab, then return here.`} title="Ready when your class list is" />}
          ListHeaderComponent={
            <View style={styles.header}>
              <View>
                <Text style={schoolStyles.pageTitle}>Attendance</Text>
                <Text style={schoolStyles.pageSubtitle}>Record regular attendance by class.</Text>
              </View>
              <PillSelector items={classOptions} label="Class to view" onChange={setClassNumber} value={classNumber} />
              {(["class_teacher", "attendance_class_teacher", "attendance_teacher"].includes(access.role) && !access.homeClass)
                ? <View style={styles.accessNotice}><Text style={styles.accessNoticeTitle}>Home Class not assigned</Text><Text style={styles.accessNoticeText}>You can view all class attendance. Ask the administrator to assign your Home Class before recording attendance.</Text></View>
                : null}
              <Field autoCapitalize="none" label="Attendance date (B.S.)" onChangeText={setDate} placeholder="YYYY-MM-DD (B.S.)" value={date} />
              <PillSelector items={terms.map((item) => ({ label: item, value: item }))} label="Routine term" onChange={setTerm} value={term} />
              <PillSelector items={ROUTINE_DAYS.map((item) => ({ label: item, value: item }))} label="Routine day" onChange={setDay} value={day} />
              <View style={styles.routineTeachers}><Text style={styles.routineTeachersTitle}>Teachers scheduled from this routine</Text><Text style={styles.routineTeachersText}>{scheduledTeachers.length ? scheduledTeachers.join(" · ") : "No teachers are recorded for this class, term, and day."}</Text></View>
              {!canEditAttendance ? <View style={styles.accessNotice}><Text style={styles.accessNoticeTitle}>{access.role === "viewer" ? "Viewer access: attendance is read-only" : access.role === "attendance_class_teacher" ? "Home-class attendance access required" : "First-period permission required"}</Text><Text style={styles.accessNoticeText}>{access.role === "attendance_class_teacher" ? "Attendance + Class Teacher accounts can record attendance only for their assigned home class." : access.role === "attendance_teacher" ? "Attendance teachers may record attendance only for their assigned first-period routine class." : "Only the administrator or an assigned attendance teacher may record attendance."}</Text></View> : null}
              <View style={[styles.syncCard, cloudSync.status === "error" && styles.syncCardError]}>
                <View style={styles.syncCopy}>
                  <Text style={styles.syncTitle}>{cloudSync.status === "sign-in" ? "Cloud sync is off" : cloudSync.status === "synced" ? "Cloud attendance sync" : "Cloud sync"}</Text>
                  <Text style={styles.syncText}>{cloudSync.detail}</Text>
                </View>
                <AppButton compact disabled={cloudSync.isSyncing} icon={cloudSync.status === "sign-in" ? "login" : "sync"} label={cloudSync.status === "sign-in" ? "Guardian login" : cloudSync.isSyncing ? "Syncing" : "Sync now"} onPress={() => { if (cloudSync.status === "sign-in") router.push("/guest-login" as never); else void cloudSync.syncNow(); }} variant={cloudSync.status === "sign-in" ? "outline" : "secondary"} />
              </View>
              <View style={styles.classStatusPanel}>
                <Text style={styles.classStatusTitle}>All-class attendance status · {date}</Text>
                <View style={styles.classStatusGrid}>
                  {CLASS_NUMBERS.map((number) => {
                    const record = getAttendanceRecord(state.attendanceRecords, number, date);
                    const absent = record ? Object.values(record.marks).filter((status) => status === "absent").length : 0;
                    return (
                      <View key={number} style={styles.classStatusItem}>
                        <View style={styles.classStatusTop}>
                          <Text style={styles.classStatusClass}>{getClassLabel(number)}</Text>
                          <Text style={[styles.classStatusState, record ? styles.classStatusDone : styles.classStatusPending]}>{record ? "Updated" : "Not updated"}</Text>
                        </View>
                        {record ? (
                          <>
                            <Text style={styles.classStatusMeta}>By {record.updatedByName || "Teacher name not recorded"}</Text>
                            <Text style={styles.classStatusMeta}>{absent} absent · {new Date(record.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Text>
                          </>
                        ) : <Text style={styles.classStatusMeta}>Awaiting attendance</Text>}
                      </View>
                    );
                  })}
                </View>
              </View>
              <View style={styles.summaryRow}>
                <Count label="Present" value={statusCount("present")} variant="green" />
                <Count label="Absent" value={statusCount("absent")} variant="red" />
                <Count label="Late" value={statusCount("late")} variant="amber" />
              </View>
              <Text style={styles.instructions}>Tap a status for each student. New attendance starts with everyone marked present.</Text>
              {relatedProxyAssignments.length > 0 ? <View style={styles.proxyContext}><Text style={styles.proxyContextTitle}>Proxy coverage included in this report</Text>{report.proxyCoverage.map((coverage) => <Text key={coverage.period} style={styles.proxyContextText}>Period {coverage.period}: {coverage.absentTeacher} → {coverage.coverTeacher}</Text>)}</View> : null}
            </View>
          }
          renderItem={({ item, index }) => <AttendanceRow rollNumber={index + 1} disabled={!canEditAttendance} marks={marks} absenceReason={absenceReasons[item.id] ?? ""} onChange={(status) => { setMarks((previous) => ({ ...previous, [item.id]: status })); if (status !== "absent") setAbsenceReasons((previous) => { const next = { ...previous }; delete next[item.id]; return next; }); }} onReasonChange={(reason) => setAbsenceReasons((previous) => ({ ...previous, [item.id]: reason }))} student={item} />}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={students.length > 0 ? <View style={styles.footer}><AppButton disabled={!canEditAttendance} icon="save" label="Save attendance" onPress={() => { void handleSave(); }} /><View style={styles.exportPanel}><Text style={styles.exportTitle}>Daily attendance report</Text><Text style={styles.exportText}>Download the selected class and B.S. date with proxy coverage.</Text><View style={styles.exportRow}><View style={styles.exportButton}><AppButton icon="table-view" label="Export Excel" onPress={() => { void exportExcel(); }} variant="outline" /></View><View style={styles.exportButton}><AppButton icon="picture-as-pdf" label="Export PDF" onPress={() => { void exportPdf(); }} variant="outline" /></View></View></View></View> : null}
        />
      </View>
    </ScreenContainer>
  );
}

function Count({ label, value, variant }: { label: string; value: number; variant: "green" | "red" | "amber" }) {
  const cardStyle = variant === "green" ? schoolStyles.greenTag : variant === "red" ? schoolStyles.redTag : schoolStyles.amberTag;
  const textStyle = variant === "green" ? schoolStyles.greenTagText : variant === "red" ? schoolStyles.redTagText : schoolStyles.amberTagText;
  return (
    <View style={[styles.count, cardStyle]}>
      <Text style={[styles.countValue, textStyle]}>{value}</Text>
      <Text style={[styles.countLabel, textStyle]}>{label}</Text>
    </View>
  );
}

function AttendanceRow({ student, rollNumber, marks, absenceReason, onChange, onReasonChange, disabled }: { student: Student; rollNumber: number; marks: Record<string, AttendanceStatus>; absenceReason: string; onChange: (status: AttendanceStatus) => void; onReasonChange: (reason: string) => void; disabled: boolean }) {
  const selectedStatus = marks[student.id] ?? "present";
  return (
    <View style={[schoolStyles.card, styles.row]}>
      <View style={styles.rowCopy}>
        <Text style={schoolStyles.itemTitle}>{String(rollNumber).padStart(2, "0")} · {student.fullName}</Text>
        <Text style={schoolStyles.itemSubtitle}>{student.guardianName}</Text>
      </View>
      <PillSelector items={STATUS_OPTIONS} onChange={disabled ? () => undefined : onChange} value={selectedStatus} />
    {selectedStatus === "absent" ? <View style={styles.reasonField}><Field editable={!disabled} label="Absence reason (optional)" multiline onChangeText={onReasonChange} placeholder="e.g. Sick, family matter, leave…" value={absenceReason} /></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 14, marginBottom: 2 },
  classStatusPanel: { backgroundColor: "#F3F7FC", borderColor: "#D9E2EF", borderRadius: 14, borderWidth: 1, gap: 9, padding: 12 },
  classStatusTitle: { color: "#243B53", fontSize: 13, fontWeight: "800" },
  classStatusGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  classStatusItem: { backgroundColor: "#FFFFFF", borderColor: "#E1E8F0", borderRadius: 10, borderWidth: 1, gap: 3, padding: 9, width: "48%" },
  classStatusTop: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", gap: 4 },
  classStatusClass: { color: "#243B53", fontSize: 12, fontWeight: "800", flexShrink: 1 },
  classStatusState: { fontSize: 10, fontWeight: "800" },
  classStatusDone: { color: "#15803D" },
  classStatusPending: { color: "#B45309" },
  classStatusMeta: { color: "#62738C", fontSize: 10, lineHeight: 14 },
  summaryRow: { flexDirection: "row", gap: 8 },
  count: { flex: 1, paddingVertical: 10, borderRadius: 13, alignItems: "center" },
  countValue: { fontSize: 19, lineHeight: 23, fontWeight: "800" },
  countLabel: { fontSize: 11, lineHeight: 14, fontWeight: "700", marginTop: 1 },
  instructions: { color: "#62738C", fontSize: 13, lineHeight: 18 },
  syncCard: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 14, flexDirection: "row", gap: 12, padding: 13 },
  syncCardError: { backgroundColor: "#FDECEC" },
  syncCopy: { flex: 1 },
  syncTitle: { color: "#1E3A8A", fontSize: 13, lineHeight: 18, fontWeight: "800" },
  syncText: { color: "#31527D", fontSize: 12, lineHeight: 16, marginTop: 2 },
  routineTeachers: { backgroundColor: "#F3F7FC", borderColor: "#D9E2EF", borderRadius: 14, borderWidth: 1, gap: 4, padding: 13 },
  routineTeachersTitle: { color: "#334E68", fontSize: 13, lineHeight: 18, fontWeight: "800" },
  routineTeachersText: { color: "#486581", fontSize: 12, lineHeight: 17, fontWeight: "600" },
  proxyContext: { backgroundColor: "#EAF7EE", borderRadius: 14, gap: 4, padding: 13 },
  proxyContextTitle: { color: "#166534", fontSize: 13, lineHeight: 18, fontWeight: "800" },
  proxyContextText: { color: "#166534", fontSize: 12, lineHeight: 16, fontWeight: "600" },
  accessNotice: { backgroundColor: "#FFF7E6", borderColor: "#F6D79B", borderRadius: 14, borderWidth: 1, gap: 4, padding: 12 },
  accessNoticeTitle: { color: "#7A4A00", fontSize: 13, fontWeight: "800" },
  accessNoticeText: { color: "#7A4A00", fontSize: 12, lineHeight: 17 },
  row: { gap: 12 },
  reasonField: { marginTop: 2 },
  rowCopy: { gap: 1 },
  footer: { gap: 10, marginTop: 2, marginBottom: 8 },
  exportPanel: { backgroundColor: "#FFFFFF", borderColor: "#C9D5E8", borderRadius: 16, borderWidth: 1, gap: 7, padding: 14 },
  exportTitle: { color: "#102A43", fontSize: 15, lineHeight: 20, fontWeight: "800" },
  exportText: { color: "#62738C", fontSize: 12, lineHeight: 17 },
  exportRow: { flexDirection: "row", gap: 10 },
  exportButton: { flex: 1 },
});
