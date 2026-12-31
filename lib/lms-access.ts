export const LMS_CLASS_LEVELS = ["nursery", "kg", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] as const;
export type LmsClassLevel = (typeof LMS_CLASS_LEVELS)[number];

export function isLmsClassLevel(value: string): value is LmsClassLevel {
  return (LMS_CLASS_LEVELS as readonly string[]).includes(value);
}

export function canManageLmsContent(role: string, actorEmail: string, ownerEmail: string): boolean {
  if (role === "admin") return true;
  const teacherRole = role === "attendance_teacher" || role === "class_teacher" ||
    role === "attendance_class_teacher" || role === "principal";
  return teacherRole && actorEmail.trim().toLowerCase() === ownerEmail.trim().toLowerCase();
}

export function isAllowedLmsExternalUrl(value: string, resourceType: "link" | "video", sourceProvider: "youtube" | "external"): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    if (resourceType !== "video" || sourceProvider !== "youtube") return true;
    const host = url.hostname.toLowerCase();
    return host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be";
  } catch {
    return false;
  }
}
