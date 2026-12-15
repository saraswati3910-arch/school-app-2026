import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, Pressable, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { AppButton, schoolStyles } from "@/components/school-ui";
import { useSchoolData } from "@/lib/school-store";
import { trpc } from "@/lib/trpc";

type LeaveType = "casual" | "sick" | "personal" | "other";
type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

const LEAVE_TYPES: { value: LeaveType; label: string }[] = [
  { value: "casual", label: "Casual" },
  { value: "sick", label: "Sick" },
  { value: "personal", label: "Personal" },
  { value: "other", label: "Other" },
];
const statusLabels: Record<LeaveStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Withdrawn",
};
const statusColors: Record<LeaveStatus, { background: string; text: string }> = {
  pending: { background: "#FFF7E6", text: "#92400E" },
  approved: { background: "#EAF7EE", text: "#166534" },
  rejected: { background: "#FDECEC", text: "#B91C1C" },
  cancelled: { background: "#EFF3F8", text: "#62738C" },
};

export default function LeaveRequestsScreen() {
  const router = useRouter();
  const { access } = useSchoolData();
  const isAdmin = access.isAdministrator;
  const canRequest = !isAdmin && Boolean(access.teacherId) &&
    ["viewer", "attendance_teacher", "class_teacher", "attendance_class_teacher"].includes(access.role);
  const mine = trpc.schoolLeave.listMine.useQuery(undefined, { enabled: canRequest, refetchInterval: 15000, retry: false });
  const all = trpc.schoolLeave.listForAdmin.useQuery(undefined, { enabled: isAdmin, refetchInterval: 15000, retry: false });
  const utils = trpc.useUtils();
  const create = trpc.schoolLeave.create.useMutation();
  const cancel = trpc.schoolLeave.cancel.useMutation();
  const review = trpc.schoolLeave.review.useMutation();
  const [leaveType, setLeaveType] = useState<LeaveType>("casual");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [reviewNote, setReviewNote] = useState("");

  const refresh = async () => {
    await Promise.all([
      utils.schoolLeave.listMine.invalidate(),
      utils.schoolLeave.listForAdmin.invalidate(),
    ]);
  };

  const submit = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      Alert.alert("Check dates", "Use YYYY-MM-DD format, for example 2083-09-01 in B.S. date fields is not supported here; enter the matching calendar date as YYYY-MM-DD.");
      return;
    }
    if (endDate < startDate) {
      Alert.alert("Check date range", "The end date must be on or after the start date.");
      return;
    }
    if (reason.trim().length < 3) {
      Alert.alert("Reason required", "Write a short reason for the leave request.");
      return;
    }
    try {
      await create.mutateAsync({ leaveType, startDate, endDate, reason: reason.trim() });
      setReason("");
      setStartDate("");
      setEndDate("");
      await refresh();
      Alert.alert("Request sent", "Your leave request has been sent to the school administrator.");
    } catch (error) {
      Alert.alert("Could not send request", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const withdraw = (id: number) => {
    Alert.alert("Withdraw leave request?", "Only a pending request can be withdrawn.", [
      { text: "Keep", style: "cancel" },
      { text: "Withdraw", style: "destructive", onPress: () => {
        void cancel.mutateAsync({ id }).then(refresh).catch((error) => Alert.alert("Could not withdraw", error instanceof Error ? error.message : "Please try again."));
      } },
    ]);
  };

  const decide = (id: number, status: "approved" | "rejected") => {
    Alert.alert(status === "approved" ? "Approve this leave?" : "Reject this leave?", "After review, the request cannot be edited by the teacher.", [
      { text: "Cancel", style: "cancel" },
      { text: status === "approved" ? "Approve" : "Reject", style: status === "approved" ? "default" : "destructive", onPress: () => {
        void review.mutateAsync({ id, status, reviewNote: reviewNote.trim() || undefined })
          .then(async () => { setReviewNote(""); await refresh(); })
          .catch((error) => Alert.alert("Could not review request", error instanceof Error ? error.message : "Please try again."));
      } },
    ]);
  };

  const requests = isAdmin ? (all.data ?? []) : (mine.data ?? []);

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={schoolStyles.formContent}>
        <View style={styles.header}>
          <AppButton compact icon="arrow-back" label="Back" onPress={() => router.back()} variant="secondary" />
          <Text style={schoolStyles.pageTitle}>Teacher leave requests</Text>
          <Text style={schoolStyles.pageSubtitle}>{isAdmin ? "Review leave requests from assigned staff." : "Send a leave request and follow its approval status."}</Text>
        </View>

        {canRequest ? (
          <View style={schoolStyles.card}>
            <Text style={styles.sectionTitle}>New leave request</Text>
            <Text style={styles.hint}>Enter dates as YYYY-MM-DD. Requests are checked for overlapping pending or approved leave.</Text>
            <Text style={styles.fieldLabel}>Leave type</Text>
            <View style={styles.typeRow}>
              {LEAVE_TYPES.map((item) => (
                <Pressable key={item.value} onPress={() => setLeaveType(item.value)} style={[styles.typeChip, leaveType === item.value && styles.typeChipActive]}>
                  <Text style={[styles.typeText, leaveType === item.value && styles.typeTextActive]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.fieldLabel}>Start date (YYYY-MM-DD)</Text>
            <TextInput accessibilityLabel="Leave start date" autoCapitalize="none" onChangeText={setStartDate} placeholder="2026-12-20" style={styles.input} value={startDate} />
            <Text style={styles.fieldLabel}>End date (YYYY-MM-DD)</Text>
            <TextInput accessibilityLabel="Leave end date" autoCapitalize="none" onChangeText={setEndDate} placeholder="2026-12-20" style={styles.input} value={endDate} />
            <Text style={styles.fieldLabel}>Reason</Text>
            <TextInput accessibilityLabel="Leave reason" multiline onChangeText={setReason} placeholder="Write the reason for your leave" style={[styles.input, styles.reasonInput]} textAlignVertical="top" value={reason} />
            <AppButton icon="send" label={create.isPending ? "Sending…" : "Submit leave request"} onPress={() => void submit()} />
          </View>
        ) : null}

        {isAdmin ? (
          <View style={schoolStyles.card}>
            <Text style={styles.sectionTitle}>Administrator review note</Text>
            <Text style={styles.hint}>Optional note saved with the decision.</Text>
            <TextInput multiline onChangeText={setReviewNote} placeholder="Optional review note" style={[styles.input, styles.reasonInput]} textAlignVertical="top" value={reviewNote} />
            <View style={styles.noticeLine}>
              <MaterialIcons color="#1D4ED8" name="info-outline" size={18} />
              <Text style={styles.hint}>After approving leave, arrange period covers separately in Proxy. Approval does not automatically assign substitute teachers.</Text>
            </View>
          </View>
        ) : null}

        {!isAdmin && !canRequest ? (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>Linked teacher account required</Text>
            <Text style={styles.hint}>Ask the administrator to link this login to your teacher profile in Staff Management.</Text>
          </View>
        ) : null}

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>{isAdmin ? "All staff requests" : "My requests"}</Text>
          <Text style={styles.countText}>{requests.length} request{requests.length === 1 ? "" : "s"}</Text>
        </View>

        {requests.length === 0 ? (
          <View style={styles.empty}>
            <MaterialIcons color="#8290A5" name="event-available" size={28} />
            <Text style={styles.emptyTitle}>No leave requests</Text>
            <Text style={styles.hint}>{isAdmin ? "New requests from teachers will appear here." : "Your submitted leave requests will appear here."}</Text>
          </View>
        ) : requests.map((item) => {
          const status = item.status as LeaveStatus;
          const type = LEAVE_TYPES.find((choice) => choice.value === item.leaveType)?.label ?? item.leaveType;
          return (
            <View key={item.id} style={[schoolStyles.card, styles.requestCard]}>
              <View style={styles.requestTop}>
                <View style={styles.requestCopy}>
                  <Text style={styles.requestName}>{isAdmin ? item.teacherName : type + " leave"}</Text>
                  <Text style={styles.requestDates}>{item.startDate} to {item.endDate}</Text>
                </View>
                <View style={[styles.statusChip, { backgroundColor: statusColors[status].background }]}>
                  <Text style={[styles.statusText, { color: statusColors[status].text }]}>{statusLabels[status]}</Text>
                </View>
              </View>
              {isAdmin ? <Text style={styles.requestMeta}>{item.teacherEmail} · {type}</Text> : null}
              <Text style={styles.requestReason}>{item.reason}</Text>
              {item.reviewNote ? <Text style={styles.reviewNote}>Review: {item.reviewNote}</Text> : null}
              {isAdmin && status === "pending" ? (
                <View style={styles.actionRow}>
                  <Pressable onPress={() => decide(item.id, "approved")} style={[styles.actionButton, styles.approveButton]}>
                    <Text style={[styles.actionText, styles.approveText]}>Approve</Text>
                  </Pressable>
                  <Pressable onPress={() => decide(item.id, "rejected")} style={[styles.actionButton, styles.rejectButton]}>
                    <Text style={[styles.actionText, styles.rejectText]}>Reject</Text>
                  </Pressable>
                </View>
              ) : null}
              {!isAdmin && status === "pending" ? (
                <Pressable onPress={() => withdraw(item.id)} style={styles.withdrawButton}>
                  <Text style={styles.withdrawText}>Withdraw request</Text>
                </Pressable>
              ) : null}
              <Text style={styles.requestMeta}>Submitted {new Date(item.createdAt).toLocaleString()}</Text>
            </View>
          );
        })}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8, marginBottom: 8 },
  sectionTitle: { color: "#102A43", fontSize: 16, fontWeight: "800", lineHeight: 21 },
  hint: { color: "#62738C", fontSize: 12, lineHeight: 17 },
  fieldLabel: { color: "#334E68", fontSize: 12, fontWeight: "800", marginTop: 12, marginBottom: 5 },
  input: { minHeight: 44, borderWidth: 1, borderColor: "#D8E1ED", borderRadius: 10, color: "#102A43", backgroundColor: "#FFFFFF", paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  reasonInput: { minHeight: 82, textAlignVertical: "top" },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 5 },
  typeChip: { paddingHorizontal: 11, paddingVertical: 8, borderWidth: 1, borderColor: "#D8E1ED", borderRadius: 20, backgroundColor: "#FFFFFF" },
  typeChipActive: { backgroundColor: "#E7EFFD", borderColor: "#8FB2EA" },
  typeText: { color: "#486581", fontSize: 12, fontWeight: "700" },
  typeTextActive: { color: "#1D4ED8" },
  noticeLine: { flexDirection: "row", gap: 8, alignItems: "flex-start", marginTop: 12 },
  notice: { borderRadius: 14, borderWidth: 1, borderColor: "#F6D58B", backgroundColor: "#FFF7E6", padding: 14 },
  noticeTitle: { color: "#92400E", fontSize: 14, fontWeight: "800", marginBottom: 4 },
  listHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 12 },
  countText: { color: "#62738C", fontSize: 12, fontWeight: "700" },
  empty: { alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 1, borderColor: "#E4EAF3", backgroundColor: "#FFFFFF", borderRadius: 14, padding: 24 },
  emptyTitle: { color: "#334E68", fontSize: 14, fontWeight: "800" },
  requestCard: { gap: 8, padding: 14 },
  requestTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  requestCopy: { flex: 1 },
  requestName: { color: "#102A43", fontSize: 14, fontWeight: "800" },
  requestDates: { color: "#486581", fontSize: 12, marginTop: 2 },
  requestMeta: { color: "#8290A5", fontSize: 10, lineHeight: 14 },
  requestReason: { color: "#334E68", fontSize: 13, lineHeight: 18 },
  reviewNote: { color: "#1D4ED8", fontSize: 12, lineHeight: 17 },
  statusChip: { borderRadius: 20, paddingHorizontal: 9, paddingVertical: 5 },
  statusText: { fontSize: 10, fontWeight: "800" },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 5 },
  actionButton: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 10 },
  approveButton: { backgroundColor: "#EAF7EE" },
  rejectButton: { backgroundColor: "#FDECEC" },
  actionText: { fontSize: 12, fontWeight: "800" },
  approveText: { color: "#166534" },
  rejectText: { color: "#B91C1C" },
  withdrawButton: { alignSelf: "flex-start", borderRadius: 9, backgroundColor: "#EFF3F8", paddingHorizontal: 11, paddingVertical: 8 },
  withdrawText: { color: "#62738C", fontSize: 11, fontWeight: "800" },
});
