import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet } from "react-native";

import { useThemeColors } from "@/lib/theme";

// The violet light that falls from the top of every screen.
export function Backdrop() {
  const colors = useThemeColors();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[colors.glowSoft, colors.background, colors.background]}
      locations={[0, 0.45, 1]}
      style={StyleSheet.absoluteFill}
    />
  );
}
