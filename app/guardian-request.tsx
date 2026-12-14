import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { useAuth } from "@/hooks/use-auth";
import { CLASS_NUMBERS, getClassLabel, type SchoolClass } from "@/lib/school-data";
import { trpc } from "@/lib/trpc";

const CLASS_OPTIONS = CLASS_NUMBERS.map((value) => ({ label: getClassLabel(value), value }));

export default function GuardianRequestScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [studentName, setStudentName] = useState("");
  const [classNumber, setClassNumber] = useState<SchoolClass>(CLASS_NUMBERS[0]);
  const request = trpc.schoolAccess.requestGuardianAccess.useMutation();

  const submit = async () => {
    if (!user?.email) {
      Alert.alert("Sign in required", "Sign in with the Gmail account you want to use as a guardian.");
      return;
    }
    if (!studentName.trim()) {
      Alert.alert("Enter student details", "Enter the child’s name so the administrator can link the correct student record.");
      return;
    }
    try {
      await request.mutateAsync({ email: user.email, requestedStudentName: studentName.trim(), requestedClassNumber: classNumber });
      Alert.alert("Request sent", "The administrator will review and approve the correct student link.", [{ text: "OK", onPress: () => router.replace("/") }]);
    } catch (error) {
      Alert.alert("Request could not be sent", error instanceof Error ? error.message : "Please try again.");
    }
  };

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={schoolStyles.formContent} keyboardShouldPersistTaps="handled">
        <AppButton compact icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} variant="outline" />
        <View style={styles.header}>
          <Text style={schoolStyles.pageTitle}>Request guardian access</Text>
          <Text style={schoolStyles.pageSubtitle}>The administrator must confirm the exact student before access is granted.</Text>
        </View>
        <View style={[schoolStyles.card, styles.card]}>
          <Text style={styles.label}>Signed-in Gmail</Text>
          <Text style={styles.email}>{user?.email ?? "Not signed in"}</Text>
          <Text style={styles.text}>This Gmail will be linked only after the administrator selects the matching student.</Text>
        </View>
        <Field autoCapitalize="words" label="Student name" onChangeText={setStudentName} placeholder="Enter the child’s name" value={studentName} />
        <PillSelector items={CLASS_OPTIONS} label="Student class" onChange={setClassNumber} value={classNumber} />
        <View style={styles.limitedCard}>
          <Text style={styles.limitedTitle}>After approval, you can view</Text>
          <Text style={styles.text}>Homework, attached photos, class routine, proxy information, present/absent status, and saved absence reasons.</Text>
          <Text style={styles.note}>You cannot edit students, teachers, attendance, marks, routines, notices, or school settings.</Text>
        </View>
        <AppButton disabled={request.isPending || !user?.email} icon="send" label={request.isPending ? "Sending request…" : "Send access request"} onPress={() => void submit()} />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 5, marginTop: 4 },
  card: { gap: 5 },
  label: { color: "#62738C", fontSize: 12, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase" },
  email: { color: "#102A43", fontSize: 17, fontWeight: "800" },
  text: { color: "#486581", fontSize: 13, lineHeight: 19 },
  limitedCard: { backgroundColor: "#EEF6FF", borderColor: "#B8D5F5", borderRadius: 14, borderWidth: 1, gap: 7, padding: 14 },
  limitedTitle: { color: "#174A7E", fontSize: 14, fontWeight: "800" },
  note: { color: "#486581", fontSize: 12, lineHeight: 18 },
});
