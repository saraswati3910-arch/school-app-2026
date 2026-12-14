import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";

export type HomeworkAttachmentDraft = {
  fileName: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  byteSize: number;
  base64: string;
  uri: string;
};

const MAX_ATTACHMENT_BYTES = 2_500_000;

function byteSizeFromBase64(base64: string) {
  const normalized = base64.replace(/^data:[^;]+;base64,/, "");
  const padding = normalized.endsWith("==") ? 2 : normalized.endsWith("=") ? 1 : 0;
  return Math.floor((normalized.length * 3) / 4) - padding;
}

async function webBase64(uri: string) {
  const blob = await fetch(uri).then((response) => response.blob());
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The selected photo could not be read."));
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^;]+;base64,/, ""));
    reader.readAsDataURL(blob);
  });
}

export async function pickHomeworkPhoto(source: "camera" | "library"): Promise<HomeworkAttachmentDraft | undefined> {
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== "granted") throw new Error("Camera permission is required to take a homework photo.");
  }
  const result = source === "camera"
    ? await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 0.72, mediaTypes: ["images"] })
    : await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, quality: 0.72, mediaTypes: ["images"] });
  if (result.canceled) return undefined;
  const asset = result.assets[0];
  const mimeType = asset.mimeType === "image/png" ? "image/png" : asset.mimeType === "image/webp" ? "image/webp" : "image/jpeg";
  const base64 = Platform.OS === "web"
    ? await webBase64(asset.uri)
    : await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
  const byteSize = byteSizeFromBase64(base64);
  if (!byteSize || byteSize > MAX_ATTACHMENT_BYTES) throw new Error("The homework photo must be 2.5 MB or smaller.");
  const extension = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  return { fileName: asset.fileName ?? `homework-photo-${Date.now()}.${extension}`, mimeType, byteSize, base64, uri: asset.uri };
}
