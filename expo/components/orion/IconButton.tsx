import { SymbolView } from "expo-symbols";
import { Pressable } from "react-native";

import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type SymbolArgs = Parameters<typeof symbolProps>;

export function IconButton({
  symbol,
  android,
  label,
  onPress,
  filled,
  disabled,
}: {
  symbol: SymbolArgs[0];
  android: NonNullable<NonNullable<SymbolArgs[1]>["android"]>;
  label: string;
  onPress: () => void;
  filled?: boolean;
  disabled?: boolean;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      className="active:opacity-70"
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: filled ? colors.primary : colors.glass,
        borderWidth: filled ? 0 : 1,
        borderColor: colors.glassLine,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <SymbolView {...symbolProps(symbol, { android })} size={20} tintColor={filled ? colors.primaryForeground : colors.foreground} />
    </Pressable>
  );
}
