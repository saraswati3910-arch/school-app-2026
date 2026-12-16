import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as Updates from "expo-updates";

type UpdateState = "checking" | "current" | "available" | "downloading" | "error";

export function AppUpdateBanner() {
  const [state, setState] = useState<UpdateState>("checking");
  const [message, setMessage] = useState("");

  const checkForUpdate = useCallback(async (showCurrent = false) => {
    if (Platform.OS === "web" || !Updates.isEnabled) {
      setState("current");
      return;
    }
    setState("checking");
    setMessage("");
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) {
        setState("available");
      } else {
        setState("current");
        if (showCurrent) setMessage("तपाईंको एप नयाँ संस्करणमै छ।");
      }
    } catch {
      setState("error");
      setMessage("अपडेट जाँच हुन सकेन। इन्टरनेट जाँचेर फेरि प्रयास गर्नुहोस्।");
    }
  }, []);

  const applyUpdate = useCallback(async () => {
    setState("downloading");
    setMessage("नयाँ अपडेट डाउनलोड हुँदैछ...");
    try {
      await Updates.fetchUpdateAsync();
      setMessage("अपडेट तयार भयो। एप पुनः सुरु हुँदैछ...");
      await Updates.reloadAsync();
    } catch {
      setState("error");
      setMessage("अपडेट डाउनलोड भएन। पछि फेरि प्रयास गर्नुहोस्।");
    }
  }, []);

  useEffect(() => {
    void checkForUpdate(false);
  }, [checkForUpdate]);

  if (Platform.OS === "web" || !Updates.isEnabled) return null;

  const busy = state === "checking" || state === "downloading";
  const label =
    state === "available" ? "अहिले अपडेट गर्नुहोस्" :
    state === "downloading" ? "डाउनलोड हुँदैछ..." :
    state === "checking" ? "जाँच हुँदैछ..." :
    state === "error" ? "फेरि जाँच्नुहोस्" :
    "अपडेट जाँच्नुहोस्";

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.banner}>
        <View style={styles.copy}>
          <Text style={styles.title}>एप अपडेट</Text>
          <Text style={styles.subtitle}>
            {message || (state === "available" ? "नयाँ संस्करण उपलब्ध छ।" : "नयाँ संस्करण जाँच गर्नुहोस्।")}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => state === "available" ? void applyUpdate() : void checkForUpdate(true)}
          style={({ pressed }) => [styles.button, pressed && styles.pressed, busy && styles.disabled]}
        >
          {busy ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.buttonText}>{label}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 12, right: 12, bottom: 76, zIndex: 1000 },
  banner: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: "#172554", elevation: 6, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  copy: { flex: 1 },
  title: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  subtitle: { color: "#DBEAFE", fontSize: 11, marginTop: 2 },
  button: { backgroundColor: "#2563EB", paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, minWidth: 108, alignItems: "center" },
  buttonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.7 },
});
