import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { ReactNode } from "react";
import { Modal, Pressable, SafeAreaView, StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from "react-native";

type ButtonVariant = "primary" | "secondary" | "outline" | "danger" | "success";

export function AppButton({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  compact = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  compact?: boolean;
  icon?: keyof typeof MaterialIcons.glyphMap;
}) {
  const selectedVariant = variantStyles[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.buttonBase,
        compact && styles.compactButton,
        selectedVariant.container,
        pressed && !disabled && styles.buttonPressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      {icon ? <MaterialIcons color={(selectedVariant.text as { color: string }).color} name={icon} size={18} /> : null}
      <Text style={[styles.buttonText, selectedVariant.text]}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline = false,
  editable = true,
  autoCapitalize = "sentences",
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  editable?: boolean;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        autoCapitalize={autoCapitalize}
        editable={editable}
        keyboardType={keyboardType}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#8290A5"
        returnKeyType="done"
        style={[styles.input, multiline && styles.multilineInput, !editable && styles.inputDisabled]}
        value={value}
      />
    </View>
  );
}

export function PillSelector<T extends string | number>({
  label,
  items,
  value,
  onChange,
}: {
  label?: string;
  items: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.selectorBlock}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View style={styles.pillWrap}>
        {items.map((item) => {
          const selected = item.value === value;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={String(item.value)}
              onPress={() => onChange(item.value)}
              style={({ pressed }) => [styles.pill, selected && styles.pillSelected, pressed && styles.pillPressed]}
            >
              <Text numberOfLines={1} style={[styles.pillText, selected && styles.pillTextSelected]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function SectionTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionTitleRow}>
      <View style={styles.sectionCopy}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function EmptyState({ icon, title, message }: { icon: keyof typeof MaterialIcons.glyphMap; title: string; message: string }) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <MaterialIcons color="#1D4ED8" name={icon} size={28} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMessage}>{message}</Text>
    </View>
  );
}

export function AppModal({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible={visible}>
      <SafeAreaView style={styles.modalSafeArea}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>{title}</Text>
          <Pressable accessibilityLabel="Close" onPress={onClose} style={({ pressed }) => [styles.closeButton, pressed && styles.pillPressed]}>
            <MaterialIcons color="#102A43" name="close" size={22} />
          </Pressable>
        </View>
        {children}
      </SafeAreaView>
    </Modal>
  );
}

export const schoolStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "rgba(247, 249, 252, 0.72)" },
  listContent: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 132, gap: 14 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E4EAF3",
    padding: 16,
    shadowColor: "#102A43",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  pageTitle: { color: "#102A43", fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -0.6 },
  pageSubtitle: { color: "#62738C", fontSize: 15, lineHeight: 21, marginTop: 4 },
  headerSpace: { marginBottom: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  helperText: { color: "#62738C", fontSize: 13, lineHeight: 18 },
  itemTitle: { color: "#102A43", fontSize: 16, lineHeight: 21, fontWeight: "700" },
  itemSubtitle: { color: "#62738C", fontSize: 13, lineHeight: 18, marginTop: 3 },
  divider: { height: 1, backgroundColor: "#E7EDF6", marginVertical: 13 },
  tag: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  tagText: { fontWeight: "700", fontSize: 11 },
  blueTag: { backgroundColor: "#E7EFFD" },
  blueTagText: { color: "#1D4ED8" },
  greenTag: { backgroundColor: "#EAF7EE" },
  greenTagText: { color: "#15803D" },
  redTag: { backgroundColor: "#FDECEC" },
  redTagText: { color: "#B91C1C" },
  amberTag: { backgroundColor: "#FFF3E5" },
  amberTagText: { color: "#B45309" },
  formScroll: { flex: 1 },
  formContent: { padding: 20, paddingBottom: 42, gap: 14 },
  formActions: { gap: 10, marginTop: 6 },
});

const styles = StyleSheet.create({
  buttonBase: { minHeight: 46, borderRadius: 13, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  compactButton: { minHeight: 38, paddingHorizontal: 13, borderRadius: 11 },
  primaryButton: { backgroundColor: "#1D4ED8" },
  primaryButtonText: { color: "#FFFFFF" },
  secondaryButton: { backgroundColor: "#E7EFFD" },
  secondaryButtonText: { color: "#1D4ED8" },
  outlineButton: { backgroundColor: "#FFFFFF", borderColor: "#C9D5E8", borderWidth: 1 },
  outlineButtonText: { color: "#102A43" },
  dangerButton: { backgroundColor: "#FDECEC" },
  dangerButtonText: { color: "#B91C1C" },
  successButton: { backgroundColor: "#15803D" },
  successButtonText: { color: "#FFFFFF" },
  buttonText: { fontWeight: "800", fontSize: 14, lineHeight: 18 },
  buttonPressed: { opacity: 0.84, transform: [{ scale: 0.98 }] },
  buttonDisabled: { opacity: 0.46 },
  fieldGroup: { gap: 7 },
  fieldLabel: { color: "#334E68", fontSize: 13, lineHeight: 17, fontWeight: "700" },
  input: { backgroundColor: "#F8FAFD", borderWidth: 1, borderColor: "#D9E2EF", borderRadius: 12, minHeight: 48, paddingHorizontal: 13, color: "#102A43", fontSize: 16 },
  inputDisabled: { backgroundColor: "#EEF2F7", color: "#62738C" },
  multilineInput: { minHeight: 96, paddingTop: 12, textAlignVertical: "top" },
  selectorBlock: { gap: 7 },
  pillWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { minHeight: 36, maxWidth: "100%", paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: "#D9E2EF", backgroundColor: "#FFFFFF", justifyContent: "center" },
  pillSelected: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  pillPressed: { opacity: 0.72 },
  pillText: { color: "#486581", fontSize: 13, fontWeight: "700" },
  pillTextSelected: { color: "#FFFFFF" },
  sectionTitleRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  sectionCopy: { flex: 1 },
  sectionTitle: { color: "#102A43", fontSize: 19, lineHeight: 24, fontWeight: "800" },
  sectionSubtitle: { color: "#62738C", fontSize: 13, lineHeight: 18, marginTop: 3 },
  emptyState: { alignItems: "center", paddingHorizontal: 28, paddingVertical: 32 },
  emptyIcon: { alignItems: "center", justifyContent: "center", width: 56, height: 56, borderRadius: 28, backgroundColor: "#E7EFFD", marginBottom: 14 },
  emptyTitle: { color: "#102A43", fontSize: 17, fontWeight: "800", lineHeight: 22, textAlign: "center" },
  emptyMessage: { color: "#62738C", fontSize: 14, lineHeight: 20, textAlign: "center", marginTop: 7 },
  modalSafeArea: { flex: 1, backgroundColor: "#F7F9FC" },
  modalHeader: { minHeight: 60, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: "#E4EAF3", backgroundColor: "#FFFFFF" },
  modalTitle: { fontSize: 18, lineHeight: 24, fontWeight: "800", color: "#102A43" },
  closeButton: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: "#F0F4F9" },
});

const variantStyles: Record<ButtonVariant, { container: object; text: object }> = {
  primary: { container: styles.primaryButton, text: styles.primaryButtonText },
  secondary: { container: styles.secondaryButton, text: styles.secondaryButtonText },
  outline: { container: styles.outlineButton, text: styles.outlineButtonText },
  danger: { container: styles.dangerButton, text: styles.dangerButtonText },
  success: { container: styles.successButton, text: styles.successButtonText },
};
