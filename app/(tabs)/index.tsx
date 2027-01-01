import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { FlatList, Image, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppUpdateQuickAction } from "@/components/app-update-banner";
import { AppButton, schoolStyles } from "@/components/school-ui";
import { useAuth } from "@/hooks/use-auth";
import { getAttendanceTotals, getDailyClassAttendanceSummaries, getStudentsNeedingFollowUp, type ClassAttendanceSummary } from "@/lib/attendance-dashboard";
import { getCurrentBsDateLabel } from "@/lib/bs-date";
import { getClassLabel, getTodayKey } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

/**
 * Home Screen - NativeWind Example
 *
 * This template uses NativeWind (Tailwind CSS for React Native).
 * You can use familiar Tailwind classes directly in className props.
 *
 * Key patterns:
 * - Use `className` instead of `style` for most styling
 * - Theme colors: use tokens directly (bg-background, text-foreground, bg-primary, etc.); no dark: prefix needed
 * - Responsive: standard Tailwind breakpoints work on web
 * - Custom colors defined in tailwind.config.js
 */
export default function HomeScreen() {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && windowWidth >= 1100;
  const { access, state, schoolIdentity, isLoading, cloudSync, notices } = useSchoolData();
  const { logout } = useAuth({ autoFetch: false });
  const [showRoleConfirmation, setShowRoleConfirmation] = useState(false);
  const roleConfirmationShown = useRef(false);
  const guardianRequests = trpc.schoolAccess.guardianRequests.useQuery(undefined, { enabled: access.isAdministrator, refetchInterval: 8000, retry: false });
  const { mutateAsync: requestGuardianAutomatically } = trpc.schoolAccess.requestGuardianAccess.useMutation();
  useEffect(() => {
    if (access.role === "unassigned" && access.email) {
      void requestGuardianAutomatically({ email: access.email }).catch(() => undefined);
    }
  }, [access.email, access.role, requestGuardianAutomatically]);
  useEffect(() => {
    if (!cloudSync.isAuthenticated) {
      roleConfirmationShown.current = false;
      setShowRoleConfirmation(false);
      return;
    }
    if (access.role === "local" || access.role === "unassigned") return;
    if (!roleConfirmationShown.current) {
      roleConfirmationShown.current = true;
      setShowRoleConfirmation(true);
    }
  }, [access.role, cloudSync.isAuthenticated]);
  const pendingGuardianRequests = (guardianRequests.data ?? []).filter((request) => request.status === "pending").length;
  const today = getTodayKey();
  const classAttendance = getDailyClassAttendanceSummaries(state.students, state.attendanceRecords, today);
  const attendanceTotals = getAttendanceTotals(state.attendanceRecords, state.students, today);
  const studentsNeedingFollowUp = getStudentsNeedingFollowUp(state.students, state.attendanceRecords);
  const guardianAttendance = trpc.schoolGuardian.overview.useQuery({ date: today }, { enabled: access.role === "guardian", retry: false, refetchInterval: 30000 });
  if (access.role === "accountant") {
    return (
      <ScreenContainer edges={["top", "bottom", "left", "right"]}>
        <View style={{ flex: 1, gap: 14, padding: 18 }}>
          <View style={{ alignItems: "center", gap: 5, paddingVertical: 18 }}>
            <Image accessibilityLabel={`${schoolIdentity.name} logo`} source={schoolIdentity.logoUrl ? { uri: schoolIdentity.logoUrl } : require("../../assets/images/school-logo.jpg")} style={styles.schoolLogo} />
            <Text style={schoolStyles.pageTitle}>{schoolIdentity.name}</Text>
            <Text style={schoolStyles.pageSubtitle}>{schoolIdentity.address}</Text>
          </View>
          <View style={[schoolStyles.card, { gap: 10, padding: 18 }]}>
            <Text style={styles.sectionTitle}>Accounting workspace</Text>
            <Text style={styles.sectionSubtitle}>Manage school fees, individual student accounts, installment payments, receipts, and outstanding dues.</Text>
            <AppButton icon="account-balance-wallet" label="Open Accounting" onPress={() => router.push("/accounting" as never)} />
          </View>
          <View style={[schoolStyles.card, styles.syncCard]}>
            <MaterialIcons color={cloudSync.status === "synced" ? "#15803D" : "#B45309"} name={cloudSync.status === "synced" ? "cloud-done" : "sync"} size={22} />
            <View style={styles.syncCopy}>
              <Text style={styles.syncTitle}>{cloudSync.status === "synced" ? "Cloud sync is active" : "Cloud sync status"}</Text>
              <Text style={styles.syncDetail}>{cloudSync.detail}</Text>
            </View>
            <Pressable onPress={() => void cloudSync.syncNow()} style={styles.syncButton}><Text style={styles.syncButtonText}>Sync</Text></Pressable>
          </View>
          <AppButton icon="logout" label="Logout" onPress={() => void logout()} variant="outline" />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer containerClassName="bg-background">
      <FlatList
        key={isDesktop ? "desktop-attendance-grid" : "mobile-attendance-list"}
        numColumns={isDesktop ? 2 : 1}
        columnWrapperStyle={isDesktop ? styles.classGridRow : undefined}
        contentContainerStyle={styles.content}
        data={access.role === "guardian" ? [] : classAttendance}
        keyExtractor={(item) => String(item.classNumber)}
        renderItem={({ item }) => <ClassAttendanceRow desktop={isDesktop} onPress={() => router.push(`/attendance?classNumber=${item.classNumber}` as never)} summary={item} />}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <View style={[schoolStyles.headerSpace, styles.schoolIdentity]}>
              <Image accessibilityLabel={`${schoolIdentity.name} logo`} source={schoolIdentity.logoUrl ? { uri: schoolIdentity.logoUrl } : require("../../assets/images/school-logo.jpg")} style={styles.schoolLogo} />
              <View style={styles.schoolIdentityCopy}>
                <Text style={schoolStyles.pageTitle}>{schoolIdentity.name}</Text>
                <Text style={schoolStyles.pageSubtitle}>{schoolIdentity.address}</Text>
              </View>
            </View>
            <View style={styles.hero}>
              <View style={styles.heroTop}>
                <View style={styles.heroIcon}>
                  <MaterialIcons color="#FFFFFF" name="school" size={24} />
                </View>
                <Text style={styles.heroDate}>B.S. {getCurrentBsDateLabel()}</Text>
              </View>
              <Text style={styles.heroTitle}>{isLoading ? "Preparing your register" : access.role === "guardian" ? "My child’s school dashboard" : "Regular attendance dashboard"}</Text>
              <Text style={styles.heroText}>
                {state.students.length === 0
                  ? "Begin by adding students and teachers to create your class register."
                  : `${attendanceTotals.recordedClasses} of 12 school groups have recorded attendance today.`}
              </Text>
              <View style={styles.heroButton}>
                <AppButton icon="how-to-reg" label="Take attendance" onPress={() => router.push("/attendance")} variant="secondary" />
              </View>
            </View>

            <View style={[schoolStyles.card, styles.syncCard]}>
              <View style={styles.syncIcon}>
                <MaterialIcons color={cloudSync.status === "error" || cloudSync.status === "local" ? "#B45309" : "#1D4ED8"} name={cloudSync.status === "synced" ? "cloud-done" : cloudSync.status === "error" || cloudSync.status === "local" ? "cloud-off" : "sync"} size={21} />
              </View>
              <View style={styles.syncCopy}>
                <Text style={styles.syncTitle}>{cloudSync.status === "synced" ? "School register synced" : cloudSync.status === "error" || cloudSync.status === "local" ? "Offline-first school register" : "School register sync"}</Text>
                <Text style={styles.syncDetail}>{cloudSync.detail}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={cloudSync.isAuthenticated ? "Synchronize school register" : "Open shared guardian login"} onPress={() => cloudSync.isAuthenticated ? void cloudSync.syncNow() : router.push("/guest-login" as never)} style={({ pressed }) => [styles.syncButton, pressed && styles.syncButtonPressed]}>
                <Text style={styles.syncButtonText}>{cloudSync.isSyncing ? "Syncing" : cloudSync.isAuthenticated ? "Sync now" : "Guardian login"}</Text>
              </Pressable>
            </View>
            {showRoleConfirmation && cloudSync.isAuthenticated ? <RoleConfirmationCard access={access} onDismiss={() => setShowRoleConfirmation(false)} /> : null}
            {cloudSync.isAuthenticated ? <View style={[schoolStyles.card, styles.accessCard]}>
              <MaterialIcons color="#1D4ED8" name={access.isAdministrator ? "admin-panel-settings" : access.role === "attendance_teacher" || access.role === "class_teacher" || access.role === "attendance_class_teacher" ? "how-to-reg" : "visibility"} size={22} />
              <View style={styles.accessCopy}>
                <Text style={[styles.accessTitle, access.role === "principal" && styles.principalAccessTitle]}>{access.isAdministrator ? "Administrator access" : access.role === "principal" ? "PRINCIPAL" : access.role === "attendance_class_teacher" ? "Attendance + class teacher access" : access.role === "attendance_teacher" ? "Attendance teacher access" : access.role === "class_teacher" ? "Class teacher access" : access.role === "viewer" ? "Viewer access" : "School access pending"}</Text>
                <Text style={styles.accessDetail}>{access.teacherName ? `${access.teacherName} · ${access.email ?? "school login"}` : access.email ?? "No linked teacher profile"}</Text>
                <Text style={styles.accessDetail}>{access.isAdministrator ? "Manage teachers, student records, routine, proxy, exams, and staff permissions." : access.role === "principal" ? "Record attendance in any class, manage proxy assignments, and post homework. Admin controls remain restricted." : access.role === "attendance_class_teacher" ? `Record first-period attendance and update student details in ${access.teacherName ?? "your linked teacher"}'s home class.` : access.role === "attendance_teacher" ? "Record attendance only where your linked teacher profile teaches Period 1." : access.role === "class_teacher" ? `Update student details only in ${access.teacherName ?? "your linked teacher"}'s home class.` : access.role === "viewer" ? "View school records, reports, routines, and attendance without changing them." : "Ask the administrator to add this account in the teacher details screen."}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Log out" onPress={() => void logout()} style={({ pressed }) => [styles.logoutButton, pressed && styles.syncButtonPressed]}><MaterialIcons color="#B91C1C" name="logout" size={18} /><Text style={styles.logoutText}>Logout</Text></Pressable>
            </View> : null}

            {access.role === "guardian" && state.students[0] ? <View style={[schoolStyles.card, styles.accessCard]}>
              <MaterialIcons color="#1D4ED8" name="family-restroom" size={22} />
              <View style={styles.accessCopy}>
                <Text style={styles.accessTitle}>Your child’s profile</Text>
                <Text style={styles.accessDetail}>{state.students[0].fullName} · {getClassLabel(state.students[0].classNumber)}</Text>
                {state.students[0].dateOfBirth ? <Text style={styles.accessDetail}>Date of birth: {state.students[0].dateOfBirth}</Text> : null}
                {state.students[0].guardianName || state.students[0].parentNames ? <Text style={styles.accessDetail}>Parent / Guardian: {state.students[0].guardianName || state.students[0].parentNames}</Text> : null}
                {state.students[0].guardianPhone ? <Text style={styles.accessDetail}>Contact: {state.students[0].guardianPhone}</Text> : null}
              </View>
            </View> : null}
            <Text style={styles.overviewLabel}>{access.role === "guardian" ? "YOUR CHILD’S ATTENDANCE" : "TODAY AT A GLANCE"}</Text>
            <View style={styles.metricsRow}>
              <MetricCard icon="fact-check" label="Recorded" value={`${attendanceTotals.recordedClasses}/12`} detail="classes completed" tint="#E7EFFD" color="#1D4ED8" />
              <MetricCard icon="person" label="Present" value={String(attendanceTotals.present)} detail="students marked" tint="#EAF7EE" color="#15803D" />
              <MetricCard icon="person-off" label="Absent" value={String(attendanceTotals.absent)} detail="tap to view list" tint="#FDECEC" color="#B91C1C" onPress={() => router.push(`/absent-students?date=${today}` as never)} />
            </View>

            {access.role === "guardian" ? <>
              <View style={styles.attendanceSectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>School-wide attendance</Text>
                  <Text style={styles.sectionSubtitle}>Present and absent students in each class · {today}</Text>
                </View>
              </View>
              <View style={[schoolStyles.card, { padding: 12, gap: 9 }]}>
                {(guardianAttendance.data ?? []).map((item) => <View key={item.classNumber} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: "#D9E2EF" }}>
                  <Text style={{ color: "#102A43", fontWeight: "700", fontSize: 13 }}>{getClassLabel(item.classNumber)}</Text>
                  <Text style={{ color: "#15803D", fontSize: 12, fontWeight: "700" }}>{item.recorded ? `Present ${item.present}` : "Not recorded"}</Text>
                  <Text style={{ color: "#B91C1C", fontSize: 12, fontWeight: "700" }}>{item.recorded ? `Absent ${item.absent}` : "—"}</Text>
                </View>)}
                {guardianAttendance.isLoading ? <Text style={{ color: "#62738C", fontSize: 12 }}>Loading class attendance…</Text> : null}
                {guardianAttendance.isError ? <Text style={{ color: "#B91C1C", fontSize: 12 }}>Could not load school-wide attendance.</Text> : null}
              </View>
            </> : null}
            {access.role !== "guardian" ? <View style={styles.attendanceSectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Class attendance</Text>
                <Text style={styles.sectionSubtitle}>Tap a class to record or review today.</Text>
              </View>
              <View style={styles.datePill}><Text style={styles.datePillText}>{today}</Text></View>
            </View> : null}
          </>
        }
        ListFooterComponent={
          <>
            {studentsNeedingFollowUp.length > 0 ? (
              <View style={[schoolStyles.card, styles.followUpCard]}>
                <View style={styles.followUpHeading}>
                  <MaterialIcons color="#B45309" name="notification-important" size={20} />
                  <Text style={styles.followUpTitle}>Regular follow-up</Text>
                </View>
                {studentsNeedingFollowUp.map((student) => (
                  <View key={student.studentId} style={styles.followUpRow}>
                    <Text style={styles.followUpName}>{student.fullName} · {getClassLabel(student.classNumber)}</Text>
                    <Text style={styles.followUpStat}>{student.absent ? `${student.absent} absent` : `${student.late} late`}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={[schoolStyles.card, styles.quickCard, isDesktop && styles.quickCardDesktop]}>
              <Text style={[styles.quickTitle, isDesktop && styles.quickTitleDesktop]}>Quick actions</Text>
              <AppUpdateQuickAction />
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="emoji-events" title="Extra-curricular activities" subtitle="Select students class-wise for each activity" onPress={() => router.push("/extra-curricular" as never)} /> : null}
              {access.isAdministrator || access.teacherId ? <QuickAction desktop={isDesktop} icon="event-available" title="Teacher leave" subtitle={access.isAdministrator ? "Review staff leave requests" : "Request leave and check approval status"} onPress={() => router.push("/leave-requests" as never)} /> : null}
              {access.role !== "guardian" ? <QuickAction desktop={isDesktop} icon="person-add" title="Student register" subtitle="Add or update family details" onPress={() => router.push("/students")} /> : null}
              {access.role !== "guardian" ? <QuickAction desktop={isDesktop} icon="schedule" title="Edit class routine" subtitle="Add or update the term and day schedule" onPress={() => router.push("/routine" as never)} /> : <QuickAction desktop={isDesktop} icon="schedule" title="Class routine" subtitle="View your child's class timetable" onPress={() => router.push("/routine" as never)} />}
              {access.role !== "guardian" ? <QuickAction desktop={isDesktop} icon="groups" title="Teacher availability" subtitle="Keep your cover list current" onPress={() => router.push("/teachers")} /> : <QuickAction desktop={isDesktop} icon="groups" title="Teacher list" subtitle="View school teachers and their subjects" onPress={() => router.push("/teachers")} />}
              {access.role !== "guardian" ? <QuickAction desktop={isDesktop} icon="work-outline" title="Teacher workload" subtitle="Review routine periods, proxy cover, and pending attendance" onPress={() => router.push("/teacher-workload" as never)} /> : null}
              <QuickAction desktop={isDesktop} icon="campaign" title="School notices" subtitle={notices.unreadCount ? `${notices.unreadCount} new announcement${notices.unreadCount === 1 ? "" : "s"}` : "Read the latest staff announcements"} onPress={() => router.push("/notices" as never)} />
              <QuickAction desktop={isDesktop} icon="notifications" title="Notifications" subtitle="View notices and teacher messages together" onPress={() => router.push("/notifications" as never)} />
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="chat" title="Teacher messages" subtitle="Read problems and questions sent by staff" onPress={() => router.push("/admin-messages" as never)} /> : null}
              {access.role === "guardian" || access.role === "attendance_teacher" || access.role === "class_teacher" || access.role === "attendance_class_teacher" || access.role === "viewer" ? <QuickAction desktop={isDesktop} icon="chat" title="Message admin" subtitle={access.role === "guardian" ? "Send a message to the administrator about your child" : "Send a problem or question directly to the administrator"} onPress={() => router.push("/admin-messages" as never)} /> : null}
              {access.role !== "guardian" ? <QuickAction desktop={isDesktop} icon="assessment" title="Monthly attendance" subtitle="Review rates and guardian follow-up" onPress={() => router.push("/monthly-attendance" as never)} /> : null}
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="account-balance-wallet" title="School accounting" subtitle="Manage fees, student balances, installments, receipts, and due reports" onPress={() => router.push("/accounting" as never)} /> : null}
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="backup" title="Data safety" subtitle="Download or restore the school register" onPress={() => router.push("/data-management" as never)} /> : null}
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="trending-up" title="Academic year" subtitle="Promote the active student roster" onPress={() => router.push("/academic-year" as never)} /> : null}
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="history" title="Activity history" subtitle="Review recent school register changes" onPress={() => router.push("/activity-log" as never)} /> : null}
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="login" title="Login activity" subtitle="See who recently accessed this school" onPress={() => router.push("/login-activity" as never)} /> : null}
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="tune" title="School identity" subtitle="Update the shared name, address, or logo" onPress={() => router.push("/school-settings" as never)} /> : null}
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="family-restroom" title="Guardian requests" subtitle={pendingGuardianRequests ? `${pendingGuardianRequests} pending Gmail request${pendingGuardianRequests === 1 ? "" : "s"}` : "Approve Gmail access and link guardians to students"} onPress={() => router.push("/guardian-requests" as never)} /> : null}
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="domain" title="School workspaces" subtitle="Create or switch between schools" onPress={() => router.push("/workspaces" as never)} /> : null}
              {access.isAdministrator ? <QuickAction desktop={isDesktop} icon="people" title="Staff management" subtitle="Assign Gmail roles for this school" onPress={() => router.push("/staff-management" as never)} /> : null}
              {access.role === "unassigned" ? <QuickAction desktop={isDesktop} icon="how-to-reg" title="Request guardian access" subtitle="Send your Gmail request to the school administrator" onPress={() => router.push("/guardian-request" as never)} /> : null}
              {!cloudSync.isAuthenticated ? <QuickAction desktop={isDesktop} icon="family-restroom" title="Guardian / read-only login" subtitle="Use the school shared username and password" onPress={() => router.push("/guest-login" as never)} /> : null}
              <QuickAction desktop={isDesktop} icon="help-outline" title="प्रयोग सहायता" subtitle="B.S. मिति, Gmail login र sync कसरी गर्ने" onPress={() => router.push("/help" as never)} />
              {access.role !== "guardian" ? <QuickAction desktop={isDesktop} icon="assignment-ind" title="Arrange proxy class" subtitle="Assign an available teacher" onPress={() => router.push("/proxy")} last /> : <QuickAction desktop={isDesktop} icon="assignment-ind" title="Proxy class schedule" subtitle="View proxy classes arranged for your child's class" onPress={() => router.push("/proxy")} last />}
            </View>
            <Text style={styles.createdBy}>Created by Sandy</Text>
          </>
        }
        style={schoolStyles.page}
      />
    </ScreenContainer>
  );
}

function RoleConfirmationCard({ access, onDismiss }: { access: { role: "admin" | "viewer" | "attendance_teacher" | "class_teacher" | "attendance_class_teacher" | "guardian" | "principal" | "accountant" | "local" | "unassigned"; email?: string; teacherName?: string; homeClass?: number; sharedGuest: boolean; isAdministrator: boolean }; onDismiss: () => void }) {
  const roleTitle = access.isAdministrator ? "Administrator" : access.role === "principal" ? "Principal" : access.role === "attendance_class_teacher" ? "Attendance + Class Teacher" : access.role === "attendance_teacher" ? "Attendance Teacher" : access.role === "class_teacher" ? "Class Teacher" : access.role === "guardian" ? "Guardian (read-only)" : access.role === "accountant" ? "Accountant" : "Viewer";
  const scope = access.teacherName
    ? `${access.teacherName}${access.homeClass ? ` · ${getClassLabel(access.homeClass)}` : ""}`
    : access.sharedGuest
      ? "Shared school guardian account"
      : "School account";
  const permissions = access.isAdministrator
    ? ["Full school administration", "Student, attendance, exams, routine, proxy, and staff controls"]
    : access.role === "accountant"
      ? ["Manage class fee structures and student balances", "Collect installments and print payment receipts"]
      : access.role === "attendance_class_teacher"
      ? ["View school records and routines", "Record assigned first-period attendance", `Update student details in ${access.homeClass ? getClassLabel(access.homeClass) : "your home class"}`]
    : access.role === "attendance_teacher"
      ? ["View school records and routines", "Record attendance for assigned first-period classes"]
      : access.role === "class_teacher"
        ? ["View school records and routines", `Update student details in ${access.homeClass ? getClassLabel(access.homeClass) : "your home class"}`]
        : access.role === "principal"
          ? ["Record attendance for every class", "Manage proxy assignments and post homework", "Admin settings and account management stay restricted"]
          : access.role === "guardian"
          ? ["View only your linked child’s profile, attendance, results, homework and notices", "Read-only: cannot edit student records, marks or attendance"]
          : ["View school records, reports, routines, and attendance", "Editing and administration are disabled"];
  return <View accessibilityRole="summary" style={styles.roleConfirmCard}>
    <View style={styles.roleConfirmTop}><View style={styles.roleConfirmIcon}><MaterialIcons color="#FFFFFF" name={access.isAdministrator ? "verified-user" : access.role === "guardian" ? "family-restroom" : "school"} size={20} /></View><View style={styles.roleConfirmHeading}><Text style={styles.roleConfirmEyebrow}>SIGNED IN SUCCESSFULLY</Text><Text style={styles.roleConfirmTitle}>{roleTitle}</Text></View><Pressable accessibilityLabel="Dismiss role confirmation" onPress={onDismiss} style={({ pressed }) => [styles.roleConfirmClose, pressed && styles.actionPressed]}><MaterialIcons color="#486581" name="close" size={19} /></Pressable></View>
    <Text numberOfLines={1} style={styles.roleConfirmEmail}>{access.email ?? "School login"}</Text>
    <Text style={styles.roleConfirmScope}>{scope}</Text>
    <View style={styles.permissionList}>{permissions.map((permission) => <View key={permission} style={styles.permissionLine}><MaterialIcons color="#15803D" name="check-circle" size={15} /><Text style={styles.permissionText}>{permission}</Text></View>)}</View>
  </View>;
}

function ClassAttendanceRow({ summary, onPress, desktop = false }: { summary: ClassAttendanceSummary; onPress: () => void; desktop?: boolean }) {
  const statusText = summary.recorded ? `${summary.present} present · ${summary.absent} absent${summary.late ? ` · ${summary.late} late` : ""}` : "Not recorded yet";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open attendance for ${getClassLabel(summary.classNumber)}`} onPress={onPress} style={({ pressed }) => [styles.classRow, desktop && styles.classRowDesktop, pressed && styles.actionPressed]}>
      <View style={[styles.classIndicator, summary.recorded ? styles.classIndicatorRecorded : styles.classIndicatorPending]}>
        <Text style={[styles.classIndicatorText, summary.recorded ? styles.classIndicatorTextRecorded : styles.classIndicatorTextPending]}>{summary.classNumber < 1 ? getClassLabel(summary.classNumber) : `C${summary.classNumber}`}</Text>
      </View>
      <View style={styles.classCopy}>
        <Text style={styles.classTitle}>{getClassLabel(summary.classNumber)}</Text>
        <Text style={styles.classDetail}>{summary.rosterSize ? statusText : "No students in register"}</Text>
      </View>
      {summary.recorded && summary.rate !== null ? <View style={styles.rateBadge}><Text style={styles.rateBadgeText}>{summary.rate}%</Text></View> : <MaterialIcons color="#8290A5" name="chevron-right" size={23} />}
    </Pressable>
  );
}

function MetricCard({ icon, label, value, detail, tint, color, onPress }: { icon: keyof typeof MaterialIcons.glyphMap; label: string; value: string; detail: string; tint: string; color: string; onPress?: () => void }) {
  const content = (
    <>
      <View style={[styles.metricIcon, { backgroundColor: tint }]}>
        <MaterialIcons color={color} name={icon} size={19} />
      </View>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricDetail}>{detail}</Text>
    </>
  );
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={`Open ${label} attendance list`} onPress={onPress} style={({ pressed }) => [styles.metricCard, pressed && styles.actionPressed]}>{content}</Pressable> : <View style={styles.metricCard}>{content}</View>;
}

function QuickAction({ icon, title, subtitle, onPress, last = false, desktop = false }: { icon: keyof typeof MaterialIcons.glyphMap; title: string; subtitle: string; onPress: () => void; last?: boolean; desktop?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.quickAction, desktop && styles.quickActionDesktop, !last && styles.actionDivider, pressed && styles.actionPressed]}>
      <View style={styles.quickIcon}>
        <MaterialIcons color="#1D4ED8" name={icon} size={21} />
      </View>
      <View style={styles.quickCopy}>
        <Text style={schoolStyles.itemTitle}>{title}</Text>
        <Text style={schoolStyles.itemSubtitle}>{subtitle}</Text>
      </View>
      <MaterialIcons color="#8290A5" name="chevron-right" size={23} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  schoolIdentity: { alignItems: "center", flexDirection: "row", gap: 12 },
  schoolLogo: { backgroundColor: "rgba(255,255,255,0.92)", borderColor: "#D9E2EF", borderRadius: 16, borderWidth: 1, height: 60, resizeMode: "contain", width: 60 },
  schoolIdentityCopy: { flex: 1 },
  content: { padding: 18, paddingBottom: 126, gap: 10 },
  createdBy: { color: "#8290A5", fontSize: 11, lineHeight: 16, fontWeight: "600", textAlign: "center", marginTop: 10, marginBottom: 8 },
  hero: { padding: 20, borderRadius: 22, backgroundColor: "#102A43", overflow: "hidden" },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#1D4ED8" },
  heroDate: { color: "#D9E7FF", fontSize: 14, fontWeight: "700" },
  heroTitle: { color: "#FFFFFF", fontSize: 23, lineHeight: 29, fontWeight: "800", marginTop: 18, letterSpacing: -0.3 },
  heroText: { color: "#C9D8EC", fontSize: 14, lineHeight: 20, marginTop: 6 },
  heroButton: { marginTop: 18, alignSelf: "flex-start" },
  syncCard: { flexDirection: "row", alignItems: "center", gap: 11, padding: 14 },
  syncIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#E7EFFD" },
  syncCopy: { flex: 1 },
  syncTitle: { color: "#102A43", fontSize: 14, lineHeight: 19, fontWeight: "800" },
  syncDetail: { color: "#62738C", fontSize: 11, lineHeight: 15, marginTop: 2 },
  syncButton: { backgroundColor: "#1D4ED8", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  syncButtonPressed: { opacity: 0.72 },
  syncButtonText: { color: "#FFFFFF", fontSize: 12, lineHeight: 16, fontWeight: "800" },
  roleConfirmCard: { backgroundColor: "#F1F5FF", borderColor: "#BFD3F5", borderRadius: 16, borderWidth: 1, gap: 7, padding: 14 },
  roleConfirmTop: { alignItems: "center", flexDirection: "row", gap: 10 },
  roleConfirmIcon: { alignItems: "center", backgroundColor: "#1D4ED8", borderRadius: 11, height: 36, justifyContent: "center", width: 36 },
  roleConfirmHeading: { flex: 1, gap: 1 },
  roleConfirmEyebrow: { color: "#486581", fontSize: 9, fontWeight: "800", letterSpacing: 0.8 },
  roleConfirmTitle: { color: "#102A43", fontSize: 16, fontWeight: "800", lineHeight: 20 },
  roleConfirmClose: { alignItems: "center", borderRadius: 9, height: 32, justifyContent: "center", width: 32 },
  roleConfirmEmail: { color: "#1D4ED8", fontSize: 12, fontWeight: "800", marginLeft: 46 },
  roleConfirmScope: { color: "#334E68", fontSize: 12, lineHeight: 17, marginLeft: 46 },
  permissionList: { backgroundColor: "#FFFFFF", borderRadius: 11, gap: 6, marginTop: 3, padding: 10 },
  permissionLine: { alignItems: "flex-start", flexDirection: "row", gap: 7 },
  permissionText: { color: "#334E68", flex: 1, fontSize: 11, lineHeight: 16 },
  accessCard: { alignItems: "flex-start", flexDirection: "row", gap: 11, padding: 14 },
  accessCopy: { flex: 1 },
  accessTitle: { color: "#102A43", fontSize: 14, fontWeight: "800", lineHeight: 19 },
  principalAccessTitle: { color: "#1D4ED8", fontSize: 22, lineHeight: 28, letterSpacing: 1.5, fontWeight: "900" },
  accessDetail: { color: "#486581", fontSize: 12, lineHeight: 17, marginTop: 2 },
  logoutButton: { alignItems: "center", backgroundColor: "#FDECEC", borderRadius: 10, flexDirection: "row", gap: 4, paddingHorizontal: 9, paddingVertical: 8 },
  logoutText: { color: "#B91C1C", fontSize: 11, fontWeight: "800" },
  overviewLabel: { color: "#62738C", fontSize: 11, lineHeight: 14, fontWeight: "800", letterSpacing: 1.1, marginTop: 3 },
  metricsRow: { flexDirection: "row", gap: 9 },
  metricCard: { flex: 1, minHeight: 147, backgroundColor: "#FFFFFF", borderColor: "#E4EAF3", borderWidth: 1, borderRadius: 16, padding: 12 },
  metricIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  metricValue: { color: "#102A43", fontSize: 21, lineHeight: 26, fontWeight: "800", marginTop: 12 },
  metricLabel: { color: "#334E68", fontSize: 12, lineHeight: 16, fontWeight: "700", marginTop: 1 },
  metricDetail: { color: "#8290A5", fontSize: 11, lineHeight: 14, marginTop: 2 },
  quickCard: { paddingVertical: 4 },
  quickCardDesktop: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch", paddingHorizontal: 8, paddingVertical: 8 },
  attendanceSectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 5, marginBottom: 3 },
  sectionTitle: { color: "#102A43", fontSize: 18, lineHeight: 23, fontWeight: "800" },
  sectionSubtitle: { color: "#62738C", fontSize: 12, lineHeight: 17, marginTop: 1 },
  datePill: { backgroundColor: "#E7EFFD", borderRadius: 9, paddingHorizontal: 9, paddingVertical: 5 },
  datePillText: { color: "#1D4ED8", fontSize: 11, lineHeight: 14, fontWeight: "800" },
  classGridRow: { gap: 10 },
  classRowDesktop: { flex: 1, marginBottom: 0 },
  classRow: { minHeight: 70, backgroundColor: "#FFFFFF", borderColor: "#E4EAF3", borderWidth: 1, borderRadius: 15, flexDirection: "row", alignItems: "center", gap: 11, marginBottom: 2, paddingHorizontal: 13, paddingVertical: 10 },
  classIndicator: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  classIndicatorRecorded: { backgroundColor: "#EAF7EE" },
  classIndicatorPending: { backgroundColor: "#F3F7FC" },
  classIndicatorText: { fontSize: 12, lineHeight: 15, fontWeight: "800" },
  classIndicatorTextRecorded: { color: "#15803D" },
  classIndicatorTextPending: { color: "#62738C" },
  classCopy: { flex: 1 },
  classTitle: { color: "#102A43", fontSize: 15, lineHeight: 20, fontWeight: "800" },
  classDetail: { color: "#62738C", fontSize: 12, lineHeight: 17, marginTop: 1 },
  rateBadge: { backgroundColor: "#EAF7EE", borderRadius: 9, paddingHorizontal: 8, paddingVertical: 5 },
  rateBadgeText: { color: "#15803D", fontSize: 12, lineHeight: 15, fontWeight: "800" },
  followUpCard: { gap: 7, marginTop: 8, padding: 14 },
  followUpHeading: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 2 },
  followUpTitle: { color: "#7C2D12", fontSize: 15, lineHeight: 20, fontWeight: "800" },
  followUpRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  followUpName: { color: "#334E68", flex: 1, fontSize: 12, lineHeight: 17, fontWeight: "600" },
  followUpStat: { color: "#B45309", fontSize: 12, lineHeight: 17, fontWeight: "800" },
  quickTitle: { color: "#102A43", fontSize: 18, lineHeight: 23, fontWeight: "800", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  quickTitleDesktop: { width: "100%", paddingHorizontal: 10, paddingTop: 8 },
  quickAction: { minHeight: 72, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 12 },
  quickActionDesktop: { width: "50%", minHeight: 82, paddingHorizontal: 10, gap: 10 },
  actionDivider: { borderBottomWidth: 1, borderBottomColor: "#E7EDF6" },
  actionPressed: { opacity: 0.68 },
  quickIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#E7EFFD" },
  quickCopy: { flex: 1 },
});
