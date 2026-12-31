import { Alert, FlatList, StyleSheet, Text, View } from "react-native";
import { useMemo, useState } from "react";
import { useRouter } from "expo-router";

import { trpc } from "@/lib/trpc";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, PillSelector, SectionTitle, schoolStyles } from "@/components/school-ui";
import { CLASS_NUMBERS, EXAM_TERMS, type ExamTerm, type SchoolClass } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

const CLASS_OPTIONS = CLASS_NUMBERS.map((value) => ({ label: `Class ${value}`, value }));
const TERM_OPTIONS = [{ label: "Yearly · Final Exam 2083", value: "Yearly" as ExamTerm }];

export default function MarksAccessScreen() {
  const router = useRouter();
  const { access, state, assignMarksPermission, removeMarksPermission } = useSchoolData();
  const loginAccountsQuery = trpc.schoolAccess.loginAccounts.useQuery(undefined, {
    enabled: access.isAdministrator,
    retry: false,
  });
  const individualTeacherIds = useMemo(
    () => new Set((loginAccountsQuery.data ?? [])
      .filter((account) => account.accountRole === "teacher" && account.isActive === 1 && Boolean(account.teacherId))
      .map((account) => account.teacherId as string)),
    [loginAccountsQuery.data],
  );
  const [classNumber, setClassNumber] = useState<SchoolClass>(1);
  const [term, setTerm] = useState<ExamTerm>("Yearly");
  const [teacherId, setTeacherId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const subjects = useMemo(() => state.examSubjects.filter((item) => item.classNumber === classNumber).sort((a, b) => a.name.localeCompare(b.name)), [classNumber, state.examSubjects]);
  const teachers = useMemo(() => state.teachers.filter((teacher) => Boolean(teacher.loginEmail) || individualTeacherIds.has(teacher.id)).sort((a, b) => a.fullName.localeCompare(b.fullName)), [individualTeacherIds, state.teachers]);
  const selectedSubjectId = subjects.some((item) => item.id === subjectId) ? subjectId : subjects[0]?.id ?? "";
  const selectedTeacherId = teachers.some((item) => item.id === teacherId) ? teacherId : teachers[0]?.id ?? "";

  const assign = () => {
    if (!selectedTeacherId || !selectedSubjectId) {
      Alert.alert("Choose teacher and subject", "Link a Teacher ID login or Gmail to the teacher record and configure a subject first.");
      return;
    }
    assignMarksPermission({ teacherId: selectedTeacherId, classNumber, subjectId: selectedSubjectId, term });
    Alert.alert("Marks access assigned", "The selected teacher can now update this class, subject, and term.");
  };

  if (!access.isAdministrator) {
    return <ScreenContainer><View style={schoolStyles.page}><EmptyState icon="lock" title="Administrator access required" message="Only the school administrator can assign marks-entry permissions." /></View></ScreenContainer>;
  }

  return <ScreenContainer edges={["top", "bottom", "left", "right"]}><View style={schoolStyles.page}><FlatList
    contentContainerStyle={schoolStyles.listContent}
    data={state.marksPermissions ?? []}
    keyExtractor={(item) => item.id}
    ListHeaderComponent={<View style={styles.header}>
      <AppButton compact icon="arrow-back" label="Back to exams" onPress={() => router.back()} variant="secondary" />
      <SectionTitle title="Marks-entry access" subtitle="Assign a teacher login to one class, subject, and examination term." />
      <PillSelector items={CLASS_OPTIONS} label="Class" onChange={(value) => { setClassNumber(value); setSubjectId(""); }} value={classNumber} />
      <PillSelector items={TERM_OPTIONS} label="Examination" onChange={setTerm} value={term} />
      <PillSelector items={teachers.map((teacher) => ({ label: `${teacher.fullName}${teacher.loginEmail ? ` · ${teacher.loginEmail}` : " · Individual Teacher ID"}`, value: teacher.id }))} label="Teacher" onChange={setTeacherId} value={selectedTeacherId} />
      <PillSelector items={subjects.map((subject) => ({ label: `${subject.name} · ${subject.fullMarks}`, value: subject.id }))} label="Subject" onChange={setSubjectId} value={selectedSubjectId} />
      <AppButton icon="person-add" label="Allow selected teacher to enter marks" onPress={assign} />
      {!teachers.length ? <Text style={styles.hint}>First link a Teacher ID login account or Gmail to a teacher record.</Text> : null}
      {!subjects.length ? <Text style={styles.hint}>Configure subjects for this class in Exam marks first.</Text> : null}
      <Text style={styles.listTitle}>Current assignments</Text>
    </View>}
    ListEmptyComponent={<EmptyState icon="rule" title="No marks permissions" message="Assignments you add above will appear here." />}
    renderItem={({ item }) => {
      const teacher = state.teachers.find((value) => value.id === item.teacherId);
      const subject = state.examSubjects.find((value) => value.id === item.subjectId);
      return <View style={[schoolStyles.card, styles.row]}><View style={styles.copy}><Text style={schoolStyles.itemTitle}>{teacher?.fullName ?? "Removed teacher"}</Text><Text style={schoolStyles.itemSubtitle}>{teacher?.loginEmail ?? "Individual Teacher ID"} · Class {item.classNumber} · {subject?.name ?? "Removed subject"} · {item.term}</Text></View><AppButton compact icon="delete-outline" label="Remove" onPress={() => removeMarksPermission(item.id)} variant="danger" /></View>;
    }}
  /></View></ScreenContainer>;
}

const styles = StyleSheet.create({
  header: { gap: 13, marginBottom: 4 },
  hint: { color: "#9A6700", fontSize: 12, lineHeight: 17 },
  listTitle: { color: "#102A43", fontSize: 18, fontWeight: "800", lineHeight: 23, marginTop: 5 },
  row: { alignItems: "center", flexDirection: "row", gap: 10, padding: 13 },
  copy: { flex: 1 },
});
