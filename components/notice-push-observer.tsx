import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";

export function NoticePushObserver() {
  const router = useRouter();
  useEffect(() => {
    if (Platform.OS === "web") return;
    const redirect = (response: Notifications.NotificationResponse) => {
      const screen = response.notification.request.content.data?.screen;
      if (typeof screen === "string" && (screen === "/notices" || screen === "/admin-messages" || screen === "/notifications" || screen === "/attendance")) router.push(screen as never);
    };
    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse) redirect(lastResponse);
    const subscription = Notifications.addNotificationResponseReceivedListener(redirect);
    return () => subscription.remove();
  }, [router]);
  return null;
}
