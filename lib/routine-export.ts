import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

import type { ProxyHistoryExportReport, ProxyScheduleExportReport, RoutineExportReport } from "@/lib/routine-export-builders";

const safeFilePart = (value: string) => value.replace(/[^a-zA-Z0-9-]/g, "-");

function base64ToBytes(base64: string) {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function downloadOrShare(base64: string, fileName: string, mimeType: string) {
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
  if (!(await Sharing.isAvailableAsync())) throw new Error("File sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share school schedule", mimeType });
}

export async function exportRoutineExcel(report: RoutineExportReport) {
  const { buildRoutineExcelBase64 } = await import("@/lib/routine-export-builders");
  await downloadOrShare(buildRoutineExcelBase64(report), `class-${report.classNumber}-routine-${safeFilePart(report.term)}-${safeFilePart(report.day)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

export async function exportRoutinePdf(report: RoutineExportReport) {
  const { buildRoutinePdfBase64 } = await import("@/lib/routine-export-builders");
  await downloadOrShare(await buildRoutinePdfBase64(report), `class-${report.classNumber}-routine-${safeFilePart(report.term)}-${safeFilePart(report.day)}.pdf`, "application/pdf");
}

export async function exportProxyScheduleExcel(report: ProxyScheduleExportReport) {
  const { buildProxyScheduleExcelBase64 } = await import("@/lib/routine-export-builders");
  await downloadOrShare(buildProxyScheduleExcelBase64(report), `proxy-schedule-${safeFilePart(report.date)}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

export async function exportProxyHistoryExcel(report: ProxyHistoryExportReport) {
  const { buildProxyHistoryExcelBase64 } = await import("@/lib/routine-export-builders");
  await downloadOrShare(buildProxyHistoryExcelBase64(report), "saved-proxy-history-date-wise.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

export async function exportProxyHistoryPdf(report: ProxyHistoryExportReport) {
  const { buildProxyHistoryPdfBase64 } = await import("@/lib/routine-export-builders");
  await downloadOrShare(await buildProxyHistoryPdfBase64(report), "saved-proxy-history-date-wise.pdf", "application/pdf");
}

export async function exportProxySchedulePdf(report: ProxyScheduleExportReport) {
  const { buildProxySchedulePdfBase64 } = await import("@/lib/routine-export-builders");
  await downloadOrShare(await buildProxySchedulePdfBase64(report), `proxy-schedule-${safeFilePart(report.date)}.pdf`, "application/pdf");
}
