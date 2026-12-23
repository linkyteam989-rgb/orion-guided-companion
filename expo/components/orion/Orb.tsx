import { Image } from "expo-image";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { useReduceMotion } from "@/lib/motion";
import { useThemeColors } from "@/lib/theme";

// Orión's face. The halo breathes while she works and rests when she is idle.
export function Orb({ size, active }: { size: number; active: boolean }) {
  const colors = useThemeColors();
  const reduce = useReduceMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (active && !reduce) {
      pulse.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.cubic) }), -1, true);
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 300 });
    }
    return () => cancelAnimation(pulse);
  }, [active, reduce, pulse]);

  const halo = useAnimatedStyle(() => ({
    opacity: 0.35 + pulse.value * 0.45,
    transform: [{ scale: 1 + pulse.value * 0.12 }],
  }));

  const haloSize = size * 1.5;
  return (
    <View style={{ width: haloSize, height: haloSize, alignItems: "center", justifyContent: "center" }}>
      <Animated.View
        style={[
          {
            position: "absolute",
            width: haloSize,
            height: haloSize,
            borderRadius: haloSize / 2,
            backgroundColor: colors.glow,
            boxShadow: `0 0 ${Math.round(size * 0.6)}px ${Math.round(size * 0.15)}px ${colors.glow}`,
          },
          halo,
        ]}
      />
      <Image
        source={require("../../assets/orb.png")}
        accessibilityLabel="Orión"
        contentFit="cover"
        style={{ width: size, height: size, borderRadius: size / 2 }}
      />
    </View>
  );
}
