import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, Field, schoolStyles } from "@/components/school-ui";
import { setActiveWorkspaceKey } from "@/lib/active-workspace";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

export default function WorkspacesScreen() {
  const router = useRouter();
  const { access } = useSchoolData();
  const utils = trpc.useUtils();
  const workspacesQuery = trpc.schoolWorkspaces.list.useQuery(undefined, { enabled: access.isAdministrator, retry: false });
  const createWorkspace = trpc.schoolWorkspaces.create.useMutation({ onSuccess: () => void utils.schoolWorkspaces.list.invalidate() });
  const [schoolName, setSchoolName] = useState("");
  const [workspaceKey, setWorkspaceKey] = useState("");
  const [address, setAddress] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [adminEmail, setAdminEmail] = useState(access.email ?? "");
  const selectedKey = access.workspaceKey;
  const workspaces = workspacesQuery.data ?? [];
  const keyHint = useMemo(() => schoolName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), [schoolName]);

  if (!access.isAdministrator) {
    return <ScreenContainer><EmptyState icon="lock" title="Administrator access required" message="Only administrators can create or switch school workspaces." /></ScreenContainer>;
  }

  const create = async () => {
    const key = workspaceKey.trim() || keyHint;
    if (!schoolName.trim() || !key || !adminEmail.trim()) {
      Alert.alert("Complete the school details", "School name, workspace key, and administrator Gmail are required.");
      return;
    }
    try {
      const workspace = await createWorkspace.mutateAsync({ workspaceKey: key, schoolName, address: address || undefined, logoUrl: logoUrl || undefined, adminEmail });
      await setActiveWorkspaceKey(workspace.workspaceKey);
      Alert.alert("School workspace created", `${workspace.schoolName} is ready. The selected workspace will load after you continue.`, [{ text: "Continue", onPress: () => router.replace("/") }]);
      setSchoolName(""); setWorkspaceKey(""); setAddress(""); setLogoUrl("");
    } catch (error) {
      Alert.alert("Could not create workspace", error instanceof Error ? error.message : "Please check the details and try again.");
    }
  };

  const switchWorkspace = async (key: string) => {
    if (key === selectedKey) return;
    await setActiveWorkspaceKey(key);
    router.replace("/");
  };

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <FlatList
        contentContainerStyle={schoolStyles.listContent}
        data={workspaces}
        keyExtractor={(item) => String(item.workspace.id)}
        ListHeaderComponent={<View style={styles.header}><AppButton compact icon="arrow-back" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/")} variant="outline" /><Text style={schoolStyles.pageTitle}>School workspaces</Text><Text style={schoolStyles.pageSubtitle}>Create schools and switch between only the workspaces assigned to your Gmail.</Text><View style={[schoolStyles.card, styles.formCard]}><Text style={styles.formTitle}>Create another school</Text><Field label="School name" onChangeText={setSchoolName} placeholder="Example Secondary School" value={schoolName} /><Field autoCapitalize="none" label="Workspace key" onChangeText={setWorkspaceKey} placeholder={keyHint || "example-secondary-school"} value={workspaceKey} /><Text style={styles.helper}>Use lowercase letters, numbers, and hyphens. This key is permanent.</Text><Field label="Address" multiline onChangeText={setAddress} placeholder="School address" value={address} /><Field autoCapitalize="none" keyboardType="email-address" label="Initial administrator Gmail" onChangeText={setAdminEmail} placeholder="admin@example.com" value={adminEmail} /><Field autoCapitalize="none" keyboardType="url" label="Logo URL (optional)" onChangeText={setLogoUrl} placeholder="https://…" value={logoUrl} /><AppButton disabled={createWorkspace.isPending} icon="add-business" label={createWorkspace.isPending ? "Creating…" : "Create school workspace"} onPress={() => void create()} /></View><Text style={styles.sectionTitle}>Your school workspaces</Text></View>}
        ListEmptyComponent={<EmptyState icon="domain" title="No workspaces found" message="Create a school workspace to begin." />}
        renderItem={({ item }) => <View style={[schoolStyles.card, styles.workspaceCard]}><View style={styles.copy}><Text style={styles.schoolName}>{item.workspace.schoolName}</Text><Text style={styles.address}>{item.workspace.address || "Address not added"}</Text><Text style={styles.role}>Your role: {item.member.role}</Text></View>{item.workspace.workspaceKey === selectedKey ? <View style={styles.active}><Text style={styles.activeText}>Current school</Text></View> : <AppButton compact icon="login" label="Switch" onPress={() => void switchWorkspace(item.workspace.workspaceKey)} variant="secondary" />}</View>}
        showsVerticalScrollIndicator={false}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8, marginBottom: 4 },
  formCard: { gap: 10, marginTop: 4 },
  formTitle: { color: "#102A43", fontSize: 17, fontWeight: "800" },
  helper: { color: "#62738C", fontSize: 12, lineHeight: 17, marginTop: -4 },
  sectionTitle: { color: "#102A43", fontSize: 17, fontWeight: "800", marginTop: 5 },
  workspaceCard: { alignItems: "center", flexDirection: "row", gap: 12, justifyContent: "space-between" },
  copy: { flex: 1, gap: 3 },
  schoolName: { color: "#102A43", fontSize: 16, fontWeight: "800" },
  address: { color: "#62738C", fontSize: 13, lineHeight: 18 },
  role: { color: "#1D4ED8", fontSize: 12, fontWeight: "700", textTransform: "capitalize" },
  active: { backgroundColor: "#EAF7EE", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7 },
  activeText: { color: "#15803D", fontSize: 11, fontWeight: "800" },
});
