import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSchoolData } from "@/lib/school-store";

export function NoticeAlert() {
  const router = useRouter();
  const { notices } = useSchoolData();
  const notice = notices.activeAlert;
  if (!notice) return null;

  return <View pointerEvents="box-none" style={styles.layer}>
    <View style={styles.card}>
      <View style={styles.icon}><MaterialIcons color="#FFFFFF" name="campaign" size={20} /></View>
      <Pressable accessibilityRole="button" onPress={() => { notices.dismissActiveAlert(); router.push("/notices" as never); }} style={({ pressed }) => [styles.copy, pressed && styles.pressed]}>
        <Text numberOfLines={1} style={styles.title}>New school notice</Text>
        <Text numberOfLines={2} style={styles.body}>{notice.title}: {notice.body}</Text>
      </Pressable>
      <Pressable accessibilityLabel="Dismiss notice" onPress={notices.dismissActiveAlert} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
        <MaterialIcons color="#DCEBFF" name="close" size={20} />
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFillObject, justifyContent: "flex-end", paddingBottom: 104, paddingHorizontal: 16, zIndex: 50 },
  card: { alignItems: "center", backgroundColor: "#102A43", borderColor: "#244B70", borderRadius: 18, borderWidth: 1, flexDirection: "row", gap: 10, padding: 13, shadowColor: "#000000", shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 7 },
  icon: { alignItems: "center", backgroundColor: "#1D4ED8", borderRadius: 11, height: 38, justifyContent: "center", width: 38 },
  copy: { flex: 1 },
  title: { color: "#FFFFFF", fontSize: 13, fontWeight: "800", lineHeight: 18 },
  body: { color: "#DCEBFF", fontSize: 12, lineHeight: 17, marginTop: 2 },
  close: { alignItems: "center", height: 34, justifyContent: "center", width: 28 },
  pressed: { opacity: 0.72 },
});
