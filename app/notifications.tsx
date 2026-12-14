import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { EmptyState, schoolStyles } from "@/components/school-ui";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

type NotificationRow = {
  id: string;
  kind: "notice" | "message" | "homework";
  title: string;
  body: string;
  date: Date;
  unread: boolean;
  noticeId?: number;
  messageId?: number;
  homeworkId?: number;
};

export default function NotificationsScreen() {
  const router = useRouter();
  const { access, notices } = useSchoolData();
  const utils = trpc.useUtils();
  const adminMessages = trpc.schoolMessages.listForAdmin.useQuery(undefined, { enabled: access.isAdministrator, retry: false, refetchInterval: access.isAdministrator ? 10000 : false });
  const teacherMessages = trpc.schoolMessages.listForMe.useQuery(undefined, { enabled: !access.isAdministrator && access.role !== "guardian" && access.role !== "local" && access.role !== "unassigned", retry: false, refetchInterval: 10000 });
  const homework = trpc.schoolHomework.list.useQuery({}, { enabled: access.role !== "local" && access.role !== "unassigned", retry: false, refetchInterval: 15000 });
  const markMessageRead = trpc.schoolMessages.markRead.useMutation({ onSuccess: () => { void utils.schoolMessages.listForAdmin.invalidate(); void utils.schoolMessages.listForMe.invalidate(); } });
  const testPush = trpc.schoolNotices.testPush.useMutation({
    onSuccess: ({ devices }) => Alert.alert("Test push sent", `Sent to ${devices} registered device${devices === 1 ? "" : "s"}. Check the Android notification shade and sound.`),
    onError: (error) => Alert.alert("Test push failed", error.message),
  });

  const rows = useMemo<NotificationRow[]>(() => {
    const noticeRows: NotificationRow[] = notices.items.map((notice) => ({
      id: `notice-${notice.id}`,
      kind: "notice",
      title: notice.title,
      body: notice.body,
      date: new Date(notice.createdAt),
      unread: notices.isUnread(notice.id),
      noticeId: notice.id,
    }));
    const messageItems = access.isAdministrator ? (adminMessages.data ?? []) : (teacherMessages.data ?? []);
    const messageRows: NotificationRow[] = messageItems.map((message) => ({
      id: `message-${message.id}`,
      kind: "message",
      title: access.isAdministrator ? `Message from ${message.senderEmail}` : "Message from school admin",
      body: message.body,
      date: new Date(message.createdAt),
      unread: message.status === "unread",
      messageId: message.id,
    }));
    const homeworkRows: NotificationRow[] = (homework.data ?? []).map((item) => ({
      id: `homework-${item.id}`,
      kind: "homework",
      title: `Class ${item.classNumber} · ${item.subject}`,
      body: item.details,
      date: new Date(item.createdAt),
      unread: false,
      homeworkId: item.id,
    }));
    return [...noticeRows, ...messageRows, ...homeworkRows].sort((left, right) => right.date.getTime() - left.date.getTime());
  }, [access.isAdministrator, adminMessages.data, homework.data, notices, teacherMessages.data]);

  const markAllRead = () => {
    notices.markAllAsRead();
    for (const item of rows) {
      if (item.kind === "message" && item.unread && item.messageId) void markMessageRead.mutateAsync({ id: item.messageId });
    }
  };

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <FlatList
        contentContainerStyle={schoolStyles.listContent}
        data={rows}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={<View style={styles.header}><Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={({ pressed }) => [styles.back, pressed && styles.pressed]}><MaterialIcons color="#1D4ED8" name="arrow-back" size={20} /><Text style={styles.backText}>Back</Text></Pressable><View style={styles.titleRow}><View style={styles.titleCopy}><Text style={schoolStyles.pageTitle}>Notifications</Text><Text style={schoolStyles.pageSubtitle}>Notices and school messages in one place.</Text></View>{rows.some((item) => item.unread) ? <Pressable accessibilityRole="button" onPress={markAllRead} style={({ pressed }) => [styles.readAll, pressed && styles.pressed]}><Text style={styles.readAllText}>Mark all read</Text></Pressable> : null}</View>{access.pushStatus ? <View style={[styles.pushStatus, access.pushStatus.includes("enabled") && styles.pushEnabled]}><MaterialIcons color={access.pushStatus.includes("enabled") ? "#15803D" : "#B45309"} name={access.pushStatus.includes("enabled") ? "notifications-active" : "notifications-off"} size={18} /><Text style={styles.pushStatusText}>{access.pushStatus}</Text></View> : null}<Pressable accessibilityRole="button" onPress={() => void access.registerPushNotifications().catch(() => undefined)} style={({ pressed }) => [styles.registerButton, pressed && styles.pressed]}><MaterialIcons color="#1D4ED8" name="notifications-active" size={17} /><Text style={styles.registerButtonText}>Register this phone for notifications</Text></Pressable>{access.isAdministrator ? <View style={styles.testCard}><View style={styles.testCopy}><Text style={styles.testTitle}>Android push test</Text><Text style={styles.testText}>Send a real push to this signed-in administrator device. Keep the app in the background to test the notification sound and shade.</Text></View><Pressable accessibilityRole="button" disabled={testPush.isPending} onPress={() => void testPush.mutateAsync()} style={({ pressed }) => [styles.testButton, testPush.isPending && styles.disabled, pressed && styles.pressed]}><MaterialIcons color="#FFFFFF" name="notifications-active" size={18} /><Text style={styles.testButtonText}>{testPush.isPending ? "Sending…" : "Send test push"}</Text></Pressable></View> : null}</View>}
        ListEmptyComponent={<EmptyState icon="notifications-none" title="No notifications yet" message="New school notices, messages, and homework will appear here." />}
        renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => { if (item.kind === "notice") { notices.markAllAsRead(); router.push("/notices" as never); } else if (item.kind === "message" && item.messageId) { void markMessageRead.mutateAsync({ id: item.messageId }); router.push("/admin-messages" as never); } else if (item.kind === "homework") router.push("/homework" as never); }} style={({ pressed }) => [schoolStyles.card, styles.card, item.unread && styles.unreadCard, pressed && styles.pressed]}><View style={styles.icon}><MaterialIcons color={item.kind === "notice" ? "#B45309" : item.kind === "homework" ? "#15803D" : "#1D4ED8"} name={item.kind === "notice" ? "campaign" : item.kind === "homework" ? "menu-book" : "chat"} size={21} /></View><View style={styles.copy}><View style={styles.rowBetween}><Text numberOfLines={1} style={styles.kind}>{item.kind === "notice" ? "School notice" : item.kind === "homework" ? "Homework" : "School message"}</Text>{item.unread ? <Text style={styles.unreadLabel}>Unread</Text> : <Text style={styles.readLabel}>Read</Text>}</View><Text style={styles.itemTitle}>{item.title}</Text><Text numberOfLines={3} style={styles.itemBody}>{item.body}</Text><Text style={styles.date}>{Number.isNaN(item.date.getTime()) ? "Recently" : item.date.toLocaleString()}</Text></View></Pressable>}
        showsVerticalScrollIndicator={false}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 12, marginBottom: 4 },
  back: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 7, paddingVertical: 5 },
  backText: { color: "#1D4ED8", fontSize: 13, fontWeight: "800" },
  pressed: { opacity: 0.72 },
  titleRow: { alignItems: "flex-start", flexDirection: "row", gap: 12 },
  titleCopy: { flex: 1 },
  readAll: { backgroundColor: "#E7EFFD", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  readAllText: { color: "#1D4ED8", fontSize: 11, fontWeight: "800" },
  pushStatus: { alignItems: "center", backgroundColor: "#FFF3E5", borderColor: "#F6D79B", borderRadius: 11, borderWidth: 1, flexDirection: "row", gap: 8, padding: 11 },
  pushEnabled: { backgroundColor: "#EAF7EE", borderColor: "#B7E4C7" },
  pushStatusText: { color: "#7A4A00", flex: 1, fontSize: 12, fontWeight: "700", lineHeight: 17 },
  registerButton: { alignItems: "center", alignSelf: "flex-start", borderColor: "#B9D0F7", borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 7, paddingHorizontal: 11, paddingVertical: 8 },
  registerButtonText: { color: "#1D4ED8", fontSize: 12, fontWeight: "800" },
  testCard: { backgroundColor: "#EEF4FF", borderColor: "#B9D0F7", borderRadius: 13, borderWidth: 1, gap: 10, padding: 13 },
  testCopy: { gap: 4 },
  testTitle: { color: "#102A43", fontSize: 14, fontWeight: "800" },
  testText: { color: "#486581", fontSize: 12, lineHeight: 17 },
  testButton: { alignItems: "center", alignSelf: "flex-start", backgroundColor: "#1D4ED8", borderRadius: 9, flexDirection: "row", gap: 7, paddingHorizontal: 12, paddingVertical: 9 },
  testButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.55 },
  card: { alignItems: "flex-start", flexDirection: "row", gap: 12, padding: 14 },
  unreadCard: { borderColor: "#8DB5F2", borderWidth: 1.5 },
  icon: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 11, height: 40, justifyContent: "center", width: 40 },
  copy: { flex: 1, gap: 4 },
  rowBetween: { alignItems: "center", flexDirection: "row", gap: 8, justifyContent: "space-between" },
  kind: { color: "#62738C", fontSize: 11, fontWeight: "800", textTransform: "uppercase" },
  unreadLabel: { color: "#1D4ED8", fontSize: 11, fontWeight: "800" },
  readLabel: { color: "#15803D", fontSize: 11, fontWeight: "800" },
  itemTitle: { color: "#102A43", fontSize: 15, fontWeight: "800", lineHeight: 20 },
  itemBody: { color: "#334E68", fontSize: 13, lineHeight: 19 },
  date: { color: "#8290A5", fontSize: 11 },
});
