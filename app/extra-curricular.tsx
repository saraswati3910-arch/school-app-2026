import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { SectionTitle } from "@/components/school-ui";
import { CLASS_NUMBERS, EXTRA_CURRICULAR_ACTIVITIES, getClassLabel, type ExtraCurricularActivity, type SchoolClass } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

export default function ExtraCurricularScreen() {
  const router = useRouter();
  const { access, state, schoolIdentity, saveExtraCurricularSelections } = useSchoolData();
  const [classNumber, setClassNumber] = useState<SchoolClass>(1);
  const [activity, setActivity] = useState<ExtraCurricularActivity>("हाजिरी");
  const [academicYear, setAcademicYear] = useState(state.academicYear ?? schoolIdentity.academicYear ?? "2083");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const students = useMemo(() => state.students
    .filter((student) => student.isActive !== false && student.classNumber === classNumber)
    .sort((a, b) => a.fullName.localeCompare(b.fullName)), [classNumber, state.students]);
  const visibleStudents = useMemo(() => students.filter((student) => student.fullName.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())), [students, search]);
  const saved = state.extraCurricularSelections ?? [];
  const assignedElsewhere = useMemo(() => {
    const assignments = new Map<string, ExtraCurricularActivity>();
    saved
      .filter((item) => item.classNumber === classNumber && item.academicYear === academicYear.trim() && item.selected && item.activity !== activity)
      .forEach((item) => { if (!assignments.has(item.studentId)) assignments.set(item.studentId, item.activity); });
    return assignments;
  }, [saved, classNumber, academicYear, activity]);

  useEffect(() => {
    const next = new Set(saved.filter((item) => item.classNumber === classNumber && item.activity === activity && item.academicYear === academicYear.trim() && item.selected).map((item) => item.studentId));
    setSelectedIds(next);
  }, [classNumber, activity, academicYear, saved]);

  const canEdit = access.canManageSchool;
  const toggleStudent = (studentId: string) => setSelectedIds((previous) => {
    const next = new Set(previous);
    if (next.has(studentId)) next.delete(studentId);
    else next.add(studentId);
    return next;
  });
  const selectableStudentIds = students.filter((student) => !assignedElsewhere.has(student.id)).map((student) => student.id);
  const selectAll = () => setSelectedIds((previous) => selectableStudentIds.every((id) => previous.has(id)) ? new Set() : new Set(selectableStudentIds));
  const save = () => {
    if (!canEdit) {
      Alert.alert("अनुमति छैन", "यो विवरण व्यवस्थापकले मात्र सम्पादन गर्न सक्छ।");
      return;
    }
    if (!academicYear.trim()) {
      Alert.alert("शैक्षिक वर्ष राख्नुहोस्", "उदाहरण: २०८३");
      return;
    }
    setSaving(true);
    try {
      saveExtraCurricularSelections(classNumber, activity, academicYear, Array.from(selectedIds));
      Alert.alert("सुरक्षित भयो", `${getClassLabel(classNumber)} · ${activity} मा ${selectedIds.size} जना विद्यार्थी छनोट गरियो।`);
    } catch (error) {
      Alert.alert("सुरक्षित भएन", error instanceof Error ? error.message : "कृपया फेरि प्रयास गर्नुहोस्।");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <FlatList
        data={visibleStudents}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.navRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.backButton}>
                <MaterialIcons name="arrow-back" size={22} color="#102A43" />
              </Pressable>
              <View style={{ flex: 1 }}>
                <SectionTitle title="अतिरिक्त क्रियाकलाप" subtitle="कक्षा र गतिविधि छानेर सहभागी विद्यार्थीहरू छनोट गर्नुहोस्।" />
              </View>
            </View>
            <View style={styles.yearCard}>
              <Text style={styles.label}>शैक्षिक वर्ष</Text>
              <TextInput value={academicYear} onChangeText={setAcademicYear} editable={canEdit} placeholder="जस्तै: २०८३" style={styles.yearInput} />
            </View>
            <Text style={styles.label}>कक्षा छान्नुहोस्</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {CLASS_NUMBERS.map((value) => <Pressable key={value} onPress={() => setClassNumber(value)} style={[styles.chip, classNumber === value && styles.chipActive]}><Text style={[styles.chipText, classNumber === value && styles.chipTextActive]}>{getClassLabel(value)}</Text></Pressable>)}
            </ScrollView>
            <Text style={styles.label}>क्रियाकलाप छान्नुहोस्</Text>
            <View style={styles.activityGrid}>
              {EXTRA_CURRICULAR_ACTIVITIES.map((value, index) => <Pressable key={value} onPress={() => setActivity(value)} style={[styles.activityChip, activity === value && styles.activityChipActive]}>
                <MaterialIcons name={["how-to-reg", "forum", "record-voice-over", "self-improvement", "music-note", "piano", "celebration", "palette", "edit-note"][index] as never} size={18} color={activity === value ? "#FFFFFF" : "#31506E"} />
                <Text style={[styles.activityText, activity === value && styles.activityTextActive]}>{value}</Text>
              </Pressable>)}
            </View>
            <View style={styles.summaryCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryTitle}>{getClassLabel(classNumber)} · {activity}</Text>
                <Text style={styles.summarySub}>छनोट भएका विद्यार्थी</Text>
              </View>
              <Text style={styles.count}>{selectedIds.size}/{students.length}</Text>
            </View>
            <View style={styles.toolsRow}>
              <View style={styles.searchBox}>
                <MaterialIcons name="search" size={19} color="#64748B" />
                <TextInput value={search} onChangeText={setSearch} placeholder="विद्यार्थीको नाम खोज्नुहोस्" placeholderTextColor="#8290A5" style={styles.searchInput} />
              </View>
              <Pressable onPress={selectAll} disabled={!canEdit || selectableStudentIds.length === 0} style={styles.selectAllButton}>
                <MaterialIcons name={selectableStudentIds.length > 0 && selectableStudentIds.every((id) => selectedIds.has(id)) ? "deselect" : "select-all"} size={18} color="#175CD3" />
                <Text style={styles.selectAllText}>{selectableStudentIds.length > 0 && selectableStudentIds.every((id) => selectedIds.has(id)) ? "सबै हटाउनुहोस्" : "सबै छान्नुहोस्"}</Text>
              </Pressable>
            </View>
            <View style={styles.listHeading}><Text style={styles.listHeadingText}>विद्यार्थी सूची</Text><Text style={styles.listHeadingHint}>नाममा थिचेर छनोट गर्नुहोस्</Text></View>
            {!canEdit ? <Text style={styles.permissionNote}>यो भाग व्यवस्थापकको लागि मात्र उपलब्ध छ।</Text> : null}
          </View>
        }
        renderItem={({ item, index }) => {
          const selected = selectedIds.has(item.id);
          const previousActivity = assignedElsewhere.get(item.id);
          const unavailable = Boolean(previousActivity);
          return <Pressable disabled={!canEdit || unavailable} onPress={() => toggleStudent(item.id)} style={[styles.studentRow, selected && styles.studentRowSelected, unavailable && styles.studentRowUnavailable]}>
            <View style={[styles.checkbox, selected && styles.checkboxSelected]}>{selected ? <MaterialIcons name="check" size={19} color="#FFFFFF" /> : null}</View>
            <View style={styles.studentInfo}>
              <Text style={styles.studentName}>{item.fullName}</Text>
              <Text style={styles.studentMeta}>{String(index + 1).padStart(2, "0")} · {getClassLabel(item.classNumber)}</Text>
            </View>
            <Text style={[styles.status, selected && styles.statusSelected, unavailable && styles.statusUnavailable]}>{selected ? "छनोट भयो" : previousActivity ? `पहिले नै: ${previousActivity}` : "छनोट गर्नुहोस्"}</Text>
          </Pressable>;
        }}
        ListEmptyComponent={<View style={styles.empty}><MaterialIcons name="groups" size={34} color="#94A3B8" /><Text style={styles.emptyTitle}>विद्यार्थी भेटिएनन्</Text><Text style={styles.emptySub}>यस कक्षामा सक्रिय विद्यार्थी छैनन् वा खोजी मिलेन।</Text></View>}
        ListFooterComponent={<View style={styles.footer}><Pressable disabled={!canEdit || saving || students.length === 0} onPress={save} style={[styles.saveButton, (!canEdit || saving || students.length === 0) && styles.disabledButton]}><MaterialIcons name="save" size={21} color="#FFFFFF" /><Text style={styles.saveText}>{saving ? "सुरक्षित हुँदैछ..." : "छनोट सुरक्षित गर्नुहोस्"}</Text></Pressable><Text style={styles.footerHint}>छनोट कक्षा, गतिविधि र शैक्षिक वर्षअनुसार छुट्टाछुट्टै सुरक्षित हुन्छ।</Text></View>}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 32, gap: 9 },
  header: { gap: 12, paddingBottom: 8 },
  navRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  backButton: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "#EAF0F8" },
  yearCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 13, borderRadius: 14, backgroundColor: "#F1F6FC" },
  label: { color: "#29445F", fontWeight: "800", fontSize: 13, marginTop: 2 },
  yearInput: { minWidth: 100, borderWidth: 1, borderColor: "#C9D7E8", borderRadius: 9, backgroundColor: "#FFFFFF", paddingHorizontal: 12, paddingVertical: 8, textAlign: "center", color: "#102A43", fontWeight: "800" },
  chips: { gap: 8, paddingVertical: 3 },
  chip: { borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9 },
  chipActive: { backgroundColor: "#175CD3", borderColor: "#175CD3" },
  chipText: { color: "#29445F", fontWeight: "700", fontSize: 12 },
  chipTextActive: { color: "#FFFFFF" },
  activityGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  activityChip: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFFFFF", borderRadius: 12, paddingHorizontal: 11, paddingVertical: 10 },
  activityChipActive: { backgroundColor: "#175CD3", borderColor: "#175CD3" },
  activityText: { color: "#29445F", fontSize: 12, fontWeight: "700" },
  activityTextActive: { color: "#FFFFFF" },
  summaryCard: { flexDirection: "row", alignItems: "center", padding: 15, borderRadius: 15, backgroundColor: "#EAF3FF", borderWidth: 1, borderColor: "#C9DDF8" },
  summaryTitle: { color: "#123B69", fontSize: 15, fontWeight: "900" },
  summarySub: { color: "#47627F", fontSize: 11, marginTop: 3 },
  count: { color: "#175CD3", fontSize: 24, fontWeight: "900" },
  toolsRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchBox: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "#D6DFEA", borderRadius: 11, backgroundColor: "#FFFFFF", paddingHorizontal: 10 },
  searchInput: { flex: 1, minHeight: 42, color: "#102A43", fontSize: 13 },
  selectAllButton: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: "#B9D1F2", borderRadius: 11, paddingHorizontal: 9, paddingVertical: 10, backgroundColor: "#EFF6FF" },
  selectAllText: { color: "#175CD3", fontSize: 11, fontWeight: "800" },
  listHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 7 },
  listHeadingText: { color: "#102A43", fontWeight: "900", fontSize: 15 },
  listHeadingHint: { color: "#64748B", fontSize: 11 },
  permissionNote: { color: "#B45309", fontSize: 12, fontWeight: "700", backgroundColor: "#FFF7E6", padding: 10, borderRadius: 9 },
  studentRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8, padding: 13, borderRadius: 13, borderWidth: 1, borderColor: "#E0E7F0", backgroundColor: "#FFFFFF" },
  studentRowSelected: { borderColor: "#70A7E8", backgroundColor: "#F0F7FF" },
  studentRowUnavailable: { borderColor: "#E5D5A5", backgroundColor: "#FFFBEB", opacity: 0.9 },
  checkbox: { width: 28, height: 28, borderWidth: 2, borderColor: "#AAB8C8", borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  checkboxSelected: { borderColor: "#175CD3", backgroundColor: "#175CD3" },
  studentInfo: { flex: 1, gap: 3 },
  studentName: { color: "#102A43", fontWeight: "800", fontSize: 14 },
  studentMeta: { color: "#718096", fontSize: 11 },
  status: { color: "#64748B", fontSize: 10, fontWeight: "700" },
  statusSelected: { color: "#175CD3" },
  statusUnavailable: { color: "#A16207", maxWidth: 112, textAlign: "right" },
  empty: { alignItems: "center", gap: 7, padding: 28 },
  emptyTitle: { color: "#334155", fontWeight: "800", fontSize: 15 },
  emptySub: { color: "#64748B", textAlign: "center", fontSize: 12 },
  footer: { gap: 9, paddingTop: 12 },
  saveButton: { minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, backgroundColor: "#175CD3", borderRadius: 14, padding: 14 },
  disabledButton: { opacity: 0.45 },
  saveText: { color: "#FFFFFF", fontSize: 15, fontWeight: "900" },
  footerHint: { color: "#64748B", textAlign: "center", fontSize: 11 },
});
