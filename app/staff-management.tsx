import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { ASSESSMENT_AREAS_1_3, ASSESSMENT_AREAS_4_5, CLASS_NUMBERS, EXAM_TERMS, getClassLabel, type ExamTerm, type SchoolClass } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

const TEACHER_ROLE_OPTIONS = [
  { label: "Viewer", value: "viewer" as const },
  { label: "Attendance teacher", value: "attendance_teacher" as const },
  { label: "Class teacher", value: "class_teacher" as const },
  { label: "Attendance + Class teacher", value: "attendance_class_teacher" as const },
  { label: "Principal", value: "principal" as const },
];
const ROLE_OPTIONS = [...TEACHER_ROLE_OPTIONS, { label: "Accountant", value: "accountant" as const }];
type StaffRole = (typeof TEACHER_ROLE_OPTIONS)[number]["value"];
type WorkspaceStaffRole = (typeof ROLE_OPTIONS)[number]["value"];

export default function StaffManagementScreen() {
  const router = useRouter();
  const { access, state, assignMarksPermissionsBulk, removeMarksPermission, assignAssessmentPermissionsBulk, removeAssessmentPermission } = useSchoolData();
  const utils = trpc.useUtils();
  const membersQuery = trpc.schoolAccess.members.useQuery(undefined, { enabled: access.isAdministrator, retry: false });
  const loginAccountsQuery = trpc.schoolAccess.loginAccounts.useQuery(undefined, { enabled: access.isAdministrator, retry: false });
  const createLoginAccount = trpc.schoolAccess.createLoginAccount.useMutation({ onSuccess: () => void utils.schoolAccess.loginAccounts.invalidate() });
  const updateLoginAccount = trpc.schoolAccess.updateLoginAccount.useMutation({ onSuccess: () => { void utils.schoolAccess.loginAccounts.invalidate(); void utils.schoolAccess.members.invalidate(); } });
  const setLoginAccountActive = trpc.schoolAccess.setLoginAccountActive.useMutation({ onSuccess: () => void utils.schoolAccess.loginAccounts.invalidate() });
  const [accountRole, setAccountRole] = useState<"teacher" | "guardian">("teacher");
  const [accountListRole, setAccountListRole] = useState<"teacher" | "guardian">("teacher");
  const [accountName, setAccountName] = useState("");
  const [accountUsername, setAccountUsername] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountTeacherId, setAccountTeacherId] = useState("");
  const [accountStudentId, setAccountStudentId] = useState("");
  const [accountTeacherAccessRole, setAccountTeacherAccessRole] = useState<StaffRole>("viewer");
  const [editingAccountId, setEditingAccountId] = useState<number | null>(null);
  const [editingUsername, setEditingUsername] = useState("");
  const [editingPassword, setEditingPassword] = useState("");
  const [editingAccountAccessRole, setEditingAccountAccessRole] = useState<StaffRole>("viewer");
  const assign = trpc.schoolAccess.assignTeacher.useMutation({ onSuccess: () => void utils.schoolAccess.members.invalidate() });
  const remove = trpc.schoolAccess.removeTeacher.useMutation({ onSuccess: () => void utils.schoolAccess.members.invalidate() });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<WorkspaceStaffRole>("viewer");
  const [teacherId, setTeacherId] = useState("");
  const [marksTeacherId, setMarksTeacherId] = useState("");
  const [selectedClassNumbers, setSelectedClassNumbers] = useState<SchoolClass[]>([CLASS_NUMBERS[0]]);
  const [marksTerm, setMarksTerm] = useState<ExamTerm>(EXAM_TERMS[0]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);
  const [assessmentTeacherId, setAssessmentTeacherId] = useState("");
  const [assessmentClasses, setAssessmentClasses] = useState<SchoolClass[]>([1]);
  const [assessmentTerm, setAssessmentTerm] = useState<ExamTerm>(EXAM_TERMS[0]);
  const [selectedAssessmentSubjects, setSelectedAssessmentSubjects] = useState<string[]>([]);

  const teacherOptions = state.teachers
    .filter((teacher) => Boolean(teacher.loginEmail))
    .map((teacher) => ({ label: `${teacher.fullName} · ${getClassLabel(teacher.homeClass ?? 1)}`, value: teacher.id }));
  const members = membersQuery.data ?? [];
  const loginAccounts = loginAccountsQuery.data ?? [];
  const loginTeacherOptions = state.teachers.slice().sort((a, b) => a.fullName.localeCompare(b.fullName)).map((teacher) => ({ label: teacher.fullName, value: teacher.id }));
  const loginStudentOptions = state.students.filter((student) => student.isActive !== false).slice().sort((a, b) => a.fullName.localeCompare(b.fullName)).map((student) => ({ label: `${student.fullName} · ${getClassLabel(student.classNumber)}`, value: student.id }));
  const selectedAccountTeacherId = state.teachers.some((teacher) => teacher.id === accountTeacherId) ? accountTeacherId : state.teachers[0]?.id ?? "";
  const selectedAccountStudentId = state.students.some((student) => student.id === accountStudentId && student.isActive !== false) ? accountStudentId : loginStudentOptions[0]?.value ?? "";
  // Include teachers linked to individual username/password accounts as well
  // as Gmail-linked teachers, so Admin can grant marks and assessment access
  // to either kind of teacher login.
  const activeLoginTeacherIds = useMemo(
    () => new Set(loginAccounts
      .filter((account) => account.accountRole === "teacher" && account.isActive === 1 && Boolean(account.teacherId))
      .map((account) => account.teacherId as string)),
    [loginAccounts],
  );
  const marksTeachers = useMemo(
    () => state.teachers
      .filter((teacher) => Boolean(teacher.loginEmail) || activeLoginTeacherIds.has(teacher.id))
      .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [activeLoginTeacherIds, state.teachers],
  );
  const marksSubjects = useMemo(() => state.examSubjects.filter((subject) => selectedClassNumbers.includes(subject.classNumber)).sort((a, b) => a.classNumber - b.classNumber || a.name.localeCompare(b.name)), [selectedClassNumbers, state.examSubjects]);
  const selectedMarksTeacherId = marksTeachers.some((teacher) => teacher.id === marksTeacherId) ? marksTeacherId : marksTeachers[0]?.id ?? "";
  const selectedMarksSubjectIds = selectedSubjectIds.filter((subjectId) => marksSubjects.some((subject) => subject.id === subjectId));
  const assessmentTeachers = marksTeachers;
  const selectedAssessmentTeacherId = assessmentTeachers.some((teacher) => teacher.id === assessmentTeacherId) ? assessmentTeacherId : assessmentTeachers[0]?.id ?? "";
  const assessmentSubjects: string[] = useMemo(() => Array.from(new Set(assessmentClasses.flatMap((value) => value <= 3 ? ASSESSMENT_AREAS_1_3 : ASSESSMENT_AREAS_4_5))), [assessmentClasses]);
  const selectedAssessmentSubjectValues = selectedAssessmentSubjects.filter((subject) => assessmentSubjects.includes(subject));

  if (!access.isAdministrator) {
    return <ScreenContainer><EmptyState icon="lock" title="Administrator access required" message="Only the active school administrator can manage staff access." /></ScreenContainer>;
  }

  const saveLoginAccount = async () => {
    const username = accountUsername.trim().toLowerCase();
    if (accountName.trim().length < 2 || username.length < 3 || accountPassword.length < 8) {
      Alert.alert("Check account details", "Enter the person’s name, a username of at least 3 characters, and a password of at least 8 characters.");
      return;
    }
    if (!/^[a-z0-9._-]+$/.test(username)) {
      Alert.alert("Invalid username", "Use only English letters, numbers, dots, underscores, or hyphens.");
      return;
    }
    if (accountRole === "teacher" && !selectedAccountTeacherId) {
      Alert.alert("Link a teacher", "Add a teacher record first, then select the teacher profile.");
      return;
    }
    if (accountRole === "guardian" && !selectedAccountStudentId) {
      Alert.alert("Link a student", "Add an active student record first, then select the student.");
      return;
    }
    try {
      await createLoginAccount.mutateAsync({
        username,
        password: accountPassword,
        displayName: accountName.trim(),
        accountRole,
        ...(accountRole === "teacher" ? { teacherId: selectedAccountTeacherId, teacherAccessRole: accountTeacherAccessRole } : { studentId: selectedAccountStudentId }),
      });
      Alert.alert("Account created", `Login account for ${accountName.trim()} is ready. Share the username and password privately with that person.`);
      setAccountName("");
      setAccountUsername("");
      setAccountPassword("");
      setAccountTeacherId("");
      setAccountStudentId("");
      setAccountTeacherAccessRole("viewer");
    } catch (error) {
      Alert.alert("Could not create account", error instanceof Error ? error.message : "Please check the account details and try again.");
    }
  };

  const beginEditLoginAccount = (account: (typeof loginAccounts)[number]) => {
    setEditingAccountId(account.id);
    setEditingUsername(account.username);
    setEditingPassword("");
    setEditingAccountAccessRole(account.teacherAccessRole ?? "viewer");
  };

  const saveLoginAccountChanges = async () => {
    if (!editingAccountId || editingUsername.trim().length < 3 || (editingPassword.length > 0 && editingPassword.length < 8)) {
      Alert.alert("Check login details", "Username must be at least 3 characters. A new password must be at least 8 characters.");
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(editingUsername.trim())) {
      Alert.alert("Invalid username", "Use only English letters, numbers, dots, underscores, or hyphens.");
      return;
    }
    try {
      await updateLoginAccount.mutateAsync({
        id: editingAccountId,
        username: editingUsername.trim().toLowerCase(),
        ...(editingPassword ? { password: editingPassword } : {}),
        ...(loginAccounts.find((account) => account.id === editingAccountId)?.accountRole === "teacher" ? { teacherAccessRole: editingAccountAccessRole } : {}),
      });
      Alert.alert("Login details and permission updated", "The previous session has been signed out. The account must sign in again.");
      setEditingAccountId(null);
      setEditingUsername("");
      setEditingPassword("");
    } catch (error) {
      Alert.alert("Could not update account", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const toggleLoginAccount = (account: (typeof loginAccounts)[number]) => {
    const active = account.isActive !== 1;
    Alert.alert(active ? "Enable this account?" : "Disable this account?", `${account.displayName} will ${active ? "be able to sign in" : "lose access immediately"}.`, [
      { text: "Cancel", style: "cancel" },
      { text: active ? "Enable" : "Disable", style: active ? "default" : "destructive", onPress: () => void setLoginAccountActive.mutateAsync({ id: account.id, active }).catch((error) => Alert.alert("Could not update account", error instanceof Error ? error.message : "Please try again.")) },
    ]);
  };

  const saveMember = async () => {
    if (!email.trim()) {
      Alert.alert("Enter a Gmail address", "Use the staff member’s Google account email.");
      return;
    }
    if ((role === "attendance_teacher" || role === "class_teacher" || role === "attendance_class_teacher") && !teacherId) {
      Alert.alert("Link a teacher", "Select the teacher who should receive this class-scoped access.");
      return;
    }
    try {
      await assign.mutateAsync({ email: email.trim(), role, teacherId: role === "attendance_teacher" || role === "class_teacher" || role === "attendance_class_teacher" ? teacherId : undefined });
      Alert.alert("Access saved", `${email.trim().toLowerCase()} now has ${role === "viewer" ? "viewer" : role === "class_teacher" ? "class teacher" : role === "attendance_class_teacher" ? "attendance + class teacher" : role === "principal" ? "principal" : "attendance teacher"} access in this school.`);
      setEmail(""); setTeacherId(""); setRole("viewer");
    } catch (error) {
      Alert.alert("Could not save access", error instanceof Error ? error.message : "Please check the Gmail and try again.");
    }
  };

  const toggleClass = (classNumber: SchoolClass) => {
    setSelectedClassNumbers((current) => current.includes(classNumber) ? current.filter((value) => value !== classNumber) : [...current, classNumber]);
    setSelectedSubjectIds([]);
  };

  const toggleSubject = (subjectId: string) => {
    setSelectedSubjectIds((current) => current.includes(subjectId) ? current.filter((value) => value !== subjectId) : [...current, subjectId]);
  };

  const assignMarks = () => {
    if (!selectedMarksTeacherId || !selectedClassNumbers.length || !selectedMarksSubjectIds.length) {
      Alert.alert("Choose assignments", "Select a teacher, at least one class, and at least one subject.");
      return;
    }
    const assignments = selectedClassNumbers.flatMap((classNumber) => state.examSubjects.filter((subject) => subject.classNumber === classNumber && selectedMarksSubjectIds.includes(subject.id)).map((subject) => ({ teacherId: selectedMarksTeacherId, classNumber, subjectId: subject.id, term: marksTerm })));
    const count = assignMarksPermissionsBulk(assignments);
    Alert.alert("Bulk marks access assigned", `${count} class-subject-term permission${count === 1 ? "" : "s"} saved for the selected teacher.`);
  };

  const toggleAssessmentClass = (classNumber: SchoolClass) => {
    setAssessmentClasses((current) => current.includes(classNumber) ? current.filter((value) => value !== classNumber) : [...current, classNumber]);
    setSelectedAssessmentSubjects([]);
  };

  const assignAssessment = () => {
    if (!selectedAssessmentTeacherId || !assessmentClasses.length || !selectedAssessmentSubjectValues.length) {
      Alert.alert("Choose assessment access", "Select a teacher, class, and at least one assessment subject.");
      return;
    }
    const count = assignAssessmentPermissionsBulk(assessmentClasses.flatMap((classNumber) => selectedAssessmentSubjectValues.filter((subject) => (classNumber <= 3 ? ASSESSMENT_AREAS_1_3 : ASSESSMENT_AREAS_4_5).includes(subject as never)).map((subject) => ({ teacherId: selectedAssessmentTeacherId, classNumber, subject, term: assessmentTerm }))));
    Alert.alert("Assessment access assigned", `${count} continuous-assessment permission${count === 1 ? "" : "s"} saved.`);
  };

  const removeMember = (memberEmail: string) => {
    Alert.alert("Remove school access?", `Remove ${memberEmail} from this school workspace?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => void remove.mutateAsync({ email: memberEmail }).catch((error) => Alert.alert("Could not remove access", error instanceof Error ? error.message : "Please try again.")) },
    ]);
  };

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <FlatList
        contentContainerStyle={schoolStyles.listContent}
        data={members}
        keyExtractor={(member) => String(member.id)}
        ListHeaderComponent={
          <View style={styles.header}>
            <AppButton compact icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} variant="outline" />
            <Text style={schoolStyles.pageTitle}>Staff management</Text>
            <Text style={schoolStyles.pageSubtitle}>Manage Gmail access and subject-wise marks permissions for the active school only.</Text>
            <View style={[schoolStyles.card, styles.formCard]}>
              <Text style={styles.formTitle}>Add or update staff access</Text>
              <Field autoCapitalize="none" keyboardType="email-address" label="Staff Gmail" onChangeText={setEmail} placeholder="teacher@example.com" value={email} />
              <PillSelector items={ROLE_OPTIONS} label="Access role" onChange={setRole} value={role} />
              {role === "attendance_teacher" || role === "class_teacher" || role === "attendance_class_teacher" ? <PillSelector items={teacherOptions} label="Link teacher profile" onChange={setTeacherId} value={teacherId} /> : null}
              <Text style={styles.helper}>Attendance teachers can record only their linked first-period class. Class teachers can update student details only in the linked teacher&apos;s home class. Viewers remain read-only.</Text>
              <AppButton disabled={assign.isPending} icon="person-add" label={assign.isPending ? "Saving…" : "Save staff access"} onPress={() => void saveMember()} />
            </View>
            <View style={[schoolStyles.card, styles.formCard]}>
              <Text style={styles.formTitle}>Individual username and password accounts</Text>
              <Text style={styles.helper}>Teacher र Guardian का अलग-अलग login बनाउनुहोस्। Principal permission भएको Teacher account ले सबै कक्षाको attendance र proxy manage गर्न तथा homework पोस्ट गर्न सक्छ। Password सुरक्षित hash का रूपमा मात्र राखिन्छ।</Text>
              <PillSelector items={[{ label: "Teacher", value: "teacher" as const }, { label: "Guardian", value: "guardian" as const }]} label="Account type" onChange={(value) => setAccountRole(value)} value={accountRole} />
              <Field label="Person's name" onChangeText={setAccountName} placeholder={accountRole === "teacher" ? "Teacher full name" : "Guardian name"} value={accountName} />
              {accountRole === "teacher" ? <>
                <PillSelector items={loginTeacherOptions} label="Link teacher profile" onChange={setAccountTeacherId} value={selectedAccountTeacherId} />
                <PillSelector items={TEACHER_ROLE_OPTIONS} label="Teacher permission" onChange={setAccountTeacherAccessRole} value={accountTeacherAccessRole} />
              </> : <PillSelector items={loginStudentOptions} label="Link student" onChange={setAccountStudentId} value={selectedAccountStudentId} />}
              <Field autoCapitalize="none" label="Username" onChangeText={setAccountUsername} placeholder="e.g. teacher.ram" value={accountUsername} />
              <View style={styles.loginField}>
                <Text style={styles.loginFieldLabel}>Password (minimum 8 characters)</Text>
                <TextInput autoCapitalize="none" autoCorrect={false} onChangeText={setAccountPassword} placeholder="Set a private password" placeholderTextColor="#8290A5" secureTextEntry style={styles.loginInput} value={accountPassword} />
              </View>
              <AppButton disabled={createLoginAccount.isPending} icon="person-add" label={createLoginAccount.isPending ? "Creating…" : "Create login account"} onPress={() => void saveLoginAccount()} />
              <Text style={styles.assignmentTitle}>Existing individual accounts</Text>
              <PillSelector items={[{ label: "Teacher", value: "teacher" as const }, { label: "Guardian", value: "guardian" as const }]} label="Show login accounts" onChange={setAccountListRole} value={accountListRole} />
              {loginAccountsQuery.isLoading ? <Text style={styles.helper}>Loading accounts…</Text> : null}
              {loginAccounts.filter((account) => account.accountRole === accountListRole).map((account) => {
                const linkedTeacher = account.teacherId ? state.teachers.find((teacher) => teacher.id === account.teacherId) : undefined;
                const linkedStudent = account.studentId ? state.students.find((student) => student.id === account.studentId) : undefined;
                const linkedName = account.accountRole === "teacher" ? linkedTeacher?.fullName ?? "Teacher profile not found" : linkedStudent?.fullName ?? "Student not found";
                return <View key={account.id} style={styles.accountRow}>
                  <View style={styles.copy}>
                    <Text style={styles.permissionText}>{account.displayName}</Text>
                    <Text style={styles.linked}>@{account.username} · {account.accountRole === "teacher" ? "Teacher" : "Guardian"} · {linkedName}</Text>
                    {account.accountRole === "teacher" ? <Text style={styles.linked}>Permission: {ROLE_OPTIONS.find((item) => item.value === account.teacherAccessRole)?.label ?? "Viewer"}</Text> : null}
                    <Text style={[styles.accountStatus, account.isActive === 1 ? styles.accountStatusActive : styles.accountStatusInactive]}>{account.isActive === 1 ? "Active" : "Disabled"}</Text>
                  </View>
                  <View style={styles.accountActions}>
                    <AppButton compact icon="edit" label="Edit" onPress={() => beginEditLoginAccount(account)} variant="outline" />
                    <AppButton compact disabled={setLoginAccountActive.isPending} icon={account.isActive === 1 ? "block" : "check-circle"} label={account.isActive === 1 ? "Disable" : "Enable"} onPress={() => toggleLoginAccount(account)} variant={account.isActive === 1 ? "danger" : "outline"} />
                  </View>
                  {editingAccountId === account.id ? <View style={styles.accountEdit}>
                    <Field autoCapitalize="none" label="New username" onChangeText={setEditingUsername} value={editingUsername} />
                    <View style={styles.loginField}>
                      {account.accountRole === "teacher" ? <PillSelector items={TEACHER_ROLE_OPTIONS} label="Teacher permission" onChange={setEditingAccountAccessRole} value={editingAccountAccessRole} /> : null}
                    <Text style={styles.loginFieldLabel}>New password (leave blank to keep current)</Text>
                      <TextInput autoCapitalize="none" autoCorrect={false} onChangeText={setEditingPassword} placeholder="At least 8 characters" placeholderTextColor="#8290A5" secureTextEntry style={styles.loginInput} value={editingPassword} />
                    </View>
                    <View style={styles.accountActions}>
                      <AppButton compact disabled={updateLoginAccount.isPending} icon="save" label={updateLoginAccount.isPending ? "Saving…" : "Save"} onPress={() => void saveLoginAccountChanges()} />
                      <AppButton compact label="Cancel" onPress={() => setEditingAccountId(null)} variant="outline" />
                    </View>
                  </View> : null}
                </View>;
              })}
              {!loginAccountsQuery.isLoading && loginAccounts.length === 0 ? <Text style={styles.helper}>अहिलेसम्म individual account बनाइएको छैन। माथिबाट पहिलो account बनाउन सक्नुहुन्छ।</Text> : null}
            </View>
            <View style={[schoolStyles.card, styles.formCard]}>
              <Text style={styles.formTitle}>Subject-wise marks access</Text>
              <Text style={styles.helper}>Choose a teacher login, class, subject, and examination term. The teacher can edit only this exact combination.</Text>
              <PillSelector items={marksTeachers.map((teacher) => ({ label: `${teacher.fullName}${teacher.loginEmail ? ` · ${teacher.loginEmail}` : " · Individual Teacher ID"}`, value: teacher.id }))} label="Teacher" onChange={setMarksTeacherId} value={selectedMarksTeacherId} />
              <Text style={styles.selectorLabel}>Classes (select one or more)</Text>
              <View style={styles.chipWrap}>{CLASS_NUMBERS.map((value) => <Pressable key={value} onPress={() => toggleClass(value)} style={[styles.chip, selectedClassNumbers.includes(value) && styles.chipActive]}><Text style={[styles.chipText, selectedClassNumbers.includes(value) && styles.chipTextActive]}>{getClassLabel(value)}</Text></Pressable>)}</View>
              <PillSelector items={EXAM_TERMS.map((value) => ({ label: value, value }))} label="Examination term" onChange={setMarksTerm} value={marksTerm} />
              <Text style={styles.selectorLabel}>Subjects (select one or more)</Text>
              <View style={styles.chipWrap}>{marksSubjects.map((subject) => <Pressable key={subject.id} onPress={() => toggleSubject(subject.id)} style={[styles.chip, selectedMarksSubjectIds.includes(subject.id) && styles.chipActive]}><Text style={[styles.chipText, selectedMarksSubjectIds.includes(subject.id) && styles.chipTextActive]}>{getClassLabel(subject.classNumber)} · {subject.name}</Text></Pressable>)}</View>
              <AppButton disabled={!selectedMarksTeacherId || !selectedClassNumbers.length || !selectedMarksSubjectIds.length} icon="rule" label="Assign selected permissions" onPress={assignMarks} />
              {!marksTeachers.length ? <Text style={styles.helper}>Create or link a Teacher ID login or Gmail account before assigning marks access.</Text> : null}
              {!marksSubjects.length ? <Text style={styles.helper}>Configure subjects for the selected class in Exams first.</Text> : null}
              <Text style={styles.assignmentTitle}>Current marks assignments</Text>
              {(state.marksPermissions ?? []).map((permission) => {
                const teacher = state.teachers.find((item) => item.id === permission.teacherId);
                const subject = state.examSubjects.find((item) => item.id === permission.subjectId);
                return <View key={permission.id} style={styles.permissionRow}><View style={styles.copy}><Text style={styles.permissionText}>{teacher?.fullName ?? "Removed teacher"}</Text><Text style={styles.linked}>{getClassLabel(permission.classNumber)} · {subject?.name ?? "Removed subject"} · {permission.term}</Text></View><AppButton compact icon="delete-outline" label="Remove" onPress={() => removeMarksPermission(permission.id)} variant="danger" /></View>;
              })}
            </View>
            <View style={[schoolStyles.card, styles.formCard]}>
              <Text style={styles.formTitle}>Continuous assessment access</Text>
              <Text style={styles.helper}>Admin ले teacher लाई class, subject र term अनुसार assessment entry permission दिनुहोस्। यो exam marks permission भन्दा अलग छ।</Text>
              <PillSelector items={assessmentTeachers.map((teacher) => ({ label: `${teacher.fullName}${teacher.loginEmail ? ` · ${teacher.loginEmail}` : " · Individual Teacher ID"}`, value: teacher.id }))} label="Teacher" onChange={setAssessmentTeacherId} value={selectedAssessmentTeacherId} />
              <Text style={styles.selectorLabel}>Assessment classes</Text>
              <View style={styles.chipWrap}>{([1, 2, 3, 4, 5] as SchoolClass[]).map((value) => <Pressable key={value} onPress={() => toggleAssessmentClass(value)} style={[styles.chip, assessmentClasses.includes(value) && styles.chipActive]}><Text style={[styles.chipText, assessmentClasses.includes(value) && styles.chipTextActive]}>{getClassLabel(value)}</Text></Pressable>)}</View>
              <PillSelector items={EXAM_TERMS.map((value) => ({ label: value, value }))} label="Assessment term" onChange={setAssessmentTerm} value={assessmentTerm} />
              <Text style={styles.selectorLabel}>Subjects / विषयक्षेत्र</Text>
              <View style={styles.chipWrap}>{assessmentSubjects.map((subject) => <Pressable key={subject} onPress={() => setSelectedAssessmentSubjects((current) => current.includes(subject) ? current.filter((value) => value !== subject) : [...current, subject])} style={[styles.chip, selectedAssessmentSubjectValues.includes(subject) && styles.chipActive]}><Text style={[styles.chipText, selectedAssessmentSubjectValues.includes(subject) && styles.chipTextActive]}>{subject}</Text></Pressable>)}</View>
              <AppButton disabled={!selectedAssessmentTeacherId || !assessmentClasses.length || !selectedAssessmentSubjectValues.length} icon="assignment-turned-in" label="Assign assessment permissions" onPress={assignAssessment} />
              {(state.assessmentPermissions ?? []).map((permission) => { const teacher = state.teachers.find((item) => item.id === permission.teacherId); return <View key={permission.id} style={styles.permissionRow}><View style={styles.copy}><Text style={styles.permissionText}>{teacher?.fullName ?? "Removed teacher"}</Text><Text style={styles.linked}>{getClassLabel(permission.classNumber)} · {permission.subject} · {permission.term}</Text></View><AppButton compact icon="delete-outline" label="Remove" onPress={() => removeAssessmentPermission(permission.id)} variant="danger" /></View>; })}
              {!assessmentTeachers.length ? <Text style={styles.helper}>पहिले teacher record मा Gmail link गर्नुहोस्।</Text> : null}
            </View>
            <Text style={styles.sectionTitle}>Members in this school</Text>
          </View>
        }
        ListEmptyComponent={<EmptyState icon="people" title="No staff members" message="Add a Gmail address above to invite a staff member." />}
        renderItem={({ item }) => <View style={[schoolStyles.card, styles.memberCard]}><View style={styles.copy}><Text style={styles.email}>{item.email}</Text><Text style={styles.role}>{item.role === "attendance_teacher" ? "Attendance teacher" : item.role === "class_teacher" ? "Class teacher" : item.role === "attendance_class_teacher" ? "Attendance + Class teacher" : item.role === "principal" ? "Principal" : item.role === "admin" ? "Administrator" : item.role === "accountant" ? "Accountant" : item.role === "guardian" ? "Guardian" : "Viewer"}</Text>{item.teacherId ? <Text style={styles.linked}>Linked teacher: {state.teachers.find((teacher) => teacher.id === item.teacherId)?.fullName ?? item.teacherId}</Text> : null}</View>{item.email !== access.email && item.role !== "admin" ? <AppButton compact disabled={remove.isPending} icon="delete" label="Remove" onPress={() => removeMember(item.email)} variant="danger" /> : <View style={styles.adminBadge}><Text style={styles.adminText}>{item.email === access.email ? "You" : "Protected admin"}</Text></View>}</View>}
        showsVerticalScrollIndicator={false}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8, marginBottom: 4 },
  loginField: { gap: 6 },
  loginFieldLabel: { color: "#425466", fontSize: 12, fontWeight: "800" },
  loginInput: { backgroundColor: "#F8FAFD", borderColor: "#D9E2EF", borderRadius: 11, borderWidth: 1, color: "#102A43", fontSize: 15, minHeight: 46, paddingHorizontal: 12 },
  accountRow: { borderTopColor: "#E7EDF6", borderTopWidth: 1, gap: 9, paddingTop: 11 },
  accountActions: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  accountEdit: { backgroundColor: "#F7FAFE", borderRadius: 12, gap: 9, padding: 10 },
  accountStatus: { fontSize: 11, fontWeight: "800" },
  accountStatusActive: { color: "#15803D" },
  accountStatusInactive: { color: "#B42318" },
  formCard: { gap: 10, marginTop: 4 },
  formTitle: { color: "#102A43", fontSize: 17, fontWeight: "800" },
  helper: { color: "#62738C", fontSize: 12, lineHeight: 17 },
  sectionTitle: { color: "#102A43", fontSize: 17, fontWeight: "800", marginTop: 5 },
  assignmentTitle: { color: "#102A43", fontSize: 14, fontWeight: "800", marginTop: 3 },
  selectorLabel: { color: "#425466", fontSize: 12, fontWeight: "800", marginTop: 2 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: { backgroundColor: "#F2F6FB", borderColor: "#D8E2EF", borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  chipActive: { backgroundColor: "#DBEAFE", borderColor: "#2563EB" },
  chipText: { color: "#425466", fontSize: 12, fontWeight: "700" },
  chipTextActive: { color: "#1D4ED8" },
  permissionRow: { alignItems: "center", borderTopColor: "#E7EDF6", borderTopWidth: 1, flexDirection: "row", gap: 10, paddingTop: 9 },
  permissionText: { color: "#102A43", fontSize: 13, fontWeight: "800" },
  memberCard: { alignItems: "center", flexDirection: "row", gap: 12, justifyContent: "space-between" },
  copy: { flex: 1, gap: 3 },
  email: { color: "#102A43", fontSize: 15, fontWeight: "800" },
  role: { color: "#1D4ED8", fontSize: 12, fontWeight: "700", textTransform: "capitalize" },
  linked: { color: "#62738C", fontSize: 12 },
  adminBadge: { backgroundColor: "#EAF7EE", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7 },
  adminText: { color: "#15803D", fontSize: 11, fontWeight: "800" },
});
