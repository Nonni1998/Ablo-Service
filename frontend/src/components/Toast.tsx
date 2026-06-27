import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius, spacing } from "@/src/theme";

type Props = { visible: boolean; message: string; type?: "success" | "error" };

export default function Toast({ visible, message, type = "success" }: Props) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(20);

  useEffect(() => {
    opacity.value = withTiming(visible ? 1 : 0, { duration: 220 });
    translateY.value = withTiming(visible ? 0 : 20, { duration: 220 });
  }, [visible]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  if (!visible && opacity.value === 0) return null;

  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, style]} testID="toast">
      <View style={[styles.toast, { borderColor: type === "success" ? colors.success : colors.error }]}>
        <Ionicons
          name={type === "success" ? "checkmark-circle" : "alert-circle"}
          size={20}
          color={type === "success" ? colors.success : colors.error}
        />
        <Text style={styles.text}>{message}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    bottom: 100,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 1000,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceTertiary,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    maxWidth: "88%",
  },
  text: { color: colors.onSurface, fontFamily: fonts.bodySemi, fontSize: 14 },
});
