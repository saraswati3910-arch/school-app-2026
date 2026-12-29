import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Platform, useWindowDimensions } from "react-native";

import { HapticTab } from "@/components/haptic-tab";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useColors } from "@/hooks/use-colors";
import { useSchoolData } from "@/lib/school-store";

export default function TabLayout() {
  const colors = useColors();
  const { width: windowWidth } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && windowWidth >= 1100;
  const { access } = useSchoolData();
  const guardian = access.role === "guardian";
  const accountant = access.role === "accountant";
  const canUseAccounting = access.canManageAccounting && !access.sharedGuest;
  const insets = useSafeAreaInsets();
  const bottomPadding = Platform.OS === "web" ? 12 : Math.max(insets.bottom, 8);
  const tabBarHeight = 56 + bottomPadding;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.icon,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarPosition: isDesktop ? "left" : "bottom",
        tabBarVariant: isDesktop ? "material" : undefined,
        tabBarLabelPosition: isDesktop ? "beside-icon" : "below-icon",
        tabBarLabelStyle: isDesktop ? { fontSize: 13, fontWeight: "600" } : undefined,
        tabBarItemStyle: isDesktop
          ? { minHeight: 48, borderRadius: 12, marginHorizontal: 4, marginVertical: 3, paddingHorizontal: 10, justifyContent: "flex-start" }
          : undefined,
        tabBarActiveBackgroundColor: isDesktop ? (colors.background === "#101827" ? "#253754" : "#E7EFFD") : undefined,
        tabBarStyle: isDesktop
          ? {
              width: 232,
              height: "100%",
              paddingTop: 20,
              paddingBottom: 20,
              paddingHorizontal: 12,
              backgroundColor: colors.background,
              borderRightColor: colors.border,
              borderRightWidth: 1,
              borderTopWidth: 0,
            }
          : {
              paddingTop: 8,
              paddingBottom: bottomPadding,
              height: tabBarHeight,
              backgroundColor: colors.background,
              borderTopColor: colors.border,
              borderTopWidth: 0.5,
            },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Today",
          tabBarIcon: ({ color }) => <IconSymbol size={isDesktop ? 22 : 28} name="house.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="accounting-workspace"
        options={{
          title: "Accounting",
          href: canUseAccounting ? undefined : null,
          tabBarIcon: ({ color }) => <IconSymbol size={isDesktop ? 22 : 27} name="creditcard.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="students"
        options={{
          title: "Students",
          href: guardian || accountant ? null : undefined,
          tabBarIcon: ({ color }) => <IconSymbol size={isDesktop ? 22 : 27} name="person.2.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          href: accountant ? null : undefined,
          title: "Attendance",
          tabBarIcon: ({ color }) => <IconSymbol size={isDesktop ? 22 : 27} name="checkmark.circle.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="exams"
        options={{
          href: accountant ? null : undefined,
          title: "Exams",
          tabBarIcon: ({ color }) => <IconSymbol size={isDesktop ? 22 : 27} name="graduationcap.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="assessment"
        options={{
          title: "Assessment",
          href: accountant ? null : undefined,
          tabBarIcon: ({ color }) => <IconSymbol size={isDesktop ? 22 : 27} name="chart.bar.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="homework"
        options={{
          href: accountant ? null : undefined,
          title: "Homework",
          tabBarIcon: ({ color }) => <IconSymbol size={isDesktop ? 22 : 27} name="book.closed.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="teachers"
        options={{
          href: accountant ? null : undefined,
          title: "Teachers",
          tabBarIcon: ({ color }) => <IconSymbol size={isDesktop ? 22 : 27} name="person.3.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="proxy"
        options={{
          href: accountant ? null : undefined,
          title: "Proxy",
          tabBarIcon: ({ color }) => <IconSymbol size={isDesktop ? 22 : 27} name="calendar.badge.clock" color={color} />,
        }}
      />
    </Tabs>
  );
}
