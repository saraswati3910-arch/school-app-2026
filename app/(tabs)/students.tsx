import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, AppModal, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { CLASS_NUMBERS, getClassLabel, type SchoolClass, type Student } from "@/lib/school-data";
import { findPotentialStudentDuplicates } from "@/lib/school-operations";
import { useSchoolData } from "@/lib/school-store";
import { exportClassStudentDetailsExcel, exportConsolidatedStudentDetailsExcel } from "@/lib/student-export";
import { pickStudentWorkbook, studentImportKey } from "@/lib/student-import";

const CLASS_OPTIONS = [{ label: "All", value: "all" as const }, ...CLASS_NUMBERS.map((classNumber) => ({ label: getClassLabel(classNumber), value: classNumber }))];
const CLASS_FORM_OPTIONS = CLASS_NUMBERS.map((classNumber) => ({ label: getClassLabel(classNumber), value: classNumber }));

export default function StudentsScreen() {
  const router = useRouter();
  const { access, schoolIdentity, state, isLoading, addStudent, updateStudent, bulkUpdateStudents } = useSchoolData();
  const canManageHomeClass = Boolean(access.homeClass && (access.role === "class_teacher" || access.role === "attendance_class_teacher") && access.canEditStudentDetails(access.homeClass));
  const canAddStudents = access.canManageSchool || canManageHomeClass;
  const isHomeClassTeacher = access.role === "class_teacher" || access.role === "attendance_class_teacher";
  // All teachers can browse every class. Edit actions are independently
  // enabled only for their assigned home class.
  const classOptions = CLASS_OPTIONS;
  const [classFilter, setClassFilter] = useState<SchoolClass | "all">("all");
  const [query, setQuery] = useState("");
  const [formVisible, setFormVisible] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | undefined>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkEditVisible, setBulkEditVisible] = useState(false);

  const filteredStudents = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return state.students
      .filter((student) => student.isActive !== false)
      .filter((student) => classFilter === "all" || student.classNumber === classFilter)
      .filter((student) => !normalizedQuery || `${student.fullName} ${access.sharedGuest ? "" : `${student.guardianName} ${student.guardianPhone}`}`.toLowerCase().includes(normalizedQuery))
      .sort((left, right) => left.fullName.localeCompare(right.fullName));
  }, [access.sharedGuest, classFilter, query, state.students]);

  const editableStudents = filteredStudents.filter((student) => access.canEditStudentDetails(student.classNumber));
  const selectionMode = editableStudents.length > 0 && selectedIds.length > 0;
  const toggleStudent = (id: string) => setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const selectVisible = () => setSelectedIds((current) => current.length === editableStudents.length ? [] : editableStudents.map((student) => student.id));

  const exportSelectedClass = async () => {
    if (!access.canManageSchool) return;
    if (classFilter === "all") {
      Alert.alert("Choose one class", "Select one class before downloading its student details Excel file.");
      return;
    }
    const classStudents = state.students.filter((student) => student.classNumber === classFilter);
    try {
      await exportClassStudentDetailsExcel({
        schoolName: schoolIdentity.name,
        schoolAddress: schoolIdentity.address,
        classNumber: classFilter,
        students: classStudents,
      });
    } catch (error) {
      Alert.alert("Excel download could not start", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const exportAllClasses = async () => {
    if (!access.canManageSchool) return;
    try {
      await exportConsolidatedStudentDetailsExcel({ schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, students: state.students });
    } catch (error) {
      Alert.alert("Excel download could not start", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const openNew = () => {
    if (!canAddStudents) return;
    setSelectedStudent(undefined);
    setFormVisible(true);
  };

  const importStudents = async () => {
    if (!access.canManageSchool) return;
    try {
      const rows = await pickStudentWorkbook(classFilter === "all" ? undefined : classFilter);
      if (!rows) return;
      if (!rows.length) {
        Alert.alert("No valid student rows", "The selected workbook has no student names or valid class numbers. Use a class-wise template or the Classes 1–10 workbook with its separate class sheets.");
        return;
      }
      const mismatchedClass = classFilter !== "all" ? rows.find((row) => row.classNumber !== classFilter) : undefined;
      if (mismatchedClass) {
        Alert.alert("Wrong class workbook", `You selected ${getClassLabel(classFilter === "all" ? mismatchedClass.classNumber : classFilter)} but the workbook also contains ${getClassLabel(mismatchedClass.classNumber)}. Choose All for a consolidated workbook or select the matching class.`);
        return;
      }
      const invalidRowIndex = rows.findIndex((row) =>
        !row.fullName.trim() ||
        !row.dateOfBirth.trim() ||
        !/^\d{4}-\\d{2}-\\d{2}$/.test(row.dateOfBirth.trim()) ||
        !row.parentNames.trim() ||
        !row.guardianName.trim() ||
        !row.guardianPhone.trim()
      );
      if (invalidRowIndex >= 0) {
        Alert.alert("Excel details incomplete", `Excel data row ${invalidRowIndex + 1} मा विद्यार्थीको नाम, जन्ममिति (YYYY-MM-DD), अभिभावकको नाम, Guardian र फोन अनिवार्य छन्। कुनै पनि विद्यार्थी Import हुनुअघि Excel सच्याउनुहोस्।`);
        return;
      }
      let added = 0;
      let updated = 0;
      const knownStudents = new Map(state.students.map((student) => [studentImportKey(student), student] as const));
      for (const row of rows) {
        const key = studentImportKey(row);
        const existing = knownStudents.get(key);
        if (existing) {
          updateStudent(existing.id, row);
          updated += 1;
        } else {
          await addStudent(row);
          added += 1;
          // Prevent duplicate inserts when the same student occurs twice in one workbook.
          knownStudents.set(key, { ...row, id: `import-pending-${added}`, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
        }
      }
      Alert.alert("Student import complete", `${added} added and ${updated} updated. Existing records were matched by student name and class.`);
    } catch (error) {
      Alert.alert("Student import failed", error instanceof Error ? error.message : "Use the exported student Excel format and try again.");
    }
  };

  return (
    <ScreenContainer>
      <View style={schoolStyles.page}>
        <FlatList
          contentContainerStyle={schoolStyles.listContent}
          data={filteredStudents}
          keyExtractor={(student) => student.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            !isLoading ? (
              <EmptyState
                icon="groups"
                message={state.students.length === 0 ? "Add your first learner to start the school register." : "Try a different class or search term."}
                title={state.students.length === 0 ? "No students yet" : "No matching students"}
              />
            ) : null
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={schoolStyles.rowBetween}>
                <View style={styles.headerCopy}>
                  <Text style={schoolStyles.pageTitle}>Students</Text>
                  <Text style={schoolStyles.pageSubtitle}>{isHomeClassTeacher ? "All student details for classes 1–10. Editing is limited to your Home Class." : "Student details for classes 1–10."}</Text>
                </View>
                {canAddStudents ? <View style={styles.headerActions}><AppButton compact icon="person-add" label="Add" onPress={openNew} />{access.canManageSchool ? <AppButton compact icon="upload-file" label="Import Excel" onPress={() => { void importStudents(); }} variant="outline" /> : null}</View> : null}
              </View>
              <View style={styles.searchBox}>
                <MaterialIcons color="#62738C" name="search" size={20} />
                <TextInput
                  accessibilityLabel="Search students"
                  autoCapitalize="words"
                  onChangeText={setQuery}
                  placeholder="Search name or guardian"
                  placeholderTextColor="#8290A5"
                  style={styles.searchInput}
                  value={query}
                />
              </View>
              {isHomeClassTeacher && !access.homeClass ? <View style={styles.accessNotice}><Text style={styles.accessNoticeTitle}>Home Class not assigned</Text><Text style={styles.accessNoticeText}>You can view the full student register. Ask the administrator to assign a Home Class before adding or editing student details.</Text></View> : null}
              <PillSelector items={classOptions} label="Class" onChange={(value) => { setClassFilter(value); setSelectedIds([]); }} value={classFilter} />
              {editableStudents.length > 0 ? <View style={styles.bulkBar}><Text style={styles.bulkHint}>{selectionMode ? `${selectedIds.length} selected` : access.role === "class_teacher" || access.role === "attendance_class_teacher" ? `Edit ${access.teacherName ?? "your"} home-class details` : "Bulk edit missing details"}</Text><View style={styles.bulkActions}><AppButton compact icon={selectionMode ? "edit" : "check-box"} label={selectionMode ? "Edit selected" : "Select students"} onPress={() => selectionMode ? setBulkEditVisible(true) : setSelectedIds([editableStudents[0]!.id])} variant="secondary" />{editableStudents.length > 0 ? <AppButton compact label={selectedIds.length === editableStudents.length ? "Clear" : "Select editable"} onPress={selectVisible} variant="outline" /> : null}</View></View> : null}
              {access.canManageSchool ? <AppButton disabled={classFilter === "all" || isLoading} icon="file-download" label={classFilter === "all" ? "Choose a class for Excel template" : `Download ${getClassLabel(classFilter)} Excel template`} onPress={() => void exportSelectedClass()} variant="secondary" /> : null}
              {access.canManageSchool ? <AppButton disabled={isLoading} icon="file-download" label="Download all classes Excel template" onPress={() => void exportAllClasses()} variant="secondary" /> : null}
              {access.canManageSchool && classFilter === "all" ? <Text style={styles.exportHint}>Choose one class to download its student list/template. Fill the Excel rows and import it back.</Text> : null}
              <Text style={styles.resultText}>{isLoading ? "Loading register…" : `${filteredStudents.length} student${filteredStudents.length === 1 ? "" : "s"} shown`}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <StudentRow
              student={item}
              hidePrivateDetails={access.sharedGuest}
              onEdit={() => {
                if (access.canEditStudentDetails(item.classNumber)) {
                  setSelectedStudent(item);
                  setFormVisible(true);
                }
              }}
              onPress={() => { if (!access.sharedGuest) router.push(`/student-ledger?studentId=${item.id}` as never); }}
              editable={access.canEditStudentDetails(item.classNumber)}
              selectable={selectionMode}
              selected={selectedIds.includes(item.id)}
              onToggle={() => toggleStudent(item.id)}
            />
          )}
          showsVerticalScrollIndicator={false}
        />
      </View>
      <StudentForm onClose={() => setFormVisible(false)} student={selectedStudent} visible={formVisible} />
      <BulkStudentEditModal ids={selectedIds} onClose={() => setBulkEditVisible(false)} onSaved={() => { setSelectedIds([]); setBulkEditVisible(false); }} updateStudents={bulkUpdateStudents} visible={bulkEditVisible} />
    </ScreenContainer>
  );
}

function StudentRow({ student, onPress, onEdit, editable, hidePrivateDetails, selectable = false, selected = false, onToggle }: { student: Student; onPress: () => void; onEdit: () => void; editable: boolean; hidePrivateDetails: boolean; selectable?: boolean; selected?: boolean; onToggle?: () => void }) {
  return (
    <Pressable onPress={selectable ? onToggle : onPress} style={({ pressed }) => [schoolStyles.card, styles.studentRow, selected && styles.selectedRow, pressed && styles.rowPressed]}>
      {selectable ? <View style={[styles.checkBox, selected && styles.checkBoxSelected]}>{selected ? <MaterialIcons color="#FFFFFF" name="check" size={16} /> : null}</View> : null}
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{student.fullName.slice(0, 1).toUpperCase()}</Text>
      </View>
      <View style={styles.studentCopy}>
        <Text style={schoolStyles.itemTitle}>{student.fullName}</Text>
        {!hidePrivateDetails ? <Text style={schoolStyles.itemSubtitle}>Parents: {student.parentNames || "Not added"}</Text> : <Text style={schoolStyles.itemSubtitle}>Student name and class only</Text>}
        {!hidePrivateDetails ? <Text style={styles.secondaryDetail}>Guardian: {student.guardianName || "Not added"} · {student.guardianPhone || "No phone"}</Text> : null}
        {!hidePrivateDetails ? <Text style={styles.secondaryDetail}>DOB: {student.dateOfBirth || "Not added"} · Address: {student.address || "Not added"}</Text> : null}
        {!hidePrivateDetails && student.notes ? <Text style={styles.secondaryDetail}>Notes: {student.notes}</Text> : null}
      </View>
      <View style={[schoolStyles.tag, schoolStyles.blueTag]}><Text style={[schoolStyles.tagText, schoolStyles.blueTagText]}>{getClassLabel(student.classNumber)}</Text></View>
      {editable ? <Pressable accessibilityLabel={`Edit ${student.fullName}`} hitSlop={8} onPress={onEdit} style={({ pressed }) => [styles.editButton, pressed && styles.rowPressed]}>
        <MaterialIcons color="#1D4ED8" name="edit" size={18} />
      </Pressable> : null}
      <MaterialIcons color="#8290A5" name="chevron-right" size={22} />
    </Pressable>
  );
}

function BulkStudentEditModal({ ids, visible, onClose, onSaved, updateStudents }: { ids: string[]; visible: boolean; onClose: () => void; onSaved: () => void; updateStudents: (ids: string[], patch: Partial<Pick<Student, "dateOfBirth" | "parentNames" | "guardianName" | "guardianPhone" | "address" | "notes">>) => void }) {
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [parentNames, setParentNames] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (visible) { setDateOfBirth(""); setParentNames(""); setGuardianName(""); setGuardianPhone(""); setAddress(""); setNotes(""); }
  }, [visible]);

  const save = () => {
    const patch = Object.fromEntries(Object.entries({ dateOfBirth, parentNames, guardianName, guardianPhone, address, notes }).filter(([, value]) => value.trim())) as Partial<Pick<Student, "dateOfBirth" | "parentNames" | "guardianName" | "guardianPhone" | "address" | "notes">>;
    if (!Object.keys(patch).length) { Alert.alert("Nothing to update", "Fill at least one field. Empty fields are left unchanged."); return; }
    if (patch.dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(patch.dateOfBirth)) { Alert.alert("Use a valid B.S. date", "Enter date of birth as YYYY-MM-DD."); return; }
    updateStudents(ids, patch);
    Alert.alert("Bulk update complete", `${ids.length} student${ids.length === 1 ? "" : "s"} updated. Empty fields were left unchanged.`);
    onSaved();
  };

  return <AppModal onClose={onClose} title={`Bulk edit ${ids.length} student${ids.length === 1 ? "" : "s"}`} visible={visible}>
    <ScrollView contentContainerStyle={schoolStyles.formContent} keyboardShouldPersistTaps="handled" style={schoolStyles.formScroll}>
      <View style={styles.bulkInfo}><MaterialIcons color="#1D4ED8" name="info-outline" size={20} /><Text style={styles.bulkInfoText}>Only fields you fill will change. Existing values in blank fields remain untouched.</Text></View>
      <Field label="Date of birth (B.S.)" onChangeText={setDateOfBirth} placeholder="YYYY-MM-DD" value={dateOfBirth} />
      <Field label="Parent names" onChangeText={setParentNames} placeholder="Names of parent(s)" value={parentNames} />
      <Field label="Guardian name" onChangeText={setGuardianName} placeholder="Primary guardian" value={guardianName} />
      <Field keyboardType="phone-pad" label="Guardian phone number" onChangeText={setGuardianPhone} placeholder="Phone number" value={guardianPhone} />
      <Field label="Address" onChangeText={setAddress} placeholder="Home address" value={address} />
      <Field label="Notes" multiline onChangeText={setNotes} placeholder="Optional note" value={notes} />
      <View style={schoolStyles.formActions}><AppButton icon="save" label="Update selected students" onPress={save} /></View>
    </ScrollView>
  </AppModal>;
}

function StudentForm({ student, visible, onClose }: { student?: Student; visible: boolean; onClose: () => void }) {
  const { access, addStudent, deleteStudent, state, updateStudent } = useSchoolData();
  const isClassTeacher = access.role === "class_teacher" || access.role === "attendance_class_teacher";
  const classTeacherEdit = Boolean(isClassTeacher && access.homeClass && access.canEditStudentDetails(access.homeClass) && (!student || student.classNumber === access.homeClass));
  const [fullName, setFullName] = useState("");
  const [classNumber, setClassNumber] = useState<SchoolClass>(1);
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [parentNames, setParentNames] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    setFullName(student?.fullName ?? "");
    setClassNumber(student?.classNumber ?? access.homeClass ?? 1);
    setDateOfBirth(student?.dateOfBirth ?? "");
    setParentNames(student?.parentNames ?? "");
    setGuardianName(student?.guardianName ?? "");
    setGuardianPhone(student?.guardianPhone ?? "");
    setAddress(student?.address ?? "");
    setNotes(student?.notes ?? "");
  }, [access.homeClass, student, visible]);

  const saveStudent = () => {
    if (!fullName.trim() || !dateOfBirth.trim() || !parentNames.trim() || !guardianName.trim() || !guardianPhone.trim()) {
      Alert.alert("Complete required details", "Enter the student, date of birth, parent, guardian, and guardian phone details before saving.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth.trim())) {
      Alert.alert("Use a valid date of birth", "Enter the date of birth in YYYY-MM-DD format.");
      return;
    }
    const input = { fullName: fullName.trim(), classNumber, dateOfBirth: dateOfBirth.trim(), parentNames: parentNames.trim(), guardianName: guardianName.trim(), guardianPhone: guardianPhone.trim(), address: address.trim() || undefined, notes: notes.trim() || undefined };
    const save = () => {
      void (async () => {
        try {
          if (student) updateStudent(student.id, input);
          else await addStudent(input);
          onClose();
        } catch (error) {
          Alert.alert("Student could not be saved", error instanceof Error ? error.message : "Please try again.");
        }
      })();
    };
    const possibleDuplicates = findPotentialStudentDuplicates(state.students, input, student?.id);
    if (possibleDuplicates.length) {
      Alert.alert(
        "Possible duplicate student",
        `This matches ${possibleDuplicates.map((item) => item.fullName).join(", ")} in ${getClassLabel(classNumber)} by name/date of birth or guardian phone. Save only if this is a different student.`,
        [{ text: "Review", style: "cancel" }, { text: "Save anyway", onPress: save }],
      );
      return;
    }
    save();
  };

  const removeStudent = () => {
    if (!student) return;
    Alert.alert("Remove student from active register?", `${student.fullName} will be archived and hidden from current attendance and exam lists. Historical marks and attendance records will be preserved.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Archive", style: "destructive", onPress: () => { void deleteStudent(student.id).then(onClose).catch((error) => Alert.alert("Could not remove student", error instanceof Error ? error.message : "Please try again.")); } },
    ]);
  };

  return (
    <AppModal onClose={onClose} title={student ? "Edit student" : "Add student"} visible={visible}>
      <ScrollView contentContainerStyle={schoolStyles.formContent} keyboardShouldPersistTaps="handled" style={schoolStyles.formScroll}>
        <Field label="Student name" onChangeText={setFullName} placeholder="Full name" value={fullName} />
        {classTeacherEdit ? <Text style={styles.lockedClass}>Assigned home class: {getClassLabel(access.homeClass ?? classNumber)}</Text> : <PillSelector items={CLASS_FORM_OPTIONS} label="Class" onChange={setClassNumber} value={classNumber} />}
        <Field autoCapitalize="none" label="Date of birth (B.S.)" onChangeText={setDateOfBirth} placeholder="YYYY-MM-DD (B.S.)" value={dateOfBirth} />
        <Field label="Parent names" onChangeText={setParentNames} placeholder="Names of parent(s)" value={parentNames} />
        <Field label="Guardian name" onChangeText={setGuardianName} placeholder="Primary guardian" value={guardianName} />
        <Field keyboardType="phone-pad" label="Guardian phone number" onChangeText={setGuardianPhone} placeholder="Phone number" value={guardianPhone} />
        <Field label="Address (optional)" onChangeText={setAddress} placeholder="Home address" value={address} />
        <Field label="Notes (optional)" multiline onChangeText={setNotes} placeholder="Medical or contact note" value={notes} />
        <View style={schoolStyles.formActions}>
          <AppButton icon="save" label={student ? "Save changes" : "Add student"} onPress={saveStudent} />
          {student && (access.canManageSchool || classTeacherEdit) ? <AppButton label="Remove student" onPress={removeStudent} variant="danger" /> : null}
        </View>
      </ScrollView>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  header: { gap: 14, marginBottom: 2 },
  headerCopy: { flex: 1, paddingRight: 8 },
  headerActions: { alignItems: "flex-end", gap: 6 },
  bulkBar: { alignItems: "center", backgroundColor: "#F3F7FC", borderColor: "#D9E2EF", borderRadius: 13, borderWidth: 1, flexDirection: "row", gap: 10, justifyContent: "space-between", padding: 10 },
  bulkHint: { color: "#334E68", flex: 1, fontSize: 12, fontWeight: "800" },
  bulkActions: { alignItems: "flex-end", flexDirection: "row", gap: 7 },
  searchBox: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 13, borderRadius: 13, borderWidth: 1, borderColor: "#D9E2EF", backgroundColor: "#FFFFFF" },
  searchInput: { flex: 1, color: "#102A43", fontSize: 15, paddingVertical: 9 },
  resultText: { color: "#62738C", fontSize: 12, lineHeight: 16, fontWeight: "700" },
  exportHint: { color: "#486581", fontSize: 12, lineHeight: 16, marginTop: -6 },
  studentRow: { minHeight: 76, flexDirection: "row", alignItems: "center", gap: 11 },
  selectedRow: { borderColor: "#8DB5F2", borderWidth: 1.5 },
  checkBox: { alignItems: "center", borderColor: "#B7C7DD", borderRadius: 6, borderWidth: 2, height: 22, justifyContent: "center", width: 22 },
  checkBoxSelected: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  rowPressed: { opacity: 0.7 },
  avatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#E7EFFD", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#1D4ED8", fontSize: 17, fontWeight: "800" },
  studentCopy: { flex: 1 },
  secondaryDetail: { color: "#8290A5", fontSize: 12, lineHeight: 16, marginTop: 1 },
  editButton: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 16, height: 32, justifyContent: "center", width: 32 },
  bulkInfo: { alignItems: "flex-start", backgroundColor: "#E7EFFD", borderRadius: 13, flexDirection: "row", gap: 9, padding: 12 },
  bulkInfoText: { color: "#274C77", flex: 1, fontSize: 12, lineHeight: 17 },
  lockedClass: { backgroundColor: "#EEF2FF", borderColor: "#C7D2FE", borderRadius: 10, borderWidth: 1, color: "#3730A3", fontSize: 13, fontWeight: "800", padding: 11 },
  accessNotice: { backgroundColor: "#FFF7E6", borderColor: "#F6D79B", borderRadius: 14, borderWidth: 1, gap: 4, padding: 12 },
  accessNoticeTitle: { color: "#7A4A00", fontSize: 13, fontWeight: "800" },
  accessNoticeText: { color: "#7A4A00", fontSize: 12, lineHeight: 17 },
});
