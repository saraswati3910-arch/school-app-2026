import { useRouter } from "expo-router";
import { FlatList, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, schoolStyles } from "@/components/school-ui";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

export default function ActivityLogScreen() {
  const router = useRouter();
  const { access, state } = useSchoolData();
  const audit = trpc.schoolAudit.list.useQuery({ limit: 200 }, { enabled: access.isAdministrator, refetchInterval: 30000, retry: false });
  const durableEntries = (audit.data ?? []).map((item) => ({
    id: `audit-${item.id}`,
    message: item.summary,
    createdAt: item.createdAt,
    updatedAt: item.createdAt,
    actorEmail: item.actorEmail,
    category: item.entityType,
  }));
  const legacyEntries = (state.activityEntries ?? []).map((item) => ({ ...item, category: item.category }));
  const timestampValue = (value: string | Date) => value instanceof Date ? value.getTime() : Date.parse(value);
  const entries = [...durableEntries, ...legacyEntries]
    .sort((left, right) => timestampValue(right.createdAt) - timestampValue(left.createdAt))
    .filter((item, index, all) => all.findIndex((candidate) => candidate.id === item.id) === index);
  return <ScreenContainer><View style={schoolStyles.page}><FlatList
    contentContainerStyle={schoolStyles.listContent}
    data={access.isAdministrator ? entries : []}
    keyExtractor={(item) => item.id}
    ListEmptyComponent={access.isAdministrator ? <EmptyState icon="history" title="No recorded changes" message="Important student, teacher, attendance, promotion and restore actions will appear here." /> : <View style={styles.notice}><Text style={styles.noticeTitle}>Administrator access required</Text><Text style={styles.noticeText}>Activity history is visible only to the school administrator.</Text></View>}
    ListHeaderComponent={<View style={styles.header}><AppButton compact icon="arrow-back" label="Back" onPress={() => router.back()} variant="secondary" /><Text style={schoolStyles.pageTitle}>Activity history</Text><Text style={schoolStyles.pageSubtitle}>Server-side history of important staff actions, attendance, assessment, proxy, backups and leave decisions.</Text></View>}
    renderItem={({ item }) => <View style={[schoolStyles.card, styles.entry]}><View style={styles.entryCopy}><Text style={styles.message}>{item.message}</Text><Text style={styles.detail}>{new Date(timestampValue(item.createdAt)).toLocaleString()} {item.actorEmail ? `· ${item.actorEmail}` : ""}</Text></View><View style={styles.category}><Text style={styles.categoryText}>{String(item.category).replace("-", " ")}</Text></View></View>}
  /></View></ScreenContainer>;
}

const styles = StyleSheet.create({
  header: { gap: 8, marginBottom: 8 },
  entry: { alignItems: "flex-start", flexDirection: "row", gap: 10, padding: 14 },
  entryCopy: { flex: 1 },
  message: { color: "#102A43", fontSize: 14, fontWeight: "700", lineHeight: 19 },
  detail: { color: "#62738C", fontSize: 11, lineHeight: 16, marginTop: 3 },
  category: { backgroundColor: "#E7EFFD", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4 },
  categoryText: { color: "#1D4ED8", fontSize: 10, fontWeight: "800", textTransform: "uppercase" },
  notice: { backgroundColor: "#FFF7E6", borderColor: "#F6D58B", borderRadius: 16, borderWidth: 1, padding: 15 },
  noticeTitle: { color: "#92400E", fontSize: 15, fontWeight: "800" },
  noticeText: { color: "#78350F", fontSize: 13, lineHeight: 18, marginTop: 5 },
});
