import { useEffect, useMemo, useState } from "react";
import { Alert, FlatList, Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { AppButton, AppModal, EmptyState, Field, PillSelector, schoolStyles } from "@/components/school-ui";
import { pickHomeworkPhoto, type HomeworkAttachmentDraft } from "@/lib/homework-attachment";
import { CLASS_NUMBERS, getClassLabel, getTodayKey, type SchoolClass } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

const CLASS_OPTIONS = CLASS_NUMBERS.map((classNumber) => ({ label: getClassLabel(classNumber), value: classNumber }));

type HomeworkItem = {
  id: number;
  classNumber: number;
  subject: string;
  homeworkDate: string;
  dueDate: string | null;
  details: string;
  authorEmail: string;
  createdAt: Date;
  attachment: null | { id: number; fileName: string; mimeType: string; byteSize: number };
};

export default function HomeworkScreen() {
  const { access, state, cloudSync, recordActivity } = useSchoolData();
  const utils = trpc.useUtils();
  const [classNumber, setClassNumber] = useState<SchoolClass>(state.students[0]?.classNumber ?? 1);
  const [showComposer, setShowComposer] = useState(false);
  const [subject, setSubject] = useState("");
  const [homeworkDate, setHomeworkDate] = useState(getTodayKey());
  const [dueDate, setDueDate] = useState("");
  const [details, setDetails] = useState("");
  const [attachment, setAttachment] = useState<HomeworkAttachmentDraft>();
  const homeworkQuery = trpc.schoolHomework.list.useQuery(access.role === "guardian" ? undefined : { classNumber }, { enabled: cloudSync.isAuthenticated && access.role !== "unassigned", refetchOnWindowFocus: true, refetchInterval: 10000, retry: false });
  const createHomework = trpc.schoolHomework.create.useMutation();
  const canPost = cloudSync.isAuthenticated && access.role !== "unassigned" && access.role !== "guardian" && !access.sharedGuest;
  const items = useMemo(() => (homeworkQuery.data ?? []) as HomeworkItem[], [homeworkQuery.data]);

  const resetComposer = () => {
    setSubject("");
    setHomeworkDate(getTodayKey());
    setDueDate("");
    setDetails("");
    setAttachment(undefined);
    setShowComposer(false);
  };

  const choosePhoto = async (source: "camera" | "library") => {
    try {
      const selected = await pickHomeworkPhoto(source);
      if (selected) setAttachment(selected);
    } catch (error) {
      Alert.alert("Photo not selected", error instanceof Error ? error.message : "Choose a photo up to 2.5 MB.");
    }
  };

  const postHomework = async () => {
    if (!subject.trim() || !details.trim()) {
      Alert.alert("Complete the homework", "Enter the subject and homework instructions before posting.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(homeworkDate) || (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate))) {
      Alert.alert("Use B.S. dates", "Enter homework and due dates in YYYY-MM-DD B.S. format.");
      return;
    }
    try {
      await createHomework.mutateAsync({ classNumber, subject: subject.trim(), homeworkDate, dueDate: dueDate || undefined, details: details.trim(), attachment: attachment ? { fileName: attachment.fileName, mimeType: attachment.mimeType, byteSize: attachment.byteSize, base64: attachment.base64 } : undefined });
      recordActivity({ category: "homework", message: `Posted ${subject.trim()} homework for ${getClassLabel(classNumber)} on ${homeworkDate}.` });
      await utils.schoolHomework.list.invalidate({ classNumber });
      resetComposer();
      Alert.alert("Homework posted", `${getClassLabel(classNumber)} staff can now see this assignment across signed-in devices.`);
    } catch (error) {
      Alert.alert("Homework could not be posted", error instanceof Error ? error.message : "Please try again.");
    }
  };

  return (
    <View style={schoolStyles.page}>
      <FlatList
        contentContainerStyle={schoolStyles.listContent}
        data={items}
        keyExtractor={(item) => String(item.id)}
        ListEmptyComponent={<EmptyState icon="menu-book" title={access.role === "guardian" ? "No homework has been posted yet" : `No homework for ${getClassLabel(classNumber)}`} message={canPost ? "Post the first assignment with instructions and an optional photo." : "Homework from all classes will appear here after teachers post it."} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <View><Text style={schoolStyles.pageTitle}>Homework</Text><Text style={schoolStyles.pageSubtitle}>Class-wise assignments with optional board-work or worksheet photos.</Text></View>
            {access.role === "guardian" ? <View style={styles.readOnlyCard}><Text style={styles.readOnlyText}>All classes · Read only</Text></View> : <PillSelector items={CLASS_OPTIONS} label="Class" onChange={setClassNumber} value={classNumber} />}
            {canPost ? <AppButton icon="add-a-photo" label="Post homework" onPress={() => setShowComposer(true)} /> : <View style={styles.readOnlyCard}><Text style={styles.readOnlyText}>Sign in with an invited Gmail to view and post shared homework.</Text></View>}
            <View style={styles.syncCard}><Text style={styles.syncTitle}>{homeworkQuery.isFetching ? "Refreshing shared homework…" : "Shared homework board"}</Text><Text style={styles.syncText}>{cloudSync.isAuthenticated ? "Updates refresh automatically across signed-in school devices." : "Homework is available after secure school sign-in."}</Text></View>
            <Text style={styles.listLabel}>{access.role === "guardian" ? "ALL CLASS ASSIGNMENTS" : `CLASS ${classNumber} ASSIGNMENTS`}</Text>
          </View>
        }
        renderItem={({ item }) => <HomeworkRow item={item} showClass={access.role === "guardian"} />}
        showsVerticalScrollIndicator={false}
      />
      <AppModal onClose={resetComposer} title={`Post ${getClassLabel(classNumber)} homework`} visible={showComposer}>
        <View style={schoolStyles.formContent}>
          <View style={styles.composerHint}><Text style={styles.composerHintText}>Use B.S. dates. Add a clear photo of the board, worksheet, or reference material when helpful. Maximum photo size: 2.5 MB.</Text></View>
          <Field label="Subject" onChangeText={setSubject} placeholder="e.g. Mathematics" value={subject} />
          <Field autoCapitalize="none" label="Homework date (B.S.)" onChangeText={setHomeworkDate} placeholder="YYYY-MM-DD" value={homeworkDate} />
          <Field autoCapitalize="none" label="Due date (B.S., optional)" onChangeText={setDueDate} placeholder="YYYY-MM-DD" value={dueDate} />
          <Field label="Instructions" multiline onChangeText={setDetails} placeholder="Write the assignment for students…" value={details} />
          <View style={styles.photoActions}><View style={styles.photoButton}><AppButton compact icon="photo-camera" label="Take photo" onPress={() => void choosePhoto("camera")} variant="secondary" /></View><View style={styles.photoButton}><AppButton compact icon="photo-library" label="Choose photo" onPress={() => void choosePhoto("library")} variant="secondary" /></View></View>
          {attachment ? <View style={styles.selectedPhoto}><Image source={{ uri: attachment.uri }} style={styles.thumbnail} /><View style={styles.selectedCopy}><Text numberOfLines={1} style={styles.selectedName}>{attachment.fileName}</Text><Text style={styles.selectedMeta}>{Math.ceil(attachment.byteSize / 1024)} KB</Text></View><Pressable accessibilityLabel="Remove selected homework photo" onPress={() => setAttachment(undefined)} style={({ pressed }) => [styles.removeButton, pressed && styles.pressed]}><Text style={styles.removeText}>×</Text></Pressable></View> : null}
          <View style={schoolStyles.formActions}><AppButton disabled={createHomework.isPending} icon="publish" label={createHomework.isPending ? "Posting homework…" : "Post homework"} onPress={() => void postHomework()} /></View>
        </View>
      </AppModal>
    </View>
  );
}

function HomeworkRow({ item, showClass = false }: { item: HomeworkItem; showClass?: boolean }) {
  const attachmentUrl = trpc.schoolHomework.attachmentUrl.useQuery({ id: item.attachment?.id ?? 1 }, { enabled: false, retry: false });
  const openPhoto = async () => {
    if (!item.attachment) return;
    try {
      const result = await attachmentUrl.refetch();
      if (!result.data?.url) throw new Error("The homework photo link is not available.");
      await Linking.openURL(result.data.url);
    } catch (error) {
      Alert.alert("Photo could not open", error instanceof Error ? error.message : "Please try again.");
    }
  };
  return <View style={[schoolStyles.card, styles.homeworkCard]}><View style={styles.heading}><View style={styles.subjectBadge}><Text style={styles.subjectBadgeText}>{item.subject.slice(0, 1).toUpperCase()}</Text></View><View style={styles.copy}><Text style={schoolStyles.itemTitle}>{item.subject}</Text>{showClass ? <Text style={styles.classLabel}>{getClassLabel(item.classNumber)}</Text> : null}<Text style={schoolStyles.itemSubtitle}>{item.homeworkDate} B.S. · Posted by {item.authorEmail}</Text></View></View><Text style={styles.details}>{item.details}</Text>{item.dueDate ? <Text style={styles.dueDate}>Due: {item.dueDate} B.S.</Text> : null}{item.attachment ? <Pressable accessibilityRole="button" onPress={() => void openPhoto()} style={({ pressed }) => [styles.photoCard, pressed && styles.pressed]}><Text style={styles.photoText}>Photo attached · {Math.ceil(item.attachment.byteSize / 1024)} KB · Tap to view</Text></Pressable> : null}</View>;
}

const styles = StyleSheet.create({
  header: { gap: 14, marginBottom: 2 },
  readOnlyCard: { backgroundColor: "#EEF2F7", borderColor: "#D9E2EF", borderRadius: 14, borderWidth: 1, padding: 13 },
  readOnlyText: { color: "#486581", fontSize: 12, fontWeight: "700", lineHeight: 17 },
  syncCard: { backgroundColor: "#E7EFFD", borderRadius: 14, padding: 13 },
  syncTitle: { color: "#1E3A8A", fontSize: 13, fontWeight: "800" },
  syncText: { color: "#486581", fontSize: 12, lineHeight: 17, marginTop: 3 },
  listLabel: { color: "#62738C", fontSize: 11, fontWeight: "800", letterSpacing: 1.05, marginTop: 3 },
  homeworkCard: { gap: 11, padding: 14 },
  classLabel: { color: "#1D4ED8", fontSize: 11, fontWeight: "800", marginTop: 2 },
  heading: { alignItems: "flex-start", flexDirection: "row", gap: 10 },
  subjectBadge: { alignItems: "center", backgroundColor: "#E7EFFD", borderRadius: 12, height: 38, justifyContent: "center", width: 38 },
  subjectBadgeText: { color: "#1D4ED8", fontSize: 17, fontWeight: "800" },
  copy: { flex: 1 },
  details: { color: "#334E68", fontSize: 14, lineHeight: 20 },
  dueDate: { color: "#B45309", fontSize: 12, fontWeight: "800" },
  photoCard: { backgroundColor: "#EEF5FF", borderColor: "#C7D9F8", borderRadius: 12, borderWidth: 1, padding: 11 },
  photoText: { color: "#1D4ED8", fontSize: 12, fontWeight: "800" },
  pressed: { opacity: 0.7 },
  composerHint: { backgroundColor: "#E7EFFD", borderRadius: 13, padding: 12 },
  composerHintText: { color: "#1E3A8A", fontSize: 12, fontWeight: "600", lineHeight: 17 },
  photoActions: { flexDirection: "row", gap: 9 },
  photoButton: { flex: 1 },
  selectedPhoto: { alignItems: "center", backgroundColor: "#EEF5FF", borderColor: "#C7D9F8", borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 9, padding: 10 },
  thumbnail: { borderRadius: 8, height: 48, width: 48 },
  selectedCopy: { flex: 1 },
  selectedName: { color: "#102A43", fontSize: 13, fontWeight: "800" },
  selectedMeta: { color: "#486581", fontSize: 11, marginTop: 2 },
  removeButton: { alignItems: "center", backgroundColor: "#FDECEC", borderRadius: 15, height: 30, justifyContent: "center", width: 30 },
  removeText: { color: "#B91C1C", fontSize: 22, lineHeight: 25 },
});
