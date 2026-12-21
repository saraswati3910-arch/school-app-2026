import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HapticTab } from "@/components/haptic-tab";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { Platform } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { useSchoolData } from "@/lib/school-store";

export default function TabLayout() {
  const colors = useColors();
  const { access } = useSchoolData();
  const guardian = access.role === "guardian";
  const accountant = access.role === "accountant";
  const insets = useSafeAreaInsets();
  const bottomPadding = Platform.OS === "web" ? 12 : Math.max(insets.bottom, 8);
  const tabBarHeight = 56 + bottomPadding;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.tint,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarStyle: {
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
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="house.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="students"
        options={{
          title: "Students",
          href: guardian || accountant ? null : undefined,
          tabBarIcon: ({ color }) => <IconSymbol size={27} name="person.2.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          href: accountant ? null : undefined,
          title: "Attendance",
          tabBarIcon: ({ color }) => <IconSymbol size={27} name="checkmark.circle.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="exams"
        options={{
          href: accountant ? null : undefined,
          title: "Exams",
          tabBarIcon: ({ color }) => <IconSymbol size={27} name="graduationcap.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="assessment"
        options={{
          title: "Assessment",
          href: accountant ? null : undefined,
          tabBarIcon: ({ color }) => <IconSymbol size={27} name="chart.bar.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="homework"
        options={{
          href: accountant ? null : undefined,
          title: "Homework",
          tabBarIcon: ({ color }) => <IconSymbol size={27} name="book.closed.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="teachers"
        options={{
          href: accountant ? null : undefined,
          title: "Teachers",
          href: undefined,
          tabBarIcon: ({ color }) => <IconSymbol size={27} name="person.3.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="proxy"
        options={{
          href: accountant ? null : undefined,
          title: "Proxy",
          href: undefined,
          tabBarIcon: ({ color }) => <IconSymbol size={27} name="calendar.badge.clock" color={color} />,
        }}
      />
    </Tabs>
  );
}
