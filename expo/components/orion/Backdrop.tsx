import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";

import { useThemeColors } from "@/lib/theme";

// The violet light that falls from the top of every screen, edge to edge, with a faint echo rising from the bottom.
export function Backdrop() {
  const colors = useThemeColors();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={[colors.glow, colors.glowSoft, colors.background, colors.background]}
        locations={[0, 0.18, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={[colors.background, colors.glowSoft]}
        locations={[0.2, 1]}
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "22%", opacity: 0.45 }}
      />
    </View>
  );
}
