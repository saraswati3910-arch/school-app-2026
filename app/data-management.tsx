import { useRouter } from "expo-router";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, schoolStyles } from "@/components/school-ui";
import { exportSchoolBackupFile, pickAndReadSchoolBackup } from "@/lib/school-backup";
import { parseSchoolBackup } from "@/lib/school-backup-core";
import { parseSchoolState } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

export default function DataManagementScreen() {
  const router = useRouter();
  const { access, replaceState, schoolIdentity, state, cloudSync } = useSchoolData();
  const cloudIsReady = cloudSync.status === "synced" && !cloudSync.isSyncing;
  const backups = trpc.schoolBackups.list.useQuery(undefined, { enabled: access.isAdministrator, refetchInterval: 30000, retry: false });
  const utils = trpc.useUtils();
  const createCloudBackup = trpc.schoolBackups.create.useMutation();
  const restoreCloudBackup = trpc.schoolBackups.restore.useMutation();

  const exportBackup = async () => {
    try {
      await exportSchoolBackupFile(state, schoolIdentity.name, schoolIdentity.address);
      Alert.alert("Backup ready", "Save this JSON file somewhere safe. It contains the school register and should not be shared publicly.");
    } catch (error) {
      Alert.alert("Backup failed", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const restoreFileBackup = async () => {
    if (!cloudIsReady) {
      Alert.alert("Sync before restoring", "First sync this device with the Cloud register. This prevents any unsynced school updates from being lost.");
      return;
    }
    try {
      const raw = await pickAndReadSchoolBackup();
      if (!raw) return;
      const restored = parseSchoolBackup(raw);
      Alert.alert(
        "Restore this school register?",
        `The validated backup contains ${restored.students.length} students, ${restored.teachers.length} teachers, and ${restored.attendanceRecords.length} attendance records. The current Cloud register will first be saved as a safety backup, then this file will replace it.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Restore Cloud register", style: "destructive", onPress: () => {
            void restoreCloudBackup.mutateAsync({ state: restored }).then((result) => {
              replaceState(parseSchoolState(result.state));
              void utils.schoolBackups.list.invalidate();
              Alert.alert("Restore complete", "The school register was restored to Cloud. The previous Cloud data was kept as a pre-restore backup.");
            }).catch((error) => Alert.alert("Restore failed", error instanceof Error ? error.message : "The backup could not be restored."));
          } },
        ],
      );
    } catch (error) {
      Alert.alert("Restore failed", error instanceof Error ? error.message : "The backup could not be restored.");
    }
  };

  const makeCloudBackup = async () => {
    if (!cloudIsReady) {
      Alert.alert("Sync before backup", "First sync this device with the Cloud register. A Cloud backup contains the latest saved server data.");
      return;
    }
    try {
      const result = await createCloudBackup.mutateAsync();
      await utils.schoolBackups.list.invalidate();
      Alert.alert("Cloud backup saved", `Backup #${result.id} was saved securely in the school workspace.`);
    } catch (error) {
      Alert.alert("Backup failed", error instanceof Error ? error.message : "The cloud backup could not be created.");
    }
  };

  const restoreSavedBackup = (id: number, createdAt: Date | string, backupType: string) => {
    if (!cloudIsReady) {
      Alert.alert("Sync before restoring", "First sync this device with the Cloud register. This prevents any unsynced school updates from being lost.");
      return;
    }
    Alert.alert(
      "Restore saved Cloud backup?",
      `Restore the ${backupType} backup from ${new Date(createdAt).toLocaleString()}? The current Cloud register will first be preserved as a pre-restore backup.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Restore", style: "destructive", onPress: () => {
          void restoreCloudBackup.mutateAsync({ backupId: id }).then((result) => {
            replaceState(parseSchoolState(result.state));
            void utils.schoolBackups.list.invalidate();
            Alert.alert("Restore complete", "The selected Cloud backup has been restored.");
          }).catch((error) => Alert.alert("Restore failed", error instanceof Error ? error.message : "The backup could not be restored."));
        } },
      ],
    );
  };

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={schoolStyles.formContent}>
        <View style={styles.header}>
          <AppButton compact icon="arrow-back" label="Back" onPress={() => router.back()} variant="secondary" />
          <Text style={schoolStyles.pageTitle}>Data safety</Text>
          <Text style={schoolStyles.pageSubtitle}>Keep a private copy of the school register and restore it only on an authorized device.</Text>
        </View>
        {!access.isAdministrator ? (
          <View style={styles.notice}><Text style={styles.noticeTitle}>Administrator access required</Text><Text style={styles.noticeText}>Only the school administrator can export or restore the complete register because it contains student and family information.</Text></View>
        ) : (
          <>
            <View style={schoolStyles.card}>
              <Text style={styles.cardTitle}>Current register</Text>
              <Text style={styles.cardText}>{state.students.length} students · {state.teachers.length} teachers · {state.attendanceRecords.length} attendance records · {state.examRecords.length} exam records</Text>
            </View>
            <View style={schoolStyles.card}>
              <Text style={styles.cardTitle}>Cloud sync status</Text>
              <Text style={styles.cardText}>{cloudSync.detail}</Text>
              {!cloudIsReady ? <AppButton compact icon="sync" label={cloudSync.isSyncing ? "Syncing…" : "Sync now before backup / restore"} onPress={() => void cloudSync.syncNow()} variant="secondary" /> : <Text style={styles.readyText}>Cloud register is synchronized on this device.</Text>}
            </View>
            <View style={schoolStyles.card}>
              <Text style={styles.cardTitle}>Export a backup</Text>
              <Text style={styles.cardText}>Download an offline JSON copy of students, staff, attendance, routines, proxy assignments, subjects, marks, and assessment records. Keep it private.</Text>
              <AppButton icon="file-download" label="Download school backup" onPress={() => void exportBackup()} />
            </View>
            <View style={schoolStyles.card}>
              <Text style={styles.cardTitle}>Cloud backup</Text>
              <Text style={styles.cardText}>Save the latest server-side school register, not an older copy from this phone. Only school administrators can list or restore it. Automatic safety snapshots are also created before the first register write after 24 hours. The newest 50 backups are retained.</Text>
              <AppButton disabled={!cloudIsReady || createCloudBackup.isPending} icon="cloud-upload" label={createCloudBackup.isPending ? "Saving cloud backup…" : "Create cloud backup now"} onPress={() => void makeCloudBackup()} />
              <Text style={styles.listTitle}>Recent Cloud backups</Text>
              {(backups.data ?? []).length === 0 ? <Text style={styles.cardText}>No Cloud backups are recorded yet.</Text> : (backups.data ?? []).map((item) => (
                <View key={item.id} style={styles.backupRow}>
                  <View style={styles.backupCopy}>
                    <Text style={styles.backupTitle}>#{item.id} · {item.backupType.replace("-", " ")}</Text>
                    <Text style={styles.backupDate}>{new Date(item.createdAt).toLocaleString()} · {item.createdByEmail}</Text>
                  </View>
                  <AppButton compact disabled={!cloudIsReady || restoreCloudBackup.isPending} icon="restore" label="Restore" onPress={() => restoreSavedBackup(item.id, item.createdAt, item.backupType)} variant="secondary" />
                </View>
              ))}
            </View>
            <View style={schoolStyles.card}>
              <Text style={styles.cardTitle}>Restore a backup</Text>
              <Text style={styles.cardText}>Choose a backup file from this device. It is validated first, then the current Cloud register is saved before the selected file replaces it.</Text>
              <AppButton disabled={!cloudIsReady || restoreCloudBackup.isPending} icon="restore" label="Restore school backup" onPress={() => void restoreFileBackup()} variant="secondary" />
            </View>
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8, marginBottom: 8 },
  readyText: { color: "#166534", fontSize: 12, fontWeight: "800" },
  listTitle: { color: "#334E68", fontSize: 12, fontWeight: "800", marginTop: 14, marginBottom: 7 },
  backupRow: { alignItems: "center", flexDirection: "row", gap: 8, borderTopWidth: 1, borderTopColor: "#E7EDF6", paddingVertical: 10 },
  backupCopy: { flex: 1 },
  backupTitle: { color: "#102A43", fontSize: 12, fontWeight: "800" },
  backupDate: { color: "#62738C", fontSize: 10, lineHeight: 14, marginTop: 3 },
  cardTitle: { color: "#102A43", fontSize: 16, lineHeight: 21, fontWeight: "800" },
  cardText: { color: "#486581", fontSize: 13, lineHeight: 19, marginBottom: 14, marginTop: 5 },
  notice: { backgroundColor: "#FFF7E6", borderColor: "#F6D58B", borderRadius: 16, borderWidth: 1, padding: 15 },
  noticeTitle: { color: "#92400E", fontSize: 15, fontWeight: "800" },
  noticeText: { color: "#78350F", fontSize: 13, lineHeight: 18, marginTop: 5 },
});
