import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

export type NoticeAttachmentDraft = {
  fileName: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  byteSize: number;
  base64: string;
};

const MAX_ATTACHMENT_BYTES = 2_500_000;

function supportedMimeType(fileName: string, mimeType?: string | null): NoticeAttachmentDraft["mimeType"] | undefined {
  if (mimeType === "image/jpeg" || mimeType === "image/png" || mimeType === "image/webp" || mimeType === "application/pdf") return mimeType;
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return undefined;
}

function byteSizeFromBase64(base64: string) {
  const normalized = base64.replace(/^data:[^;]+;base64,/, "");
  const padding = normalized.endsWith("==") ? 2 : normalized.endsWith("=") ? 1 : 0;
  return Math.floor((normalized.length * 3) / 4) - padding;
}

async function webBase64(asset: DocumentPicker.DocumentPickerAsset) {
  if (asset.base64) return asset.base64.replace(/^data:[^;]+;base64,/, "");
  const blob = await fetch(asset.uri).then((response) => response.blob());
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The selected attachment could not be read."));
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^;]+;base64,/, ""));
    reader.readAsDataURL(blob);
  });
}

export async function pickNoticeAttachment(): Promise<NoticeAttachmentDraft | undefined> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return undefined;
  const asset = result.assets[0];
  const mimeType = supportedMimeType(asset.name, asset.mimeType);
  if (!mimeType) throw new Error("Only JPG, PNG, WEBP photos or PDF files can be attached.");
  if (asset.size && asset.size > MAX_ATTACHMENT_BYTES) throw new Error("The attachment must be 2.5 MB or smaller.");
  const base64 = Platform.OS === "web"
    ? await webBase64(asset)
    : await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
  const byteSize = byteSizeFromBase64(base64);
  if (!byteSize || byteSize > MAX_ATTACHMENT_BYTES) throw new Error("The attachment must be 2.5 MB or smaller.");
  return { fileName: asset.name, mimeType, byteSize, base64 };
}
