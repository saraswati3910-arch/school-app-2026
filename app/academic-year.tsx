import { useRouter } from "expo-router";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, Field, schoolStyles } from "@/components/school-ui";
import { useSchoolData } from "@/lib/school-store";
import { useState } from "react";

export default function AcademicYearScreen() {
  const router = useRouter();
  const { access, promoteStudents, state } = useSchoolData();
  const [fromYear, setFromYear] = useState(state.academicYear ?? "2083");
  const [toYear, setToYear] = useState("");
  const activeStudents = state.students.filter((student) => student.isActive !== false);
  const classTen = activeStudents.filter((student) => student.classNumber === 10).length;

  const promote = () => {
    if (!fromYear.trim() || !toYear.trim()) {
      Alert.alert("Enter academic years", "Enter the current and next B.S. academic year before continuing.");
      return;
    }
    if (fromYear.trim() === toYear.trim()) {
      Alert.alert("Choose a new year", "The next academic year must be different from the current year.");
      return;
    }
    Alert.alert(
      "Promote the active roster?",
      `${activeStudents.length - classTen} students will move up one class. ${classTen} Class 10 students will be archived as graduated. Attendance, exam and promotion history will remain in the register. Download a backup first.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Promote", style: "destructive", onPress: () => { promoteStudents(fromYear.trim(), toYear.trim()); Alert.alert("Promotion complete", `The active roster has been advanced to ${toYear.trim()}.`); router.back(); } },
      ],
    );
  };

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={schoolStyles.formContent}>
        <View style={styles.header}>
          <AppButton compact icon="arrow-back" label="Back" onPress={() => router.back()} variant="secondary" />
          <Text style={schoolStyles.pageTitle}>Academic year</Text>
          <Text style={schoolStyles.pageSubtitle}>Promote the active Class 1–10 roster for a new B.S. school year while keeping earlier records.</Text>
        </View>
        {!access.isAdministrator ? <View style={styles.notice}><Text style={styles.noticeTitle}>Administrator access required</Text><Text style={styles.noticeText}>Only the administrator can advance the school roster to a new academic year.</Text></View> : <>
          <View style={schoolStyles.card}><Text style={styles.cardTitle}>Before you continue</Text><Text style={styles.cardText}>Download a backup first. Class 1–9 students move up one level. Active Class 10 students are archived as graduates. Their previous attendance and marks remain stored for history.</Text></View>
          <Field autoCapitalize="none" keyboardType="numeric" label="Current academic year (B.S.)" onChangeText={setFromYear} placeholder="e.g. 2083" value={fromYear} />
          <Field autoCapitalize="none" keyboardType="numeric" label="Next academic year (B.S.)" onChangeText={setToYear} placeholder="e.g. 2084" value={toYear} />
          <View style={schoolStyles.card}><Text style={styles.cardTitle}>Promotion preview</Text><Text style={styles.cardText}>{activeStudents.length} active students · {classTen} Class 10 graduate records · {activeStudents.length - classTen} students move to the next class</Text></View>
          <AppButton icon="trending-up" label="Promote active students" onPress={promote} variant="danger" />
        </>}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8, marginBottom: 8 },
  cardTitle: { color: "#102A43", fontSize: 16, lineHeight: 21, fontWeight: "800" },
  cardText: { color: "#486581", fontSize: 13, lineHeight: 19, marginTop: 5 },
  notice: { backgroundColor: "#FFF7E6", borderColor: "#F6D58B", borderRadius: 16, borderWidth: 1, padding: 15 },
  noticeTitle: { color: "#92400E", fontSize: 15, fontWeight: "800" },
  noticeText: { color: "#78350F", fontSize: 13, lineHeight: 18, marginTop: 5 },
});
