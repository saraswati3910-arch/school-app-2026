import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

function base64ToBytes(base64: string) {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function exportMonthlyAttendanceExcel(input: Parameters<(typeof import("./monthly-attendance-export-builders"))["buildMonthlyAttendanceExcelBase64"]>[0]) {
  const { buildMonthlyAttendanceExcelBase64 } = await import("./monthly-attendance-export-builders");
  const fileName = `monthly-attendance-${input.month}-${input.classNumber === "all" ? "classes-1-10" : `class-${input.classNumber}`}.xlsx`;
  const base64 = buildMonthlyAttendanceExcelBase64(input);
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
  if (!(await Sharing.isAvailableAsync())) throw new Error("Attendance report sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share the monthly attendance report", mimeType });
}
