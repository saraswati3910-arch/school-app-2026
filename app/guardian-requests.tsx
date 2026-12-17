import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, PillSelector, schoolStyles } from "@/components/school-ui";
import { getClassLabel } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

export default function GuardianRequestsScreen() {
  const router = useRouter();
  const { access, state } = useSchoolData();
  const utils = trpc.useUtils();
  const requestsQuery = trpc.schoolAccess.guardianRequests.useQuery(undefined, { enabled: access.isAdministrator, retry: false });
  const review = trpc.schoolAccess.reviewGuardianRequest.useMutation({
    onSuccess: () => { void utils.schoolAccess.guardianRequests.invalidate(); void utils.schoolAccess.me.invalidate(); },
  });
  const createAllGuardians = trpc.schoolAccess.createAllGuardianAccounts.useMutation();
  const [selectedStudent, setSelectedStudent] = useState<Record<number, string>>({});
  const requests = requestsQuery.data ?? [];

  const candidatesFor = (request: typeof requests[number]) => state.students.filter((student) => (request.requestedClassNumber < 0 || student.classNumber === request.requestedClassNumber) && (!request.requestedStudentName.trim() || student.fullName.toLowerCase().includes(request.requestedStudentName.toLowerCase())));
  const approve = async (id: number) => {
    const studentId = selectedStudent[id];
    if (!studentId) {
      Alert.alert("Select the exact student", "Choose the matching student record before approving this Gmail.");
      return;
    }
    try {
      await review.mutateAsync({ id, status: "approved", studentId });
      Alert.alert("Guardian approved", "This Gmail can now view the linked student’s limited school updates.");
    } catch (error) {
      Alert.alert("Approval failed", error instanceof Error ? error.message : "Please try again.");
    }
  };
  const createGuardianLogins = async () => {
    try {
      const result = await createAllGuardians.mutateAsync();
      Alert.alert(
        "Guardian logins ready",
        `Created: ${result.created}\\nAlready existed: ${result.alreadyHadAccount}\\nCould not create: ${result.failedNames.length}${result.failedNames.length ? `\\n\\n${result.failedNames.slice(0, 8).join(", ")}` : ""}\\n\\nUsername: Student name\\nDefault password: 12345678`,
      );
    } catch (error) {
      Alert.alert("Could not create guardian logins", error instanceof Error ? error.message : "Please try again.");
    }
  };
  const reject = async (id: number) => {
    try {
      await review.mutateAsync({ id, status: "rejected" });
    } catch (error) {
      Alert.alert("Request could not be rejected", error instanceof Error ? error.message : "Please try again.");
    }
  };

  if (!access.isAdministrator) {
    return <ScreenContainer><EmptyState icon="lock" title="Administrator access required" message="Only the school administrator can review guardian Gmail requests." /></ScreenContainer>;
  }

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <FlatList
        contentContainerStyle={schoolStyles.listContent}
        data={requests.filter((request) => request.status === "pending")}
        keyExtractor={(request) => String(request.id)}
        ListEmptyComponent={<EmptyState icon="family-restroom" title="No pending guardian requests" message="New Gmail requests will appear here for student matching and approval." />}
        ListHeaderComponent={<View style={styles.header}><AppButton compact icon="arrow-back" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/")} variant="outline" /><Text style={schoolStyles.pageTitle}>Guardian requests</Text><Text style={schoolStyles.pageSubtitle}>Match each request to the exact student before granting read-only access.</Text><AppButton compact disabled={createAllGuardians.isPending} icon="people" label={createAllGuardians.isPending ? "Creating guardian logins..." : "Create guardian logins for all students"} onPress={() => void createGuardianLogins()} /><Text style={styles.helper}>Creates one read-only guardian login for every active student. Username: student name · Default password: 12345678. Existing accounts are skipped.</Text></View>}
        renderItem={({ item }) => {
          const candidates = candidatesFor(item);
          const options = candidates.map((student) => ({ label: student.fullName, value: student.id }));
          return <View style={[schoolStyles.card, styles.requestCard]}><Text style={styles.email}>{item.email}</Text><Text style={styles.requestText}>{item.requestedStudentName ? `Requested child: ${item.requestedStudentName}` : "Child not selected yet — Admin must link the exact student."}</Text><Text style={styles.requestText}>{item.requestedClassNumber < 0 ? "Class not selected yet" : `Requested class: ${getClassLabel(item.requestedClassNumber)}`}</Text>{options.length ? <PillSelector items={options} label="Exact student record" onChange={(value) => setSelectedStudent((previous) => ({ ...previous, [item.id]: value }))} value={selectedStudent[item.id] ?? ""} /> : <Text style={styles.warning}>No close match found. Add the student first, then review this request again.</Text>}<View style={styles.actions}><AppButton compact disabled={review.isPending || !selectedStudent[item.id]} icon="check" label="Approve" onPress={() => void approve(item.id)} /><AppButton compact disabled={review.isPending} icon="close" label="Reject" onPress={() => void reject(item.id)} variant="danger" /></View></View>;
        }}
        showsVerticalScrollIndicator={false}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 6, marginBottom: 4 },
  requestCard: { gap: 9 },
  helper: { color: "#486581", fontSize: 12, lineHeight: 17 },
  email: { color: "#102A43", fontSize: 16, fontWeight: "800" },
  requestText: { color: "#486581", fontSize: 13, lineHeight: 18 },
  warning: { backgroundColor: "#FFF7E6", borderRadius: 10, color: "#7A4A00", fontSize: 13, lineHeight: 18, padding: 10 },
  actions: { flexDirection: "row", gap: 10 },
});

void useMemo;
