import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#06040b",
    foreground: "#f4f1fa",
    card: "#120d1c",
    cardForeground: "#f4f1fa",
    primary: "#7c3aed",
    primaryForeground: "#ffffff",
    secondary: "#1c152b",
    secondaryForeground: "#f4f1fa",
    muted: "#1c152b",
    mutedForeground: "#a69fb8",
    destructive: "#ff5d6c",
    destructiveForeground: "#000000",
    border: "#2a2140",
    input: "#17112a",
    accentText: "#c4b5fd",
    glow: "#5b21b6",
    glowSoft: "#2e1065",
    glass: "rgba(255,255,255,0.06)",
    glassLine: "rgba(255,255,255,0.10)",
  },
  dark: {
    background: "#06040b",
    foreground: "#f4f1fa",
    card: "#120d1c",
    cardForeground: "#f4f1fa",
    primary: "#7c3aed",
    primaryForeground: "#ffffff",
    secondary: "#1c152b",
    secondaryForeground: "#f4f1fa",
    muted: "#1c152b",
    mutedForeground: "#a69fb8",
    destructive: "#ff5d6c",
    destructiveForeground: "#000000",
    border: "#2a2140",
    input: "#17112a",
    accentText: "#c4b5fd",
    glow: "#5b21b6",
    glowSoft: "#2e1065",
    glass: "rgba(255,255,255,0.06)",
    glassLine: "rgba(255,255,255,0.10)",
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
