import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

import type { SchoolState } from "./school-data";
import { createSchoolBackup } from "./school-backup-core";

function downloadTextFile(fileName: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function exportSchoolBackupFile(state: SchoolState, schoolName: string, schoolAddress: string) {
  const content = createSchoolBackup(state, schoolName, schoolAddress);
  const fileName = "shree-saraswati-school-backup.json";
  if (Platform.OS === "web") {
    downloadTextFile(fileName, content, "application/json");
    return;
  }
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Backup sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save the school register backup", mimeType: "application/json" });
}

export async function pickAndReadSchoolBackup() {
  const result = await DocumentPicker.getDocumentAsync({ type: "application/json", copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets?.[0]) return undefined;
  const uri = result.assets[0].uri;
  if (Platform.OS === "web") return fetch(uri).then((response) => response.text());
  return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
}
