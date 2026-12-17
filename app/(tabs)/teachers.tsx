import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, AppModal, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { CLASS_NUMBERS, getClassLabel, type SchoolClass, type Teacher, type TeacherAccessRole } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

const CLASS_OPTIONS = [{ label: "No home class", value: "none" as const }, ...CLASS_NUMBERS.map((classNumber) => ({ label: getClassLabel(classNumber), value: classNumber }))];
const ACCESS_OPTIONS: { label: string; value: TeacherAccessRole }[] = [
  { label: "Viewer", value: "viewer" },
  { label: "Attendance teacher", value: "attendance_teacher" },
  { label: "Class teacher", value: "class_teacher" },
  { label: "Attendance + Class teacher", value: "attendance_class_teacher" },
];

export default function TeachersScreen() {
  const { access, state, isLoading } = useSchoolData();
  const [formVisible, setFormVisible] = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | undefined>();
  const [detailsTeacher, setDetailsTeacher] = useState<Teacher | undefined>();
  const teachers = useMemo(() => [...state.teachers].sort((left, right) => left.fullName.localeCompare(right.fullName)), [state.teachers]);

  return (
    <ScreenContainer>
      <View style={schoolStyles.page}>
        <FlatList
          contentContainerStyle={schoolStyles.listContent}
          data={teachers}
          keyExtractor={(teacher) => teacher.id}
          ListEmptyComponent={!isLoading ? <EmptyState icon="groups" message="Add teachers and mark who can cover a proxy class." title="No teachers yet" /> : null}
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={schoolStyles.rowBetween}>
                <View style={styles.headerCopy}>
                  <Text style={schoolStyles.pageTitle}>Teachers</Text>
                  <Text style={schoolStyles.pageSubtitle}>Maintain your staff and cover availability.</Text>
                </View>
                {access.canManageSchool ? <AppButton compact icon="person-add" label="Add" onPress={() => { setSelectedTeacher(undefined); setFormVisible(true); }} /> : null}
              </View>
              <View style={styles.infoBox}>
                <MaterialIcons color="#1D4ED8" name="info-outline" size={20} />
                <Text style={styles.infoText}>Only teachers marked available appear as a proxy cover option.</Text>
              </View>
            </View>
          }
          renderItem={({ item }) => <TeacherRow onPress={() => { if (access.canManageSchool) { setSelectedTeacher(item); setFormVisible(true); } else { setDetailsTeacher(item); } }} teacher={item} />}
          showsVerticalScrollIndicator={false}
        />
      </View>
      <TeacherForm onClose={() => setFormVisible(false)} teacher={selectedTeacher} visible={formVisible} />
      <AppModal onClose={() => setDetailsTeacher(undefined)} title="Teacher details" visible={Boolean(detailsTeacher)}>
        <View style={schoolStyles.formContent}>
          <View style={styles.detailBlock}>
            <Text style={styles.detailName}>{detailsTeacher?.fullName ?? ""}</Text>
            <Text style={styles.detailLine}>Subject / role: {detailsTeacher?.subject ?? "Not specified"}</Text>
            <Text style={styles.detailLine}>Home class: {detailsTeacher?.homeClass ? getClassLabel(detailsTeacher.homeClass) : "Not specified"}</Text>
            <Text style={styles.detailLine}>Proxy availability: {detailsTeacher?.isAvailable ? "Available" : "Unavailable"}</Text>
          </View>
          <AppButton label="Close" onPress={() => setDetailsTeacher(undefined)} variant="outline" />
        </View>
      </AppModal>
    </ScreenContainer>
  );
}

function TeacherRow({ teacher, onPress }: { teacher: Teacher; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [schoolStyles.card, styles.teacherRow, pressed && styles.rowPressed]}>
      <View style={styles.avatar}><Text style={styles.avatarText}>{teacher.fullName.slice(0, 1).toUpperCase()}</Text></View>
      <View style={styles.teacherCopy}>
        <Text style={schoolStyles.itemTitle}>{teacher.fullName}</Text>
        <Text style={schoolStyles.itemSubtitle}>{teacher.subject}{teacher.homeClass ? ` · ${getClassLabel(teacher.homeClass)}` : ""}</Text>
        {teacher.loginEmail ? <Text numberOfLines={1} style={styles.loginEmail}>{teacher.loginEmail} · {teacher.accessRole === "attendance_teacher" ? "Attendance teacher" : teacher.accessRole === "class_teacher" ? "Class teacher" : teacher.accessRole === "attendance_class_teacher" ? "Attendance + Class teacher" : "Viewer"}</Text> : null}
      </View>
      <View style={[schoolStyles.tag, teacher.isAvailable ? schoolStyles.greenTag : schoolStyles.redTag]}>
        <Text style={[schoolStyles.tagText, teacher.isAvailable ? schoolStyles.greenTagText : schoolStyles.redTagText]}>{teacher.isAvailable ? "Available" : "Unavailable"}</Text>
      </View>
      <MaterialIcons color="#8290A5" name="chevron-right" size={22} />
    </Pressable>
  );
}

function TeacherForm({ teacher, visible, onClose }: { teacher?: Teacher; visible: boolean; onClose: () => void }) {
  const { addTeacher, assignTeacherAccess, deleteTeacher, removeTeacherAccess, updateTeacher } = useSchoolData();
  const [fullName, setFullName] = useState("");
  const [subject, setSubject] = useState("");
  const [homeClass, setHomeClass] = useState<SchoolClass | "none">("none");
  const [isAvailable, setIsAvailable] = useState(true);
  const [notes, setNotes] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [accessRole, setAccessRole] = useState<TeacherAccessRole>("viewer");

  useEffect(() => {
    setFullName(teacher?.fullName ?? "");
    setSubject(teacher?.subject ?? "");
    setHomeClass(teacher?.homeClass ?? "none");
    setIsAvailable(teacher?.isAvailable ?? true);
    setNotes(teacher?.notes ?? "");
    setLoginEmail(teacher?.loginEmail ?? "");
    setAccessRole(teacher?.accessRole ?? "viewer");
  }, [teacher, visible]);

  const saveTeacher = async () => {
    if (!fullName.trim() || !subject.trim()) {
      Alert.alert("Complete required details", "Enter the teacher name and subject or role before saving.");
      return;
    }
    const normalizedEmail = loginEmail.trim().toLowerCase();
    if (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      Alert.alert("Use a valid Gmail", "Enter the teacher's Gmail address or leave this field empty.");
      return;
    }
    const input = { fullName: fullName.trim(), subject: subject.trim(), homeClass: homeClass === "none" ? undefined : homeClass, isAvailable, notes: notes.trim() || undefined, loginEmail: normalizedEmail || undefined, accessRole: normalizedEmail ? accessRole : undefined };
    const savedTeacher = teacher ? updateTeacher(teacher.id, input) : addTeacher(input);
    if (teacher?.loginEmail && teacher.loginEmail !== normalizedEmail) {
      try {
        await removeTeacherAccess(teacher.loginEmail);
      } catch {
        Alert.alert("Teacher saved locally", "The old Gmail access could not be revoked from the shared school workspace. Sign in as administrator and try saving again.");
      }
    }
    if (normalizedEmail) {
      try {
        await assignTeacherAccess(savedTeacher);
      } catch {
        Alert.alert("Teacher saved locally", "The Gmail role could not be assigned to the school workspace. Sign in as the administrator, then try saving this teacher again.");
      }
    }
    onClose();
  };

  const removeTeacher = () => {
    if (!teacher) return;
    Alert.alert("Remove teacher?", "Any proxy records that use this teacher will also be removed from this device.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { deleteTeacher(teacher.id); if (teacher.loginEmail) void removeTeacherAccess(teacher.loginEmail); onClose(); } },
    ]);
  };

  return (
    <AppModal onClose={onClose} title={teacher ? "Edit teacher" : "Add teacher"} visible={visible}>
      <ScrollView contentContainerStyle={schoolStyles.formContent} keyboardShouldPersistTaps="handled" style={schoolStyles.formScroll}>
        <Field label="Teacher name" onChangeText={setFullName} placeholder="Full name" value={fullName} />
        <Field label="Subject or role" onChangeText={setSubject} placeholder="e.g. Mathematics" value={subject} />
        <PillSelector items={CLASS_OPTIONS} label="Home class (optional)" onChange={setHomeClass} value={homeClass} />
        <View style={styles.accessBox}>
          <Text style={styles.accessTitle}>Teacher login access</Text>
          <Text style={styles.accessText}>Viewers can only read. Attendance teachers may save first-period attendance. Class teachers may edit student details only in their home class. To connect the built-in Teacher login, enter <Text style={styles.accessEmphasis}>teacher@school.local</Text> here, choose a role, and save.</Text>
          <Field autoCapitalize="none" label="Teacher login email (optional)" onChangeText={setLoginEmail} placeholder="teacher@gmail.com or teacher@school.local" value={loginEmail} />
          {loginEmail.trim() ? <PillSelector items={ACCESS_OPTIONS} label="School role" onChange={setAccessRole} value={accessRole} /> : null}
        </View>
        <View style={styles.availabilityBlock}>
          <View style={styles.availabilityCopy}>
            <Text style={styles.availabilityTitle}>Available for proxy classes</Text>
            <Text style={styles.availabilityText}>Include this teacher when arranging cover.</Text>
          </View>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: isAvailable }} onPress={() => setIsAvailable((current) => !current)} style={[styles.switchTrack, isAvailable && styles.switchTrackOn]}>
            <View style={[styles.switchThumb, isAvailable && styles.switchThumbOn]} />
          </Pressable>
        </View>
        <Field label="Notes (optional)" multiline onChangeText={setNotes} placeholder="Timetable or availability note" value={notes} />
        <View style={schoolStyles.formActions}>
          <AppButton icon="save" label={teacher ? "Save changes" : "Add teacher"} onPress={saveTeacher} />
          {teacher ? <AppButton label="Remove teacher" onPress={removeTeacher} variant="danger" /> : null}
        </View>
      </ScrollView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  header: { gap: 14, marginBottom: 2 },
  headerCopy: { flex: 1, paddingRight: 8 },
  infoBox: { flexDirection: "row", gap: 10, borderRadius: 14, padding: 13, backgroundColor: "#E7EFFD", alignItems: "flex-start" },
  infoText: { flex: 1, color: "#1E3A8A", fontSize: 13, lineHeight: 18, fontWeight: "600" },
  teacherRow: { minHeight: 77, flexDirection: "row", alignItems: "center", gap: 10 },
  detailBlock: { backgroundColor: "#F1F5FF", borderColor: "#D7E3FC", borderRadius: 14, borderWidth: 1, gap: 9, padding: 15 },
  detailName: { color: "#102A43", fontSize: 18, fontWeight: "800" },
  detailLine: { color: "#334E68", fontSize: 14, lineHeight: 20 },
  rowPressed: { opacity: 0.7 },
  avatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#4338CA", fontSize: 17, fontWeight: "800" },
  teacherCopy: { flex: 1 },
  loginEmail: { color: "#486581", fontSize: 11, lineHeight: 15, marginTop: 3 },
  availabilityBlock: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16, padding: 14, borderRadius: 14, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#D9E2EF" },
  availabilityCopy: { flex: 1 },
  availabilityTitle: { color: "#102A43", fontSize: 14, lineHeight: 19, fontWeight: "800" },
  availabilityText: { color: "#62738C", fontSize: 12, lineHeight: 16, marginTop: 2 },
  accessBox: { backgroundColor: "#F1F5FF", borderColor: "#D7E3FC", borderRadius: 14, borderWidth: 1, gap: 10, padding: 13 },
  accessTitle: { color: "#1E3A8A", fontSize: 14, fontWeight: "800" },
  accessText: { color: "#334E68", fontSize: 12, lineHeight: 17 },
  accessEmphasis: { color: "#1D4ED8", fontWeight: "800" },
  switchTrack: { width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: "#C9D5E8", justifyContent: "center" },
  switchTrackOn: { backgroundColor: "#15803D" },
  switchThumb: { width: 24, height: 24, borderRadius: 12, backgroundColor: "#FFFFFF", shadowColor: "#102A43", shadowOpacity: 0.16, shadowRadius: 3, elevation: 2 },
  switchThumbOn: { alignSelf: "flex-end" },
});
