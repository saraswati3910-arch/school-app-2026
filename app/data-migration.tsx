import { useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, schoolStyles } from "@/components/school-ui";
import { useSchoolData } from "@/lib/school-store";
import { parseLegacyBackup, planLegacyImport, type LegacyImportPlan } from "@/lib/legacy-import";
import { parseSchoolState } from "@/lib/school-data";
import { trpc } from "@/lib/trpc";

type PendingImport = {
  name: string;
  state: ReturnType<typeof parseLegacyBackup>["state"];
  sourceFingerprint: string;
  plan: LegacyImportPlan;
};

const LABELS: Record<string, string> = {
  students: "Students",
  teachers: "Teachers",
  attendanceRecords: "Attendance days",
  proxyAssignments: "Proxy assignments",
  routineEntries: "Routine entries",
  examSubjects: "Exam subjects",
  examRecords: "Exam result records",
  continuousAssessments: "Continuous assessment records",
  marksPermissions: "Marks permissions",
  assessmentPermissions: "Assessment permissions",
  promotionHistory: "Promotion history",
  activityEntries: "Activity history",
  feeHeads: "Fee categories",
  classFeeStructures: "Class fee structures",
  studentFeeAdjustments: "Student fee adjustments",
  feePayments: "Fee payments",
};

export default function DataMigrationScreen() {
  const router = useRouter();
  const { access, state, replaceState, cloudSync } = useSchoolData();
  const importLegacy = trpc.schoolBackups.importLegacy.useMutation();
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState("");

  const countRows = useMemo(() => Object.entries(pending?.plan.counts ?? {})
    .filter(([, value]) => value.added > 0 || value.matched > 0)
    .map(([key, value]) => ({ key, label: LABELS[key] ?? key, ...value })), [pending]);

  const chooseBackup = async () => {
    if (!access.isAdministrator || busy) return;
    setErrorText("");
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ["application/json", ".json"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      if (!asset.name.toLocaleLowerCase().endsWith(".json")) {
        throw new Error("Please choose the old app's .json backup file.");
      }
      const jsonText = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
      const parsed = parseLegacyBackup(jsonText);
      const plan = planLegacyImport(state, parsed.state, parsed.sourceFingerprint);
      setPending({ name: asset.name, state: parsed.state, sourceFingerprint: parsed.sourceFingerprint, plan });
    } catch (error) {
      setPending(null);
      setErrorText(error instanceof Error ? error.message : "The backup could not be read.");
    }
  };

  const confirmImport = async () => {
    if (!pending || busy || !access.isAdministrator) return;
    if (!cloudSync.isAuthenticated) {
      Alert.alert("Admin cloud login required", "Sign in using the school administrator account and sync the register before importing old-app data.");
      return;
    }
    if (pending.plan.totalAdded === 0 && (state.legacyImportSources ?? []).includes(pending.sourceFingerprint)) {
      Alert.alert("Already imported", "This exact backup file has already been imported. No records were changed.");
      return;
    }
    setBusy(true);
    setErrorText("");
    try {
      const result = await importLegacy.mutateAsync({
        currentState: state,
        legacyState: pending.state,
        sourceFingerprint: pending.sourceFingerprint,
      });
      replaceState(parseSchoolState(result.state));
      await cloudSync.syncNow();
      const message = result.alreadyImported
        ? "This exact backup was already imported. No duplicate records were added."
        : "Old records have been merged. Existing school records were kept, and a pre-import cloud backup was created.";
      Alert.alert("Import finished", message + "\n\nAdded: " + result.totalAdded + "\nMatched / already present: " + result.totalMatched + (result.backupId ? "\nCloud backup ID: " + result.backupId : ""));
      setPending(null);
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Import failed. The original backup file has not been changed.");
    } finally {
      setBusy(false);
    }
  };

  if (!access.isAdministrator || access.sharedGuest) {
    return <ScreenContainer><EmptyState icon="lock" title="Administrator access required" message="Only the school administrator can import legacy data. The old app and its data are not changed by this tool." /></ScreenContainer>;
  }

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppButton compact icon="arrow-back" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/accounting" as never)} variant="outline" />
        <Text style={schoolStyles.pageTitle}>Old app data migration</Text>
        <Text style={schoolStyles.pageSubtitle}>Bring records from the previous school app into this workspace without replacing the current register.</Text>

        <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>Before importing</Text>
          <Text style={styles.body}>1. Export or download a JSON backup from the old app. Keep that original file unchanged.</Text>
          <Text style={styles.body}>2. Choose the backup file here. The app will read it and show a preview before importing.</Text>
          <Text style={styles.body}>3. The server creates a cloud backup of the current register, then merges the old records.</Text>
          <Text style={styles.body}>Existing records are not deleted. When IDs collide, the old record is kept under a separate legacy ID. Matching students, attendance and marks are linked carefully; current values take priority where both versions already contain the same field.</Text>
          <AppButton icon="folder-open" label="Choose old app JSON backup" onPress={() => void chooseBackup()} disabled={busy || importLegacy.isPending} />
          {errorText ? <Text style={styles.error}>{errorText}</Text> : null}
        </View>

        {pending ? <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>Import preview</Text>
          <Text style={styles.fileName}>{pending.name}</Text>
          <Text style={styles.hint}>Added records: {pending.plan.totalAdded} · Matched/already present: {pending.plan.totalMatched}</Text>
          {countRows.length ? countRows.map((row) => <View key={row.key} style={styles.countRow}>
            <Text style={styles.body}>{row.label}</Text>
            <Text style={styles.countText}>+{row.added} added · {row.matched} matched</Text>
          </View>) : <Text style={styles.body}>No new records were found in this backup.</Text>}
          <Text style={styles.warning}>Do not delete or uninstall the old app yet. First verify student lists, attendance history, examination marks, and fee records in the new app after import.</Text>
          <AppButton icon="cloud-upload" label={busy || importLegacy.isPending ? "Creating backup and importing…" : "Create backup and import"} onPress={() => void confirmImport()} disabled={busy || importLegacy.isPending || (pending.plan.totalAdded === 0 && pending.plan.totalMatched === 0)} />
          <AppButton compact icon="close" label="Cancel import" onPress={() => setPending(null)} variant="outline" disabled={busy} />
        </View> : null}

        <View style={schoolStyles.card}>
          <Text style={styles.sectionTitle}>What this first importer supports</Text>
          <Text style={styles.body}>It accepts a JSON backup containing the school register structure (or a backup wrapped inside state, schoolState, schoolData, data, or backup). It can merge students, teachers, attendance, routine, proxy, exams, assessment, promotion history, and accounting records.</Text>
          <Text style={styles.body}>If the old app exports Excel, CSV, or a different JSON layout, keep that file and send it for format mapping before importing. Do not try to restore it over the current app.</Text>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, gap: 12 },
  sectionTitle: { color: "#102A43", fontSize: 16, fontWeight: "800", marginBottom: 8 },
  body: { color: "#334E68", fontSize: 13, lineHeight: 20, marginBottom: 8 },
  hint: { color: "#62738C", fontSize: 12, marginVertical: 8 },
  fileName: { color: "#102A43", fontSize: 14, fontWeight: "800" },
  countRow: { alignItems: "center", borderBottomColor: "#E5EAF1", borderBottomWidth: 1, flexDirection: "row", justifyContent: "space-between", paddingVertical: 8 },
  countText: { color: "#166534", fontSize: 12, fontWeight: "700" },
  warning: { backgroundColor: "#FFF7ED", borderRadius: 10, color: "#9A3412", fontSize: 12, lineHeight: 18, marginVertical: 10, padding: 12 },
  error: { color: "#B91C1C", fontSize: 12, lineHeight: 18, marginTop: 10 },
});
