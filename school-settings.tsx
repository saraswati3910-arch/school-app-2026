import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, Field, schoolStyles } from "@/components/school-ui";
import { useAuth } from "@/hooks/use-auth";
import { useSchoolData } from "@/lib/school-store";

export default function SchoolSettingsScreen() {
  const { user } = useAuth();
  const { access, schoolIdentity, updateSchoolIdentity } = useSchoolData();
  const [name, setName] = useState(schoolIdentity.name);
  const [address, setAddress] = useState(schoolIdentity.address);
  const [logoUrl, setLogoUrl] = useState(schoolIdentity.logoUrl ?? "");
  const [academicYear, setAcademicYear] = useState(schoolIdentity.academicYear ?? "");
  const [examinationDate, setExaminationDate] = useState(schoolIdentity.examinationDate ?? "");
  const [principalName, setPrincipalName] = useState(schoolIdentity.principalName ?? "");
  const [classTeacherName, setClassTeacherName] = useState(schoolIdentity.classTeacherName ?? "");
  const [principalSignatureUrl, setPrincipalSignatureUrl] = useState(schoolIdentity.principalSignatureUrl ?? "");
  const [classTeacherSignatureUrl, setClassTeacherSignatureUrl] = useState(schoolIdentity.classTeacherSignatureUrl ?? "");

  useEffect(() => {
    setName(schoolIdentity.name);
    setAddress(schoolIdentity.address);
    setLogoUrl(schoolIdentity.logoUrl ?? "");
    setAcademicYear(schoolIdentity.academicYear ?? ""); setExaminationDate(schoolIdentity.examinationDate ?? ""); setPrincipalName(schoolIdentity.principalName ?? ""); setClassTeacherName(schoolIdentity.classTeacherName ?? ""); setPrincipalSignatureUrl(schoolIdentity.principalSignatureUrl ?? ""); setClassTeacherSignatureUrl(schoolIdentity.classTeacherSignatureUrl ?? "");
  }, [schoolIdentity]);

  const save = () => {
    if (!access.isAdministrator) {
      Alert.alert("Administrator access required", "Only the school administrator can change school identity settings.");
      return;
    }
    if (!name.trim() || !address.trim()) {
      Alert.alert("Complete school details", "Enter both the school name and address before saving.");
      return;
    }
    updateSchoolIdentity({ name, address, logoUrl: logoUrl.trim() || undefined, academicYear, examinationDate, principalName, classTeacherName, principalSignatureUrl: principalSignatureUrl.trim() || undefined, classTeacherSignatureUrl: classTeacherSignatureUrl.trim() || undefined });
    Alert.alert("School identity updated", "The new name and logo will now be used across the app and shared devices.");
  };

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={schoolStyles.formContent}>
        <Text style={schoolStyles.pageTitle}>School identity</Text>
        <View style={styles.accountCard}><Text style={styles.accountLabel}>Currently signed-in Gmail</Text><Text style={styles.accountEmail}>{user?.email ?? "Not signed in"}</Text><Text style={styles.accountRole}>{access.isAdministrator ? "Administrator account" : access.role === "unassigned" ? "Not assigned to this school" : `${access.role.replace("_", " ")} account`}</Text></View>
        <Text style={schoolStyles.pageSubtitle}>Changes saved here are shared through the school workspace and reflected by every screen.</Text>
        {!access.isAdministrator ? <View style={styles.notice}><Text style={styles.noticeText}>Only the administrator can edit these settings.</Text></View> : null}
        <Field editable={access.isAdministrator} label="School name" onChangeText={setName} value={name} />
        <Field editable={access.isAdministrator} label="School address" multiline onChangeText={setAddress} value={address} />
        <Field autoCapitalize="none" editable={access.isAdministrator} label="Logo image URL (optional)" onChangeText={setLogoUrl} placeholder="https://.../school-logo.png" value={logoUrl} />
        <Field editable={access.isAdministrator} label="Academic year" onChangeText={setAcademicYear} placeholder="e.g. 2083" value={academicYear} />
        <Field editable={access.isAdministrator} label="Examination date" onChangeText={setExaminationDate} placeholder="e.g. 2083-08-15" value={examinationDate} />
        <Field editable={access.isAdministrator} label="Principal name" onChangeText={setPrincipalName} placeholder="Optional" value={principalName} />
        <Field editable={access.isAdministrator} label="Class teacher name" onChangeText={setClassTeacherName} placeholder="Optional" value={classTeacherName} />
        <Field autoCapitalize="none" editable={access.isAdministrator} label="Principal signature image URL (optional)" onChangeText={setPrincipalSignatureUrl} placeholder="https://.../principal-signature.png" value={principalSignatureUrl} />
        <Field autoCapitalize="none" editable={access.isAdministrator} label="Class teacher signature image URL (optional)" onChangeText={setClassTeacherSignatureUrl} placeholder="https://.../class-teacher-signature.png" value={classTeacherSignatureUrl} />
        <Text style={styles.help}>Use secure HTTPS image URLs for the logo and signature images. Signature images are shown on generated report cards; leave blank for a blank signature line.</Text>
        {access.isAdministrator ? <AppButton icon="save" label="Save school identity" onPress={save} /> : null}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  notice: { backgroundColor: "#FFF7E6", borderColor: "#F6D79B", borderRadius: 14, borderWidth: 1, padding: 12 },
  noticeText: { color: "#7A4A00", fontSize: 13, lineHeight: 18, fontWeight: "700" },
  help: { color: "#62738C", fontSize: 12, lineHeight: 17, marginTop: -4 },
  accountCard: { backgroundColor: "#E7EFFD", borderColor: "#C7D8F7", borderRadius: 14, borderWidth: 1, padding: 13 },
  accountLabel: { color: "#486581", fontSize: 12, fontWeight: "700" },
  accountEmail: { color: "#102A43", fontSize: 15, fontWeight: "800", marginTop: 4 },
  accountRole: { color: "#1D4ED8", fontSize: 12, fontWeight: "700", marginTop: 4, textTransform: "capitalize" },
});
