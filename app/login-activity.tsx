import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { EmptyState, schoolStyles } from "@/components/school-ui";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

const roleLabels: Record<string, string> = { admin: "Administrator", attendance_teacher: "Attendance Teacher", class_teacher: "Class Teacher", attendance_class_teacher: "Attendance + Class Teacher", viewer: "Viewer", guardian: "Guardian" };

export default function LoginActivityScreen() {
  const router = useRouter();
  const { access } = useSchoolData();
  const query = trpc.schoolAccess.loginActivity.useQuery({ limit: 100 }, { enabled: access.isAdministrator, retry: false });
  if (!access.isAdministrator) return <ScreenContainer><View style={schoolStyles.page}><EmptyState icon="lock" message="Only administrators can view sign-in history." title="Administrator access required" /></View></ScreenContainer>;
  return <ScreenContainer><View style={schoolStyles.page}><FlatList contentContainerStyle={schoolStyles.listContent} data={query.data ?? []} keyExtractor={(item) => String(item.id)} onRefresh={() => void query.refetch()} refreshing={query.isFetching} showsVerticalScrollIndicator={false} ListHeaderComponent={<View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={({ pressed }) => [styles.back, pressed && styles.pressed]}><MaterialIcons color="#1D4ED8" name="arrow-back" size={20} /><Text style={styles.backText}>Back</Text></Pressable><View style={schoolStyles.rowBetween}><View style={styles.headerCopy}><Text style={schoolStyles.pageTitle}>Login activity</Text><Text style={schoolStyles.pageSubtitle}>Recent successful access to this school workspace.</Text></View><MaterialIcons color="#1D4ED8" name="history" size={29} /></View><View style={styles.infoBox}><MaterialIcons color="#1D4ED8" name="verified-user" size={20} /><Text style={styles.infoText}>Only administrators can view this history. Passwords are never stored.</Text></View></View>} ListEmptyComponent={!query.isFetching ? <EmptyState icon="history" message="Successful school sign-ins will appear here." title="No login activity yet" /> : null} renderItem={({ item }) => <LoginRow item={item} />} /></View></ScreenContainer>;
}

function LoginRow({ item }: { item: { id: number; email: string; role: string; displayName: string | null; loginMethod: string | null; createdAt: Date | string } }) {
  const date = new Date(item.createdAt);
  const time = Number.isNaN(date.getTime()) ? "Time unavailable" : date.toLocaleString();
  const method = item.loginMethod?.startsWith("school-") ? "School login" : item.loginMethod === "shared-guardian" ? "Shared Guardian login" : item.loginMethod ?? "Gmail / OAuth";
  return <View style={[schoolStyles.card, styles.activityCard]}><View style={styles.activityIcon}><MaterialIcons color="#1D4ED8" name={item.role === "admin" ? "admin-panel-settings" : item.role === "guardian" ? "family-restroom" : "school"} size={21} /></View><View style={styles.activityCopy}><View style={styles.titleRow}><Text numberOfLines={1} style={styles.email}>{item.email}</Text><View style={styles.roleBadge}><Text style={styles.roleBadgeText}>{roleLabels[item.role] ?? item.role}</Text></View></View><Text style={styles.name}>{item.displayName ?? "School account"} · {method}</Text><Text style={styles.meta}>{time}</Text></View></View>;
}

const styles = StyleSheet.create({ header: { gap: 14, marginBottom: 2 }, back: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 7, paddingVertical: 6 }, backText: { color: "#1D4ED8", fontSize: 14, fontWeight: "800" }, pressed: { opacity: 0.68 }, headerCopy: { flex: 1, paddingRight: 10 }, infoBox: { alignItems: "flex-start", backgroundColor: "#E7EFFD", borderRadius: 14, flexDirection: "row", gap: 10, padding: 13 }, infoText: { color: "#1E3A8A", flex: 1, fontSize: 12, fontWeight: "600", lineHeight: 17 }, activityCard: { alignItems: "flex-start", flexDirection: "row", gap: 11, padding: 13 }, activityIcon: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 11, height: 38, justifyContent: "center", width: 38 }, activityCopy: { flex: 1, gap: 3 }, titleRow: { alignItems: "flex-start", flexDirection: "row", gap: 7 }, email: { color: "#102A43", flex: 1, fontSize: 13, fontWeight: "800", lineHeight: 18 }, roleBadge: { backgroundColor: "#EAF7EE", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4 }, roleBadgeText: { color: "#15803D", fontSize: 10, fontWeight: "800" }, name: { color: "#334E68", fontSize: 12, lineHeight: 17 }, meta: { color: "#62738C", fontSize: 11, lineHeight: 16 } });
