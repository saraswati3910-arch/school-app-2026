import { Image, Platform, StyleSheet, View, useWindowDimensions, type ViewProps } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";

import { cn } from "@/lib/utils";

export interface ScreenContainerProps extends ViewProps {
  /**
   * SafeArea edges to apply. Defaults to ["top", "left", "right"].
   * Bottom is typically handled by Tab Bar.
   */
  edges?: Edge[];
  /**
   * Tailwind className for the content area.
   */
  className?: string;
  /**
   * Additional className for the outer container (background layer).
   */
  containerClassName?: string;
  /**
   * Additional className for the SafeAreaView (content layer).
   */
  safeAreaClassName?: string;
}

/**
 * A container component that properly handles SafeArea and background colors.
 *
 * The outer View extends to full screen (including status bar area) with the background color,
 * while the inner SafeAreaView ensures content is within safe bounds.
 *
 * Usage:
 * ```tsx
 * <ScreenContainer className="p-4">
 *   <Text className="text-2xl font-bold text-foreground">
 *     Welcome
 *   </Text>
 * </ScreenContainer>
 * ```
 */
export function ScreenContainer({
  children,
  edges = ["top", "left", "right"],
  className,
  containerClassName,
  safeAreaClassName,
  style,
  ...props
}: ScreenContainerProps) {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && width >= 1100;

  return (
    <View
      className={cn(
        "flex-1",
        "bg-background",
        containerClassName
      )}
      {...props}
    >
      <Image
        accessible={false}
        blurRadius={1}
        resizeMode="cover"
        source={require("../assets/images/school-building-background.jpg")}
        style={[styles.backgroundImage, isDesktop && styles.desktopBackgroundImage]}
      />
      <View pointerEvents="none" style={[styles.backgroundOverlay, isDesktop && styles.desktopBackgroundOverlay]} />
      <SafeAreaView
        edges={edges}
        className={cn("flex-1", safeAreaClassName)}
        style={style}
      >
        <View className={cn("flex-1", className)} style={isDesktop ? styles.desktopContent : undefined}>{children}</View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  backgroundImage: { ...StyleSheet.absoluteFillObject, opacity: 0.78 },
  desktopBackgroundImage: { opacity: 0.08 },
  backgroundOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(232, 243, 255, 0.18)" },
  desktopBackgroundOverlay: { backgroundColor: "rgba(247, 249, 252, 0.90)" },
  desktopContent: { width: "100%", maxWidth: 1600, alignSelf: "center" },
});
