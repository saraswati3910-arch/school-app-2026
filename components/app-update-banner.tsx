import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Updates from "expo-updates";

type UpdateState = "checking" | "current" | "available" | "downloading" | "error";

/** Update controls live in the home screen Quick actions list, never as an overlay. */
export function AppUpdateQuickAction() {
  const [state, setState] = useState<UpdateState>("checking");
  const [message, setMessage] = useState("");
  const checkingRef = useRef(false);

  const checkForUpdate = useCallback(async (showCurrent = false) => {
    if (Platform.OS === "web" || !Updates.isEnabled) {
      setState("current");
      if (showCurrent) setMessage("यो सुविधा Android एपमा मात्र उपलब्ध छ।");
      return;
    }
    if (checkingRef.current) return;
    checkingRef.current = true;
    setState("checking");
    setMessage("");
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) {
        setState("available");
        setMessage("नयाँ अपडेट उपलब्ध छ। Update थिचेर लागू गर्नुहोस्।");
      } else {
        setState("current");
        if (showCurrent) setMessage("तपाईंको एप नयाँ संस्करणमै छ।");
      }
    } catch {
      setState("error");
      setMessage("अपडेट जाँच हुन सकेन। इन्टरनेट जाँचेर फेरि प्रयास गर्नुहोस्।");
    } finally {
      checkingRef.current = false;
    }
  }, []);

  const applyUpdate = useCallback(async () => {
    if (Platform.OS === "web" || !Updates.isEnabled) return;
    setState("downloading");
    setMessage("नयाँ अपडेट डाउनलोड हुँदैछ...");
    try {
      const result = await Updates.fetchUpdateAsync();
      if (!result.isNew) {
        setState("current");
        setMessage("नयाँ अपडेट उपलब्ध छैन।");
        return;
      }
      setMessage("अपडेट तयार भयो। एप पुनः सुरु हुँदैछ...");
      await Updates.reloadAsync();
    } catch {
      setState("error");
      setMessage("अपडेट डाउनलोड भएन। इन्टरनेट जाँचेर फेरि प्रयास गर्नुहोस्।");
    }
  }, []);

  useEffect(() => {
    void checkForUpdate(false);
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") void checkForUpdate(false);
    });
    return () => subscription.remove();
  }, [checkForUpdate]);

  const busy = state === "checking" || state === "downloading";
  const title = state === "available" ? "एप अपडेट उपलब्ध छ" : "एप अपडेट";
  const subtitle = message || (state === "available" ? "Update थिचेर नयाँ संस्करण लागू गर्नुहोस्" : "नयाँ संस्करण उपलब्ध छ कि छैन जाँच गर्नुहोस्");
  const actionLabel = state === "available" ? "Update" : state === "downloading" ? "डाउनलोड..." : state === "checking" ? "जाँच..." : "जाँच्नुहोस्";

  return (
    <View style={styles.row}>
      <View style={styles.iconWrap}>
        <MaterialIcons color="#1D4ED8" name="system-update" size={21} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={state === "available" ? "Install app update" : "Check for app update"}
        disabled={busy}
        onPress={() => state === "available" ? void applyUpdate() : void checkForUpdate(true)}
        style={({ pressed }) => [styles.button, pressed && styles.pressed, busy && styles.disabled]}
      >
        {busy ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.buttonText}>{actionLabel}</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 12, paddingHorizontal: 2, borderBottomWidth: 1, borderBottomColor: "#E6EDF5" },
  iconWrap: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#E7EFFD" },
  copy: { flex: 1 },
  title: { color: "#102A43", fontSize: 14, lineHeight: 19, fontWeight: "800" },
  subtitle: { color: "#62738C", fontSize: 11, lineHeight: 15, marginTop: 2 },
  button: { backgroundColor: "#1D4ED8", paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, minWidth: 84, alignItems: "center" },
  buttonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.65 },
});
