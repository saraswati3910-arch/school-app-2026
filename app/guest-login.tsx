import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, schoolStyles } from "@/components/school-ui";
import { useAuth } from "@/hooks/use-auth";
import * as Auth from "@/lib/_core/auth";
import { setActiveWorkspaceKey } from "@/lib/active-workspace";
import { trpc } from "@/lib/trpc";
import { startOAuthLogin } from "@/constants/oauth";

export default function GuestLoginScreen() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const login = trpc.guestAuth.login.useMutation();
  const bindTeacher = trpc.guestAuth.bindTeacher.useMutation();
  const [loginRole, setLoginRole] = useState<"teacher" | "principal" | "guardian" | "admin">("guardian");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [adminEmail, setAdminEmail] = useState("saraswati3910@gmail.com");
  const [teacherBinding, setTeacherBinding] = useState(false);
  const [teacherEmail, setTeacherEmail] = useState("");
  const [teacherBindingError, setTeacherBindingError] = useState("");

  useEffect(() => {
    void Auth.getGuestCredentials().then((credentials) => {
      if (!credentials) return;
        setUsername(credentials.username);
      setPassword(credentials.password);
      setRememberMe(true);
    });
  }, []);

  useEffect(() => {
    if (isAuthenticated && !teacherBinding) router.replace("/(tabs)");
  }, [isAuthenticated, router, teacherBinding]);

  const submit = async () => {
    if (!username.trim() || !password) {
      Alert.alert("Enter login details", "Enter your school username and password.");
      return;
    }
    try {
      const result = await login.mutateAsync({ username: username.trim(), password, expectedRole: loginRole, ...(loginRole === "admin" ? { adminEmail: adminEmail.trim() } : {}) });
      if (rememberMe) await Auth.setGuestCredentials({ username: username.trim(), password });
      else await Auth.clearGuestCredentials();
      await setActiveWorkspaceKey("shree-saraswati-secondary-school");
      if (loginRole === "teacher" && result.user.loginMethod !== "school-username") setTeacherBinding(true);
      await Auth.setSessionToken(result.sessionToken);
      await Auth.setUserInfo({ ...result.user, lastSignedIn: new Date(result.user.lastSignedIn) });
      if (loginRole === "teacher" && result.user.loginMethod !== "school-username") {
        return;
      }
      router.replace("/(tabs)");
    } catch (error) {
      Alert.alert("Login failed", error instanceof Error ? error.message : "The shared guardian login could not be completed.");
    }
  };

  const submitTeacherBinding = async () => {
    if (!teacherEmail.trim()) {
      setTeacherBindingError("Enter the Gmail that your school administrator assigned to your teacher profile.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(teacherEmail.trim())) {
      setTeacherBindingError("Enter a valid Gmail address, for example teachername@gmail.com.");
      return;
    }
    setTeacherBindingError("");
    try {
      const result = await bindTeacher.mutateAsync({ email: teacherEmail.trim() });
      await Auth.setSessionToken(result.sessionToken);
      await Auth.setUserInfo({ ...result.user, lastSignedIn: new Date(result.user.lastSignedIn) });
      router.replace("/(tabs)");
    } catch {
      setTeacherBindingError("This Gmail was not found in the school’s assigned teacher accounts. Contact the school administrator and ask them to open Staff Management, add this Gmail, and link it to your teacher profile. Then try again.");
    }
  };

  if (teacherBinding) return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}><View style={styles.icon}><MaterialIcons color="#FFFFFF" name="person-search" size={27} /></View><Text style={styles.title}>Identify your teacher account</Text><Text style={styles.subtitle}>Teacher username and password are shared. Enter the Gmail that the administrator assigned to your teacher profile.</Text></View>
        <View style={[schoolStyles.card, styles.formCard]}>
          <View style={styles.fieldGroup}><Text style={styles.label}>Assigned teacher Gmail</Text><TextInput autoCapitalize="none" autoCorrect={false} keyboardType="email-address" onChangeText={(value) => { setTeacherEmail(value); if (teacherBindingError) setTeacherBindingError(""); }} placeholder="yourname@gmail.com" placeholderTextColor="#8290A5" style={[styles.input, teacherBindingError && styles.inputError]} value={teacherEmail} /></View>
          {teacherBindingError ? <View accessibilityRole="alert" style={styles.errorCard}><MaterialIcons color="#B42318" name="error-outline" size={21} /><View style={styles.errorCopy}><Text style={styles.errorTitle}>Gmail could not be identified</Text><Text style={styles.errorText}>{teacherBindingError}</Text><Text style={styles.errorHint}>Your shared Teacher username/password is correct. The problem is only the Gmail assignment.</Text></View></View> : null}
          <AppButton disabled={bindTeacher.isPending} icon="verified-user" label={bindTeacher.isPending ? "Checking…" : "Continue as my teacher profile"} onPress={() => void submitTeacherBinding()} />
          <Text style={styles.bindingNote}>Only a Gmail assigned by Admin in Staff Management will be accepted. Your linked name and permissions will appear after verification.</Text>
        </View>
      </ScrollView>
    </ScreenContainer>
  );

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace("/")} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
          <MaterialIcons color="#1D4ED8" name="arrow-back" size={20} />
          <Text style={styles.backText}>Back to dashboard</Text>
        </Pressable>
        <View style={styles.hero}>
          <View style={styles.icon}><MaterialIcons color="#FFFFFF" name="lock" size={27} /></View>
          <Text style={styles.title}>School login</Text>
          <Text style={styles.subtitle}>Choose your school role and enter the username and password provided by the school. Gmail login remains available as a backup.</Text>
        </View>
        <View style={[schoolStyles.card, styles.formCard]}>
          <Text style={styles.formTitle}>Sign in as</Text>
          <View style={styles.roleRow}>{([{ label: "Teacher", value: "teacher", icon: "school" }, { label: "Principal", value: "principal", icon: "account-balance" }, { label: "Guardian", value: "guardian", icon: "family-restroom" }, { label: "Admin", value: "admin", icon: "admin-panel-settings" }] as const).map((role) => <Pressable key={role.value} accessibilityRole="button" onPress={() => { setLoginRole(role.value); setUsername(""); setPassword(""); }} style={({ pressed }) => [styles.roleButton, loginRole === role.value && styles.roleButtonActive, pressed && styles.pressed]}><MaterialIcons color={loginRole === role.value ? "#FFFFFF" : "#1D4ED8"} name={role.icon} size={18} /><Text style={[styles.roleText, loginRole === role.value && styles.roleTextActive]}>{role.label}</Text></Pressable>)}</View>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Username</Text>
            <TextInput autoCapitalize="none" autoCorrect={false} onChangeText={setUsername} placeholder={`${loginRole} username`} placeholderTextColor="#8290A5" style={styles.input} value={username} />
          </View>
          {loginRole === "admin" ? <View style={styles.fieldGroup}>
            <Text style={styles.label}>Admin Gmail / account identification</Text>
            <TextInput autoCapitalize="none" autoCorrect={false} keyboardType="email-address" onChangeText={setAdminEmail} placeholder="saraswati3910@gmail.com" placeholderTextColor="#8290A5" style={styles.input} value={adminEmail} />
            <Text style={styles.bindingNote}>यो Gmail Admin account सँग जोडिन्छ र cloud sync तथा login activity मा यही account देखिन्छ।</Text>
          </View> : null}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Password</Text>
            <TextInput autoCapitalize="none" autoCorrect={false} onChangeText={setPassword} placeholder="School-provided password" placeholderTextColor="#8290A5" secureTextEntry style={styles.input} value={password} />
          </View>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: rememberMe }} onPress={() => setRememberMe((current) => !current)} style={({ pressed }) => [styles.rememberRow, pressed && styles.pressed]}>
            <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>{rememberMe ? <MaterialIcons color="#FFFFFF" name="check" size={16} /> : null}</View>
            <View style={styles.rememberCopy}><Text style={styles.rememberTitle}>Remember Me</Text><Text style={styles.rememberText}>Keep these credentials securely on this device for the next login.</Text></View>
          </Pressable>
          <AppButton disabled={login.isPending} icon="login" label={login.isPending ? "Signing in…" : `Sign in as ${loginRole}`} onPress={() => void submit()} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            onPress={() => {
              void startOAuthLogin().catch((error) => {
                Alert.alert("Google login failed", error instanceof Error ? error.message : "Please try again.");
              });
            }}
            style={({ pressed }) => [styles.googleLoginButton, pressed && styles.pressed]}
          >
            <MaterialIcons color="#1F2937" name="account-circle" size={21} />
            <Text style={styles.googleLoginText}>Continue with Google</Text>
          </Pressable>
        </View>
        <View style={styles.permissionCard}>
          <Text style={styles.permissionTitle}>{loginRole === "admin" ? "Admin access" : loginRole === "principal" ? "Principal access" : loginRole === "teacher" ? "Teacher access" : "Guardian access"}</Text>
          <Text style={styles.permissionText}>{loginRole === "admin" ? "Full school administration, student updates, attendance, marks, staff, settings, and workspace controls." : loginRole === "principal" ? "All-class attendance, proxy management, and homework posting. Admin settings and account management stay restricted." : loginRole === "teacher" ? "Assigned school viewing and teacher workflows. Editing remains limited by the teacher’s assigned permissions." : "Read-only student names/classes, teacher list, class routine, proxy list, homework, and attendance dashboard."}</Text>
          <Text style={styles.permissionNote}>{loginRole === "guardian" ? "Family details, phone numbers, marks, editing, adding, deleting, and school settings stay hidden." : "Use Gmail backup login if your school has assigned a personal account with different permissions."}</Text>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 44, gap: 16 },
  back: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 7, paddingVertical: 6 },
  backText: { color: "#1D4ED8", fontSize: 14, fontWeight: "800" },
  pressed: { opacity: 0.68 },
  hero: { backgroundColor: "#102A43", borderRadius: 22, gap: 8, padding: 20 },
  icon: { alignItems: "center", backgroundColor: "#1D4ED8", borderRadius: 13, height: 46, justifyContent: "center", width: 46 },
  title: { color: "#FFFFFF", fontSize: 25, fontWeight: "800", lineHeight: 31, marginTop: 7 },
  subtitle: { color: "#D9E7FF", fontSize: 14, lineHeight: 20 },
  formCard: { gap: 15 },
  googleLoginButton: { alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "#C4D8F7", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 9, justifyContent: "center", minHeight: 48, paddingHorizontal: 14 },
  googleLoginText: { color: "#1F2937", fontSize: 14, fontWeight: "800" },
  formTitle: { color: "#102A43", fontSize: 17, fontWeight: "800" },
  roleRow: { flexDirection: "row", gap: 7, flexWrap: "wrap" },
  roleButton: { alignItems: "center", borderColor: "#C4D8F7", borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 5, paddingHorizontal: 10, paddingVertical: 9 },
  roleButtonActive: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  roleText: { color: "#1D4ED8", fontSize: 13, fontWeight: "800" },
  roleTextActive: { color: "#FFFFFF" },
  fieldGroup: { gap: 7 },
  label: { color: "#334E68", fontSize: 13, fontWeight: "700" },
  input: { backgroundColor: "#F8FAFD", borderColor: "#D9E2EF", borderRadius: 12, borderWidth: 1, color: "#102A43", fontSize: 16, minHeight: 48, paddingHorizontal: 13 },
  inputError: { backgroundColor: "#FFF8F7", borderColor: "#F4A29A" },
  rememberRow: { alignItems: "center", flexDirection: "row", gap: 10, paddingVertical: 2 },
  checkbox: { alignItems: "center", borderColor: "#AAB8CC", borderRadius: 5, borderWidth: 1.5, height: 22, justifyContent: "center", width: 22 },
  checkboxChecked: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  rememberCopy: { flex: 1, gap: 2 },
  rememberTitle: { color: "#334E68", fontSize: 13, fontWeight: "800" },
  rememberText: { color: "#62738C", fontSize: 11, lineHeight: 15 },
  permissionCard: { backgroundColor: "#E7EFFD", borderColor: "#C4D8F7", borderRadius: 16, borderWidth: 1, gap: 7, padding: 15 },
  permissionTitle: { color: "#1E3A8A", fontSize: 14, fontWeight: "800" },
  permissionText: { color: "#274C77", fontSize: 13, lineHeight: 19 },
  permissionNote: { color: "#486581", fontSize: 12, lineHeight: 17 },
  bindingNote: { color: "#486581", fontSize: 12, lineHeight: 17 },
  errorCard: { alignItems: "flex-start", backgroundColor: "#FFF1F0", borderColor: "#F4A29A", borderRadius: 13, borderWidth: 1, flexDirection: "row", gap: 9, padding: 12 },
  errorCopy: { flex: 1, gap: 4 },
  errorTitle: { color: "#8F1D14", fontSize: 13, fontWeight: "800" },
  errorText: { color: "#8F1D14", fontSize: 12, lineHeight: 17 },
  errorHint: { color: "#A33A30", fontSize: 11, lineHeight: 16 },
});
