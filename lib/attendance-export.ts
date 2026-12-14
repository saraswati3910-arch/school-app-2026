import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

import type { AttendanceReport } from "@/lib/attendance-report";

const safeFilePart = (value: string) => value.replace(/[^a-zA-Z0-9-]/g, "-");

function fileName(report: AttendanceReport, extension: "xlsx" | "pdf") {
  return `attendance-class-${report.classNumber}-${safeFilePart(report.date)}.${extension}`;
}

function base64ToBytes(base64: string) {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function downloadOrShare(base64: string, name: string, mimeType: string) {
  if (Platform.OS === "web") {
    const blob = new Blob([base64ToBytes(base64)], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return;
  }

  const uri = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("File sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share attendance report", mimeType });
}

export async function exportAttendanceExcel(report: AttendanceReport) {
  const { buildAttendanceExcelBase64 } = await import("@/lib/attendance-export-builders");
  await downloadOrShare(
    buildAttendanceExcelBase64(report),
    fileName(report, "xlsx"),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
}

export async function exportAttendancePdf(report: AttendanceReport) {
  const { buildAttendancePdfBase64 } = await import("@/lib/attendance-export-builders");
  await downloadOrShare(await buildAttendancePdfBase64(report), fileName(report, "pdf"), "application/pdf");
}
