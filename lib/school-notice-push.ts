import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { getClassLabel, type SchoolClass } from "@/lib/school-data";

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

export async function scheduleAttendanceReminder(homeClass?: SchoolClass) {
  if (Platform.OS === "web") return;
  const permission = await Notifications.getPermissionsAsync();
  if (permission.status !== "granted") return;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(ATTENDANCE_REMINDER_CHANNEL, {
      name: "Attendance reminders",
      description: "Daily reminder to update the assigned Home Class attendance.",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 350, 150, 350],
      lightColor: "#1D4ED8",
      sound: "default",
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of scheduled) {
    if (item.content.data?.kind === "attendance-reminder") {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }

  // Do not leave a previous teacher's reminder active for a guardian or
  // account without an assigned Home Class.
  if (homeClass === undefined) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "बिहान ११ बजे: हाजिरी अपडेट",
      body: `${getClassLabel(homeClass)} को आजको हाजिरी अपडेट गर्नुहोस्।`,
      sound: "default",
      data: { kind: "attendance-reminder", screen: "/attendance", classNumber: homeClass },
      ...(Platform.OS === "android" ? { channelId: ATTENDANCE_REMINDER_CHANNEL } : {}),
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 11, minute: 0 },
  });
}
