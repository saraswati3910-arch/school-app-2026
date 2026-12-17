import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

export default function AdminMessagesScreen() {
  const router = useRouter();
  const { access, state } = useSchoolData();
  const utils = trpc.useUtils();
  const [body, setBody] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const messagesQuery = trpc.schoolMessages.listForAdmin.useQuery(undefined, { enabled: access.isAdministrator, retry: false, refetchInterval: access.isAdministrator ? 10000 : false });
  const membersQuery = trpc.schoolAccess.members.useQuery(undefined, { enabled: access.isAdministrator, retry: false });
  const send = trpc.schoolMessages.sendToAdmin.useMutation();
  const sendToTeacher = trpc.schoolMessages.sendToTeacher.useMutation();
  const markRead = trpc.schoolMessages.markRead.useMutation({ onSuccess: () => void utils.schoolMessages.listForAdmin.invalidate() });
  const messages = useMemo(() => messagesQuery.data ?? [], [messagesQuery.data]);
  const teacherRecipients = useMemo(() => (membersQuery.data ?? []).filter((member) => member.role !== "admin" && member.role !== "guardian" && member.teacherId).map((member) => ({ label: `${state.teachers.find((teacher) => teacher.id === member.teacherId)?.fullName ?? "Teacher"} · ${member.email}`, value: member.email })), [membersQuery.data, state.teachers]);

  const sendMessage = async () => {
    if (!body.trim()) {
      Alert.alert("Write a message", "Describe the problem or question before sending it to the administrator.");
      return;
    }
    try {
      await send.mutateAsync({ body: body.trim() });
      setBody("");
      Alert.alert("Message sent", "The school administrator has been notified on their mobile device if push notifications are enabled.");
    } catch (error) {
      Alert.alert("Message could not be sent", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const sendTeacherMessage = async () => {
    if (!recipientEmail) {
      Alert.alert("Choose a teacher", "Select the teacher who should receive this message.");
      return;
    }
    if (!body.trim()) {
      Alert.alert("Write a message", "Describe the instruction or problem before sending it.");
      return;
    }
    try {
      await sendToTeacher.mutateAsync({ recipientEmail, body: body.trim() });
      setBody("");
      Alert.alert("Message sent", "Only the selected teacher will receive this message and notification.");
    } catch (error) {
      Alert.alert("Message could not be sent", error instanceof Error ? error.message : "Please try again.");
    }
  };

  if (access.isAdministrator) {
    return (
      <ScreenContainer edges={["top", "bottom", "left", "right"]}>
        <FlatList
          contentContainerStyle={schoolStyles.listContent}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          ListHeaderComponent={<View style={styles.listHeader}><Header onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))} subtitle="Messages sent by teachers and guardians appear here, including the linked student details for each guardian." title="School message inbox" /><View style={[schoolStyles.card, styles.formCard]}><Text style={styles.composerTitle}>Message one specific teacher</Text><Text style={styles.composerHint}>Only the selected teacher’s assigned Gmail will receive this message.</Text>{teacherRecipients.length > 0 ? <PillSelector items={teacherRecipients} label="Select teacher" onChange={setRecipientEmail} value={recipientEmail} /> : <Text style={styles.emptyHint}>No assigned teacher Gmail is available yet. Add and link a teacher in Staff Management first.</Text>}<Field label="Message" multiline onChangeText={setBody} placeholder="e.g. Please submit Class 6 attendance before 10:30…" value={body} /><AppButton disabled={sendToTeacher.isPending || teacherRecipients.length === 0} icon="send" label={sendToTeacher.isPending ? "Sending…" : "Send to selected teacher"} onPress={() => void sendTeacherMessage()} /></View></View>}
          ListEmptyComponent={<EmptyState icon="chat" title="No messages yet" message="Teacher and guardian messages will appear here." />}
          renderItem={({ item }) => {
            const date = new Date(item.createdAt);
            return <View style={[schoolStyles.card, styles.messageCard, item.status === "unread" && styles.unreadCard]}><View style={styles.messageHeader}><View style={styles.messageIcon}><MaterialIcons color="#1D4ED8" name="chat" size={20} /></View><View style={styles.copy}><Text style={styles.sender}>{item.senderEmail}</Text><Text style={styles.date}>{Number.isNaN(date.getTime()) ? "Recently" : date.toLocaleString()}</Text></View>{item.status === "unread" ? <Pressable onPress={() => void markRead.mutateAsync({ id: item.id })} style={({ pressed }) => [styles.readButton, pressed && styles.pressed]}><Text style={styles.readText}>Mark read</Text></Pressable> : <Text style={styles.readLabel}>Read</Text>}</View><Text style={styles.messageBody}>{item.body}</Text></View>;
          }}
          showsVerticalScrollIndicator={false}
        />
      </ScreenContainer>
    );
  }

  if (access.role !== "guardian" && access.role !== "viewer" && access.role !== "attendance_teacher" && access.role !== "class_teacher" && access.role !== "attendance_class_teacher") {
    return <ScreenContainer edges={["top", "bottom", "left", "right"]}><EmptyState icon="lock" title="School access required" message="Only a linked guardian, assigned teacher or school viewer can send a message to the administrator." /></ScreenContainer>;
  }

  return (
    <ScreenContainer edges={["top", "bottom", "left", "right"]}>
      <View style={schoolStyles.page}>
        <View style={styles.content}>
          <Header onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))} subtitle={access.role === "guardian" ? "Send a message or notice suggestion to the administrator about your child." : "Send a problem, question, or urgent school issue directly to the administrator."} title="Message admin" />
          <View style={[schoolStyles.card, styles.formCard]}>
            <View style={styles.infoRow}><MaterialIcons color="#1D4ED8" name="notifications-active" size={21} /><Text style={styles.infoText}>The administrator will see this in the message inbox and receive a mobile notification when their device is registered for push alerts.</Text></View>
            <Field label="Your message" multiline onChangeText={setBody} placeholder={access.role === "guardian" ? "Write your message or notice suggestion about your child…" : "e.g. Class 6 projector is not working…"} value={body} />
            <AppButton disabled={send.isPending} icon="send" label={send.isPending ? "Sending…" : "Send to administrator"} onPress={() => void sendMessage()} />
          </View>
          <View style={styles.noteCard}><Text style={styles.noteTitle}>{access.role === "guardian" ? "अभिभावकको सन्देश" : "Use this for"}</Text><Text style={styles.noteText}>{access.role === "guardian" ? "बच्चाको हाजिरी, परीक्षा नतिजा, निरन्तर मूल्याङ्कन, कक्षा रुटिन वा Proxy सम्बन्धी प्रश्न र Notice सुझाव पठाउनुहोस्। Admin ले School message inbox मा पढ्न पाउँछन्।" : "Attendance problems, routine or proxy issues, classroom needs, urgent notices, or questions that need the administrator’s attention."}</Text></View>
        </View>
      </View>
    </ScreenContainer>
  );
}

function Header({ title, subtitle, onBack }: { title: string; subtitle: string; onBack: () => void }) {
  return <View style={styles.header}><Pressable accessibilityLabel="Back" onPress={onBack} style={({ pressed }) => [styles.back, pressed && styles.pressed]}><MaterialIcons color="#1D4ED8" name="arrow-back" size={20} /><Text style={styles.backText}>Back</Text></Pressable><Text style={schoolStyles.pageTitle}>{title}</Text><Text style={schoolStyles.pageSubtitle}>{subtitle}</Text></View>;
}

const styles = StyleSheet.create({
  content: { flex: 1, gap: 14, padding: 18 },
  listHeader: { gap: 14 },
  header: { gap: 7 },
  back: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 7, paddingVertical: 5 },
  backText: { color: "#1D4ED8", fontSize: 13, fontWeight: "800" },
  pressed: { opacity: 0.7 },
  formCard: { gap: 14 },
  composerTitle: { color: "#102A43", fontSize: 16, fontWeight: "800" },
  composerHint: { color: "#62738C", fontSize: 12, lineHeight: 17 },
  emptyHint: { color: "#B45309", fontSize: 12, lineHeight: 17 },
  infoRow: { alignItems: "flex-start", backgroundColor: "#E7EFFD", borderRadius: 13, flexDirection: "row", gap: 9, padding: 12 },
  infoText: { color: "#274C77", flex: 1, fontSize: 12, lineHeight: 17 },
  noteCard: { backgroundColor: "#F3F7FC", borderColor: "#D9E2EF", borderRadius: 14, borderWidth: 1, gap: 5, padding: 14 },
  noteTitle: { color: "#334E68", fontSize: 13, fontWeight: "800" },
  noteText: { color: "#62738C", fontSize: 12, lineHeight: 17 },
  messageCard: { gap: 12, padding: 14 },
  unreadCard: { borderColor: "#8DB5F2", borderWidth: 1.5 },
  messageHeader: { alignItems: "center", flexDirection: "row", gap: 10 },
  messageIcon: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 11, height: 38, justifyContent: "center", width: 38 },
  copy: { flex: 1, gap: 2 },
  sender: { color: "#102A43", fontSize: 14, fontWeight: "800" },
  date: { color: "#62738C", fontSize: 11 },
  messageBody: { color: "#334E68", fontSize: 14, lineHeight: 21 },
  readButton: { backgroundColor: "#E7EFFD", borderRadius: 9, paddingHorizontal: 9, paddingVertical: 7 },
  readText: { color: "#1D4ED8", fontSize: 11, fontWeight: "800" },
  readLabel: { color: "#15803D", fontSize: 11, fontWeight: "800" },
});
