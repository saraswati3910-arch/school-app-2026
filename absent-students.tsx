import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { Alert, FlatList, Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, schoolStyles } from "@/components/school-ui";
import { getClassLabel, getTodayKey } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

export default function AbsentStudentsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const { state, schoolIdentity, access } = useSchoolData();
  const date = typeof params.date === "string" && params.date ? params.date : getTodayKey();
  const canCallGuardians = access.role !== "guardian" && !access.sharedGuest;
  const contacts = trpc.schoolAttendance.absentContacts.useQuery({ date }, { enabled: canCallGuardians, retry: false });
  const recordByClass = useMemo(() => new Map(state.attendanceRecords.filter((record) => record.date === date).map((record) => [record.classNumber, record])), [date, state.attendanceRecords]);
  const absentStudents = useMemo(
    () => state.students
      .filter((student) => recordByClass.get(student.classNumber)?.marks[student.id] === "absent")
      .sort((left, right) => left.classNumber - right.classNumber || left.fullName.localeCompare(right.fullName)),
    [recordByClass, state.students],
  );
  const callContacts = useMemo(() => new Map((contacts.data ?? []).map((item) => [item.studentId, item.guardianPhone])), [contacts.data]);

  const callGuardian = async (studentId: string, name: string) => {
    const phone = callContacts.get(studentId);
    if (!phone) {
      Alert.alert("Phone not available", `No guardian phone has been saved for ${name}.`);
      return;
    }
    try {
      await Linking.openURL(`tel:${phone}`);
    } catch {
      Alert.alert("Call unavailable", "This device cannot open the phone dialer.");
    }
  };

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <View style={schoolStyles.page}>
        <FlatList
          contentContainerStyle={schoolStyles.listContent}
          data={absentStudents}
          keyExtractor={(student) => student.id}
          ListEmptyComponent={<EmptyState icon="person-off" title="No absent students" message={`No absent students were saved for ${date}.`} />}
          ListHeaderComponent={
            <View style={styles.header}>
              <AppButton compact icon="arrow-back" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/")} variant="outline" />
              <View>
                <Text style={schoolStyles.pageTitle}>Absent students</Text>
                <Text style={schoolStyles.pageSubtitle}>{schoolIdentity.name} · B.S. {date}</Text>
              </View>
              <View style={styles.summary}><MaterialIcons color="#B91C1C" name="person-off" size={21} /><Text style={styles.summaryText}>{absentStudents.length} student{absentStudents.length === 1 ? "" : "s"} marked absent</Text></View>
              <View style={styles.note}><Text style={styles.noteText}>{canCallGuardians ? "Tap the phone button to call the saved guardian number. The number is not displayed in the app." : "Guardian accounts can view the absent-student list, but contact phone actions are hidden."}</Text></View>
            </View>
          }
          renderItem={({ item }) => {
            const record = recordByClass.get(item.classNumber);
            const reason = record?.absenceReasons?.[item.id];
            const canCall = canCallGuardians && Boolean(callContacts.get(item.id));
            return <View style={[schoolStyles.card, styles.row]}><View style={styles.avatar}><Text style={styles.avatarText}>{item.fullName.slice(0, 1).toUpperCase()}</Text></View><View style={styles.copy}><Text style={schoolStyles.itemTitle}>{item.fullName}</Text><Text style={schoolStyles.itemSubtitle}>{getClassLabel(item.classNumber)}{reason ? ` · ${reason}` : ""}</Text></View>{canCallGuardians ? <Pressable accessibilityLabel={`Call guardian for ${item.fullName}`} disabled={!canCall || contacts.isFetching} onPress={() => void callGuardian(item.id, item.fullName)} style={({ pressed }) => [styles.callButton, !canCall && styles.callButtonDisabled, pressed && styles.pressed]}><MaterialIcons color={canCall ? "#FFFFFF" : "#8290A5"} name="phone" size={19} /></Pressable> : null}</View>;
          }}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 14, marginBottom: 2 },
  summary: { alignItems: "center", backgroundColor: "#FDECEC", borderRadius: 14, flexDirection: "row", gap: 9, padding: 13 },
  summaryText: { color: "#991B1B", fontSize: 14, fontWeight: "800" },
  note: { backgroundColor: "#FFF7E6", borderColor: "#F6D79B", borderRadius: 13, borderWidth: 1, padding: 12 },
  noteText: { color: "#7A4A00", fontSize: 12, lineHeight: 17 },
  row: { alignItems: "center", flexDirection: "row", gap: 11, minHeight: 72, padding: 13 },
  avatar: { alignItems: "center", backgroundColor: "#FDECEC", borderRadius: 17, height: 38, justifyContent: "center", width: 38 },
  avatarText: { color: "#B91C1C", fontSize: 16, fontWeight: "800" },
  copy: { flex: 1 },
  callButton: { alignItems: "center", backgroundColor: "#15803D", borderRadius: 20, height: 40, justifyContent: "center", width: 40 },
  callButtonDisabled: { backgroundColor: "#EEF2F7" },
  pressed: { opacity: 0.68 },
});
