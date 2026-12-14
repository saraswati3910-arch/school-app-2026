import { useRouter } from "expo-router";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, schoolStyles } from "@/components/school-ui";
import { exportSchoolBackupFile, pickAndReadSchoolBackup } from "@/lib/school-backup";
import { parseSchoolBackup } from "@/lib/school-backup-core";
import { useSchoolData } from "@/lib/school-store";

export default function DataManagementScreen() {
  const router = useRouter();
  const { access, replaceState, schoolIdentity, state } = useSchoolData();

  const exportBackup = async () => {
    try {
      await exportSchoolBackupFile(state, schoolIdentity.name, schoolIdentity.address);
      Alert.alert("Backup ready", "Save this JSON file somewhere safe. It contains the school register and should not be shared publicly.");
    } catch (error) {
      Alert.alert("Backup failed", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const restoreBackup = async () => {
    try {
      const raw = await pickAndReadSchoolBackup();
      if (!raw) return;
      const restored = parseSchoolBackup(raw);
      Alert.alert(
        "Replace this device's register?",
        `This will replace the local register with ${restored.students.length} students, ${restored.teachers.length} teachers, and ${restored.attendanceRecords.length} attendance records. Cloud sync will reconcile it after confirmation.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Restore", style: "destructive", onPress: () => { replaceState(restored); Alert.alert("Restore complete", "The school register was restored on this device."); } },
        ],
      );
    } catch (error) {
      Alert.alert("Restore failed", error instanceof Error ? error.message : "The backup could not be restored.");
    }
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
              <Text style={styles.cardTitle}>Export a backup</Text>
              <Text style={styles.cardText}>Creates a validated JSON backup of students, staff, attendance, routines, proxy assignments, subjects, marks, and sync history.</Text>
              <AppButton icon="file-download" label="Download school backup" onPress={() => void exportBackup()} />
            </View>
            <View style={schoolStyles.card}>
              <Text style={styles.cardTitle}>Restore a backup</Text>
              <Text style={styles.cardText}>Choose a backup file from this device. The app validates it and asks for confirmation before replacing local records.</Text>
              <AppButton icon="restore" label="Restore school backup" onPress={() => void restoreBackup()} variant="secondary" />
            </View>
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8, marginBottom: 8 },
  cardTitle: { color: "#102A43", fontSize: 16, lineHeight: 21, fontWeight: "800" },
  cardText: { color: "#486581", fontSize: 13, lineHeight: 19, marginBottom: 14, marginTop: 5 },
  notice: { backgroundColor: "#FFF7E6", borderColor: "#F6D58B", borderRadius: 16, borderWidth: 1, padding: 15 },
  noticeTitle: { color: "#92400E", fontSize: 15, fontWeight: "800" },
  noticeText: { color: "#78350F", fontSize: 13, lineHeight: 18, marginTop: 5 },
});
