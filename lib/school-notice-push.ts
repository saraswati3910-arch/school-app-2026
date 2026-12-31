import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export const SCHOOL_NOTIFICATION_CHANNEL = "school-alerts";
export const ATTENDANCE_REMINDER_CHANNEL = "attendance-reminders";

export type SchoolNoticePushRegistration = {
  expoPushToken: string;
  platform: "ios" | "android";
};

export async function registerForSchoolNoticePush(): Promise<SchoolNoticePushRegistration | null> {
  if (Platform.OS === "web") return null;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(SCHOOL_NOTIFICATION_CHANNEL, {
      name: "School alerts",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 120, 250],
      lightColor: "#1D4ED8",
      sound: "default",
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }
  const existing = await Notifications.getPermissionsAsync();
  const permission = existing.status === "granted" ? existing : await Notifications.requestPermissionsAsync();
  if (permission.status !== "granted") {
    throw new Error("Android notification permission is off. Enable notifications for this app in system settings, then reopen the app.");
  }

  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) {
    throw new Error("Expo project ID is missing from this Android build. Create an EAS-linked build before testing push notifications.");
  }
  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  if (Platform.OS !== "ios" && Platform.OS !== "android") return null;
  return { expoPushToken: token.data, platform: Platform.OS };
}

/**
 * Remove reminders created by older app versions. The conditional 11:00 AM
 * reminder is now sent by the school server only to teachers whose home-class
 * attendance is still missing for the current B.S. date.
 */
export async function scheduleAttendanceReminder(_homeClass?: number) {
  if (Platform.OS === "web") return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of scheduled) {
    if (item.content.data?.kind === "attendance-reminder") {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }
}
