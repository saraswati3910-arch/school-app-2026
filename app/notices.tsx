import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, FlatList, Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { AppButton, AppModal, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { pickNoticeAttachment, type NoticeAttachmentDraft } from "@/lib/notice-attachment";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

export default function NoticesScreen() {
  const router = useRouter();
  const { access, cloudSync, notices } = useSchoolData();
  const utils = trpc.useUtils();
  const createNotice = trpc.schoolNotices.create.useMutation();
  const deleteNotice = trpc.schoolNotices.delete.useMutation();
  const testPush = trpc.schoolNotices.testPush.useMutation();
  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [attachment, setAttachment] = useState<NoticeAttachmentDraft>();
  const [audience, setAudience] = useState<"all" | "teachers" | "guardians">("all");
  const canPublish = cloudSync.isAuthenticated && access.role !== "unassigned" && access.role !== "guardian" && !access.sharedGuest;
  const items = useMemo(() => [...notices.items].sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()), [notices.items]);

  const publish = async () => {
    if (!title.trim() || !body.trim()) {
      Alert.alert("Complete the notice", "Enter both a notice title and announcement message.");
      return;
    }
    try {
      await createNotice.mutateAsync({ title: title.trim(), body: body.trim(), audience, attachment });
      setTitle("");
      setBody("");
      setAttachment(undefined);
      setAudience("all");
      setShowComposer(false);
      await utils.schoolNotices.list.invalidate();
      Alert.alert("Notice sent", "The notice is saved to the shared notice board for the selected group. Registered phones will also receive a push notification.");
    } catch (error) {
      Alert.alert("Notice could not be sent", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const sendPushTest = async () => {
    try {
      const result = await testPush.mutateAsync();
      Alert.alert("Test notification sent", `${result.tickets} notification ticket(s) accepted for ${result.devices} registered device(s).`);
    } catch (error) {
      Alert.alert("Notification test failed", error instanceof Error ? error.message : "Check this device’s notification permission and try again.");
    }
  };

  const chooseAttachment = async () => {
    try {
      const selected = await pickNoticeAttachment();
      if (selected) setAttachment(selected);
    } catch (error) {
      Alert.alert("Attachment not selected", error instanceof Error ? error.message : "Choose a JPG, PNG, WEBP or PDF file.");
    }
  };

  const remove = (id: number) => {
    Alert.alert("Remove this notice?", "It will no longer appear in the shared school notice board.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => void deleteNotice.mutateAsync({ id }).then(() => utils.schoolNotices.list.invalidate()).catch(() => Alert.alert("Could not remove notice", "Please try again.")),
      },
    ]);
  };

  return (
    <View style={schoolStyles.page}>
      <FlatList
        contentContainerStyle={schoolStyles.listContent}
        data={items}
        keyExtractor={(item) => String(item.id)}
        ListEmptyComponent={<EmptyState icon="notifications-none" title="No school notices yet" message="New announcements published by the school administrator will appear here." />}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.navigationRow}>
              <Pressable accessibilityLabel="Back" onPress={() => router.back()} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
                <MaterialIcons color="#102A43" name="arrow-back" size={22} />
              </Pressable>
              <View style={styles.titleCopy}>
                <Text style={schoolStyles.pageTitle}>Notice board</Text>
                <Text style={schoolStyles.pageSubtitle}>School announcements for families and school staff.</Text>
              </View>
            </View>
            <View style={[schoolStyles.card, styles.infoCard]}>
              <MaterialIcons color="#1D4ED8" name="notifications-active" size={22} />
              <View style={styles.infoCopy}>
                <Text style={styles.infoTitle}>{notices.unreadCount ? `${notices.unreadCount} new notice${notices.unreadCount === 1 ? "" : "s"}` : "All notices read"}</Text>
                <Text style={styles.infoText}>{cloudSync.isAuthenticated ? "Keep notifications enabled in the installed app to receive phone alerts for new notices." : "Sign in with an invited Gmail to view school notices."}</Text>
              </View>
              {notices.unreadCount ? <Pressable onPress={notices.markAllAsRead} style={({ pressed }) => [styles.readButton, pressed && styles.pressed]}><Text style={styles.readButtonText}>Mark read</Text></Pressable> : null}
            </View>
            {canPublish ? <>
              <AppButton icon="campaign" label="Send school notice" onPress={() => setShowComposer(true)} />
              <AppButton compact disabled={testPush.isPending} icon="notifications-active" label={testPush.isPending ? "Testing notification…" : "Test phone notification"} onPress={() => void sendPushTest()} variant="outline" />
            </> : <View style={styles.readOnlyCard}><MaterialIcons color="#486581" name="visibility" size={19} /><Text style={styles.readOnlyText}>{access.role === "guardian" ? "Guardian access is read-only. You can read notices and send a message or notice suggestion to the administrator from Quick Actions → Message admin." : "Sign in with an invited school staff account to publish notices. Only the administrator can remove notices."}</Text></View>}
            <Text style={styles.listLabel}>LATEST ANNOUNCEMENTS</Text>
          </View>
        }
        renderItem={({ item }) => <NoticeRow item={item} canDelete={access.isAdministrator} onDelete={remove} />}
        showsVerticalScrollIndicator={false}
      />
      <AppModal onClose={() => setShowComposer(false)} title="Send school notice" visible={showComposer}>
          <View style={schoolStyles.formContent}>
            <View style={styles.composerHint}><MaterialIcons color="#1D4ED8" name="info-outline" size={19} /><Text style={styles.composerHintText}>Choose who should see this notice. Registered installed devices in the selected group will receive a mobile notification.</Text></View>
            <Field label="Notice title" onChangeText={setTitle} placeholder="e.g. Staff meeting tomorrow" value={title} />
            <Field label="Announcement" multiline onChangeText={setBody} placeholder="Write the notice for the selected group…" value={body} />
            <PillSelector items={[{ label: "Everyone", value: "all" as const }, { label: "Teachers", value: "teachers" as const }, { label: "Students / guardians", value: "guardians" as const }]} label="Send to" onChange={setAudience} value={audience} />
            <View style={styles.attachmentSection}>
              <AppButton icon="attach-file" label="Attach photo or PDF" onPress={() => void chooseAttachment()} variant="secondary" />
              {attachment ? <View style={styles.selectedAttachment}><MaterialIcons color="#1D4ED8" name={attachment.mimeType === "application/pdf" ? "picture-as-pdf" : "image"} size={20} /><View style={styles.selectedCopy}><Text numberOfLines={1} style={styles.selectedName}>{attachment.fileName}</Text><Text style={styles.selectedMeta}>{Math.ceil(attachment.byteSize / 1024)} KB · {attachment.mimeType === "application/pdf" ? "PDF" : "Photo"}</Text></View><Pressable accessibilityLabel="Remove selected attachment" onPress={() => setAttachment(undefined)} style={({ pressed }) => [styles.removeAttachmentButton, pressed && styles.pressed]}><MaterialIcons color="#B91C1C" name="close" size={20} /></Pressable></View> : <Text style={styles.attachmentHelp}>One JPG, PNG, WEBP photo or PDF file, up to 2.5 MB.</Text>}
            </View>
            <View style={schoolStyles.formActions}><AppButton disabled={createNotice.isPending} icon="send" label={createNotice.isPending ? "Sending notice…" : "Send notice"} onPress={() => void publish()} /></View>
        </View>
      </AppModal>
    </View>
  );
}

function NoticeRow({ item, canDelete, onDelete }: { item: { id: number; title: string; body: string; authorEmail: string; audience: "all" | "teachers" | "guardians"; createdAt: Date; attachment: null | { id: number; fileName: string; mimeType: string; byteSize: number } }; canDelete: boolean; onDelete: (id: number) => void }) {
  const attachmentUrl = trpc.schoolNotices.attachmentUrl.useQuery({ id: item.attachment?.id ?? 1 }, { enabled: false, retry: false });
  const createdAt = new Date(item.createdAt);
  const dateLabel = Number.isNaN(createdAt.getTime()) ? "Recently" : createdAt.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const openAttachment = async () => {
    if (!item.attachment) return;
    try {
      const result = await attachmentUrl.refetch();
      if (!result.data) throw new Error("The attachment link is not available.");
      await Linking.openURL(result.data.url);
    } catch (error) {
      Alert.alert("Attachment could not open", error instanceof Error ? error.message : "Please try again.");
    }
  };
  return <View style={[schoolStyles.card, styles.noticeCard]}>
    <View style={styles.noticeHeading}>
      <View style={styles.noticeIcon}><MaterialIcons color="#1D4ED8" name="campaign" size={19} /></View>
      <View style={styles.noticeCopy}><Text style={styles.noticeTitle}>{item.title}</Text><Text style={styles.noticeMeta}>{dateLabel} · {item.authorEmail} · {item.audience === "all" ? "Everyone" : item.audience === "teachers" ? "Teachers" : "Guardians"}</Text></View>
      {canDelete ? <Pressable accessibilityLabel="Remove notice" onPress={() => onDelete(item.id)} style={({ pressed }) => [styles.removeButton, pressed && styles.pressed]}><MaterialIcons color="#B91C1C" name="delete-outline" size={20} /></Pressable> : null}
    </View>
    <Text style={styles.noticeBody}>{item.body}</Text>
    {item.attachment ? <Pressable accessibilityRole="button" onPress={() => void openAttachment()} style={({ pressed }) => [styles.attachmentCard, pressed && styles.pressed]}><MaterialIcons color="#1D4ED8" name={item.attachment.mimeType === "application/pdf" ? "picture-as-pdf" : "image"} size={22} /><View style={styles.attachmentCopy}><Text numberOfLines={1} style={styles.attachmentName}>{item.attachment.fileName}</Text><Text style={styles.attachmentMeta}>{item.attachment.mimeType === "application/pdf" ? "PDF document" : "Photo"} · {Math.ceil(item.attachment.byteSize / 1024)} KB · Tap to view or download</Text></View><MaterialIcons color="#1D4ED8" name="open-in-new" size={20} /></Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  header: { gap: 14, marginBottom: 2 },
  navigationRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  backButton: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 18, height: 36, justifyContent: "center", width: 36 },
  titleCopy: { flex: 1 },
  pressed: { opacity: 0.7 },
  infoCard: { alignItems: "flex-start", flexDirection: "row", gap: 11, padding: 14 },
  infoCopy: { flex: 1 },
  infoTitle: { color: "#102A43", fontSize: 14, fontWeight: "800", lineHeight: 19 },
  infoText: { color: "#486581", fontSize: 12, lineHeight: 17, marginTop: 2 },
  readButton: { backgroundColor: "#E7EFFD", borderRadius: 10, paddingHorizontal: 9, paddingVertical: 7 },
  readButtonText: { color: "#1D4ED8", fontSize: 11, fontWeight: "800" },
  readOnlyCard: { alignItems: "center", backgroundColor: "#EEF2F7", borderColor: "#D9E2EF", borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 9, padding: 13 },
  readOnlyText: { color: "#486581", flex: 1, fontSize: 12, fontWeight: "700", lineHeight: 17 },
  listLabel: { color: "#62738C", fontSize: 11, fontWeight: "800", letterSpacing: 1.05, marginTop: 3 },
  noticeCard: { gap: 12, padding: 14 },
  noticeHeading: { alignItems: "flex-start", flexDirection: "row", gap: 10 },
  noticeIcon: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 12, height: 38, justifyContent: "center", width: 38 },
  noticeCopy: { flex: 1 },
  noticeTitle: { color: "#102A43", fontSize: 16, fontWeight: "800", lineHeight: 21 },
  noticeMeta: { color: "#62738C", fontSize: 11, lineHeight: 15, marginTop: 3 },
  noticeBody: { color: "#334E68", fontSize: 14, lineHeight: 20 },
  removeButton: { alignItems: "center", backgroundColor: "#FDECEC", borderRadius: 10, height: 34, justifyContent: "center", width: 34 },
  composerHint: { alignItems: "flex-start", backgroundColor: "#E7EFFD", borderRadius: 13, flexDirection: "row", gap: 9, padding: 12 },
  composerHintText: { color: "#1E3A8A", flex: 1, fontSize: 12, fontWeight: "600", lineHeight: 17 },
  attachmentSection: { gap: 9 },
  attachmentHelp: { color: "#62738C", fontSize: 12, lineHeight: 17 },
  selectedAttachment: { alignItems: "center", backgroundColor: "#EEF5FF", borderColor: "#C7D9F8", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 9, padding: 10 },
  selectedCopy: { flex: 1 },
  selectedName: { color: "#102A43", fontSize: 13, fontWeight: "800" },
  selectedMeta: { color: "#486581", fontSize: 11, marginTop: 2 },
  removeAttachmentButton: { alignItems: "center", backgroundColor: "#FDECEC", borderRadius: 10, height: 30, justifyContent: "center", width: 30 },
  attachmentCard: { alignItems: "center", backgroundColor: "#EEF5FF", borderColor: "#C7D9F8", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 9, padding: 11 },
  attachmentCopy: { flex: 1 },
  attachmentName: { color: "#102A43", fontSize: 13, fontWeight: "800" },
  attachmentMeta: { color: "#486581", fontSize: 11, lineHeight: 16, marginTop: 2 },
});
