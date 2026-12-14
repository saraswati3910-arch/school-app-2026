import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

import type { ClassStudentDetailsExport } from "@/lib/student-export-builders";

function base64ToBytes(base64: string) {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function exportClassStudentDetailsExcel(report: ClassStudentDetailsExport) {
  const { buildClassStudentDetailsExcelBase64 } = await import("@/lib/student-export-builders");
  const fileName = `class-${report.classNumber}-student-details.xlsx`;
  const base64 = buildClassStudentDetailsExcelBase64(report);
  const mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  if (Platform.OS === "web") {
    const blob = new Blob([base64ToBytes(base64)], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return;
  }

  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Excel sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share class student details", mimeType });
}

export async function exportConsolidatedStudentDetailsExcel(report: import("@/lib/student-export-builders").ConsolidatedStudentDetailsExport) {
  const { buildConsolidatedStudentDetailsExcelBase64 } = await import("@/lib/student-export-builders");
  const fileName = "shree-saraswati-student-details-classes-1-10.xlsx";
  const base64 = buildConsolidatedStudentDetailsExcelBase64(report);
  const mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  if (Platform.OS === "web") {
    const blob = new Blob([base64ToBytes(base64)], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return;
  }

  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Excel sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share all class student details", mimeType });
}
