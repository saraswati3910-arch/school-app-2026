import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { ASSESSMENT_AREAS_1_3, ASSESSMENT_AREAS_4_5, CLASS_NUMBERS, getClassLabel, type SchoolClass } from "@/lib/school-data";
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
  const [selectedClassNumbers, setSelectedClassNumbers] = useState<SchoolClass[]>([...CLASS_NUMBERS]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>([]);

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
    const assignments = selectedClassNumbers.flatMap((classNumber) => state.examSubjects.filter((subject) => subject.classNumber === classNumber && selectedMarksSubjectIds.includes(subject.id)).map((subject) => ({ teacherId: selectedMarksTeacherId, classNumber, subjectId: subject.id, term: "Yearly" as const })));
    const count = assignMarksPermissionsBulk(assignments);
    Alert.alert("Bulk marks access assigned", `${count} class-subject-term permission${count === 1 ? "" : "s"} saved for the selected teacher.`);
  };

  const assignAllTeacherPermissions = () => {
    if (!selectedMarksTeacherId || !selectedClassNumbers.length) {
      Alert.alert("शिक्षक र कक्षा छान्नुहोस्", "पहिले शिक्षक र कम्तीमा एउटा कक्षा छान्नुहोस्।");
      return;
    }
    const marksAssignments = selectedClassNumbers.flatMap((classNumber) =>
      state.examSubjects.filter((subject) => subject.classNumber === classNumber)
        .map((subject) => ({ teacherId: selectedMarksTeacherId, classNumber, subjectId: subject.id, term: "Yearly" as const }))
    );
    const assessmentAssignments = selectedClassNumbers.filter((classNumber) => classNumber <= 5).flatMap((classNumber) => {
      const areas = classNumber <= 3 ? ASSESSMENT_AREAS_1_3 : ASSESSMENT_AREAS_4_5;
      return areas.map((subject) => ({ teacherId: selectedMarksTeacherId, classNumber, subject, term: "Yearly" as const }));
    });
    const marksCount = assignMarksPermissionsBulk(marksAssignments);
    const assessmentCount = assignAssessmentPermissionsBulk(assessmentAssignments);
    Alert.alert("अनुमति दिइयो", `${marksCount} वटा Exam Marks र ${assessmentCount} वटा Internal Assessment अनुमति ${state.teachers.find((item) => item.id === selectedMarksTeacherId)?.fullName ?? "शिक्षक"} लाई दिइयो।`);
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
              <Text style={styles.formTitle}>Teacher Permission Manager</Text>
              <Text style={styles.helper}>शिक्षक छान्नुहोस् → कक्षा छान्नुहोस् → ठूलो बटन थिच्नुहोस्। छानिएका सबै कक्षाका उपलब्ध विषयमा अनुमति एकैपटक जान्छ।</Text>
              <Text style={styles.selectorLabel}>१. अनुमति पाउने शिक्षक छान्नुहोस्</Text>
              <View style={styles.teacherPermissionList}>{marksTeachers.map((teacher) => <Pressable key={teacher.id} accessibilityRole="button" accessibilityState={{ selected: selectedMarksTeacherId === teacher.id }} onPress={() => setMarksTeacherId(teacher.id)} style={[styles.teacherPermissionOption, selectedMarksTeacherId === teacher.id && styles.teacherPermissionOptionSelected]}><View style={[styles.teacherPermissionAvatar, selectedMarksTeacherId === teacher.id && styles.teacherPermissionAvatarSelected]}><Text style={[styles.teacherPermissionAvatarText, selectedMarksTeacherId === teacher.id && styles.teacherPermissionAvatarTextSelected]}>{teacher.fullName.trim().charAt(0)}</Text></View><View style={styles.copy}><Text style={[styles.teacherPermissionName, selectedMarksTeacherId === teacher.id && styles.teacherPermissionNameSelected]}>{teacher.fullName}</Text><Text style={styles.teacherPermissionHint}>{getClassLabel(teacher.homeClass ?? 1)} · शिक्षक</Text></View><Text style={[styles.teacherPermissionCheck, selectedMarksTeacherId === teacher.id && styles.teacherPermissionCheckSelected]}>{selectedMarksTeacherId === teacher.id ? "✓ छानियो" : "छान्नुहोस्"}</Text></Pressable>)}</View>
              <Text style={styles.selectorLabel}>२. कुन कक्षामा अनुमति दिने?</Text>
              <View style={styles.chipWrap}>
                <Pressable onPress={() => setSelectedClassNumbers([...CLASS_NUMBERS])} style={[styles.chip, selectedClassNumbers.length === CLASS_NUMBERS.length && styles.chipActive]}><Text style={[styles.chipText, selectedClassNumbers.length === CLASS_NUMBERS.length && styles.chipTextActive]}>सबै कक्षा</Text></Pressable>
                <Pressable onPress={() => setSelectedClassNumbers([])} style={styles.chip}><Text style={styles.chipText}>हटाउनुहोस्</Text></Pressable>
                {CLASS_NUMBERS.map((value) => <Pressable key={value} onPress={() => setSelectedClassNumbers((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value])} style={[styles.chip, selectedClassNumbers.includes(value) && styles.chipActive]}><Text style={[styles.chipText, selectedClassNumbers.includes(value) && styles.chipTextActive]}>{getClassLabel(value)}</Text></Pressable>)}
              </View>
              <Text style={styles.helper}>सुरुमा सबै कक्षा छानिएका छन्। चाहिएको कक्षा मात्र राख्न कक्षा थिचेर छान्नुहोस्/हटाउनुहोस्। Exam Marks का सबै विषय र कक्षा १–५ को Internal Assessment अनुमति एकैपटक दिइन्छ। अवधि स्वतः २०८३ Final/Yearly हुन्छ।</Text>
              <Pressable disabled={!selectedMarksTeacherId || !selectedClassNumbers.length} onPress={assignAllTeacherPermissions} style={({ pressed }) => [styles.grantAllButton, (!selectedMarksTeacherId || !selectedClassNumbers.length) && styles.grantAllButtonDisabled, pressed && styles.grantAllButtonPressed]}>
                <Text style={styles.grantAllButtonTitle}>✓  दुवै अनुमति एकैपटक दिनुहोस्</Text>
                <Text style={styles.grantAllButtonSubtitle}>Exam Marks + Internal Assessment</Text>
              </Pressable>
              <Text style={styles.assignmentTitle}>हाल दिइएका Exam Marks अनुमति</Text>
              {(state.marksPermissions ?? []).map((permission) => {
                const teacher = state.teachers.find((item) => item.id === permission.teacherId);
                const subject = state.examSubjects.find((item) => item.id === permission.subjectId);
                return <View key={permission.id} style={styles.permissionRow}><View style={styles.copy}><Text style={styles.permissionText}>{teacher?.fullName ?? "Removed teacher"}</Text><Text style={styles.linked}>{getClassLabel(permission.classNumber)} · {subject?.name ?? "Removed subject"} · Final</Text></View><AppButton compact icon="delete-outline" label="हटाउनुहोस्" onPress={() => removeMarksPermission(permission.id)} variant="danger" /></View>;
              })}
              <Text style={styles.assignmentTitle}>हाल दिइएका Internal Assessment अनुमति</Text>
              {(state.assessmentPermissions ?? []).map((permission) => { const teacher = state.teachers.find((item) => item.id === permission.teacherId); return <View key={permission.id} style={styles.permissionRow}><View style={styles.copy}><Text style={styles.permissionText}>{teacher?.fullName ?? "Removed teacher"}</Text><Text style={styles.linked}>{getClassLabel(permission.classNumber)} · {permission.subject} · Final</Text></View><AppButton compact icon="delete-outline" label="हटाउनुहोस्" onPress={() => removeAssessmentPermission(permission.id)} variant="danger" /></View>; })}
              {!marksTeachers.length ? <Text style={styles.helper}>पहिले शिक्षकको account बनाउनुहोस् वा teacher profile सँग link गर्नुहोस्।</Text> : null}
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
  grantAllButton: { alignItems: "center", backgroundColor: "#1769D2", borderColor: "#0F55B5", borderRadius: 16, borderWidth: 1, elevation: 3, gap: 5, justifyContent: "center", minHeight: 76, paddingHorizontal: 14, paddingVertical: 13, shadowColor: "#174A8B", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.2, shadowRadius: 5 },
  grantAllButtonDisabled: { backgroundColor: "#9AA9BC", borderColor: "#9AA9BC", elevation: 0, shadowOpacity: 0 },
  grantAllButtonPressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
  grantAllButtonTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "900", textAlign: "center" },
  grantAllButtonSubtitle: { color: "#E8F1FF", fontSize: 12, fontWeight: "700", textAlign: "center" },
  selectorLabel: { color: "#183B5B", fontSize: 14, fontWeight: "900", marginTop: 5 },
  teacherPermissionList: { gap: 8 },
  teacherPermissionOption: { alignItems: "center", backgroundColor: "#F8FAFD", borderColor: "#D8E2EF", borderRadius: 13, borderWidth: 1.5, flexDirection: "row", gap: 10, minHeight: 64, paddingHorizontal: 11, paddingVertical: 9 },
  teacherPermissionOptionSelected: { backgroundColor: "#EAF3FF", borderColor: "#2563EB", borderWidth: 2 },
  teacherPermissionAvatar: { alignItems: "center", backgroundColor: "#E8EEF6", borderRadius: 22, height: 42, justifyContent: "center", width: 42 },
  teacherPermissionAvatarSelected: { backgroundColor: "#2563EB" },
  teacherPermissionAvatarText: { color: "#425466", fontSize: 18, fontWeight: "900" },
  teacherPermissionAvatarTextSelected: { color: "#FFFFFF" },
  teacherPermissionName: { color: "#183B5B", fontSize: 14, fontWeight: "800" },
  teacherPermissionNameSelected: { color: "#124A91" },
  teacherPermissionHint: { color: "#62738C", fontSize: 11 },
  teacherPermissionCheck: { color: "#64748B", fontSize: 11, fontWeight: "800" },
  teacherPermissionCheckSelected: { color: "#1D4ED8" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { backgroundColor: "#F2F6FB", borderColor: "#D8E2EF", borderRadius: 12, borderWidth: 1.5, minWidth: 62, alignItems: "center", paddingHorizontal: 13, paddingVertical: 11 },
  chipActive: { backgroundColor: "#DBEAFE", borderColor: "#2563EB", borderWidth: 2 },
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
