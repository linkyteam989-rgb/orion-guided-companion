import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassButton } from "@/components/ui/GlassButton";
import { Text } from "@/components/ui/Text";
import { listMemory, type ListMemoryOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Memory = ListMemoryOutput["memories"][number];

const OUTCOME: Record<string, string> = {
  done: "Completada",
  stopped: "Detenida",
  error: "Interrumpida por un error",
  limit: "Llegó al límite de pasos",
};

export default function MemoryScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [memories, setMemories] = useState<Memory[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    listMemory()
      .then((result) => setMemories(result.memories))
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) {
    return (
      <View className="flex-1 items-center justify-center gap-inset bg-background px-margin">
        <Text className="text-center text-[17px] leading-[22px] text-muted-foreground">No se pudo cargar la memoria de Orión.</Text>
        <GlassButton label="Reintentar" onPress={load} />
      </View>
    );
  }
  if (memories === null) {
    return (
      <View className="flex-1 gap-item bg-background px-margin pt-inset">
        {[0, 1, 2].map((row) => (
          <View key={row} className="h-[72px] rounded-control bg-muted" />
        ))}
      </View>
    );
  }
  return (
    <FlatList
      className="flex-1 bg-background"
      data={memories}
      keyExtractor={(memory) => memory.id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ ...readable, paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 32 }}
      ListHeaderComponent={
        <Text className="pb-inset text-[15px] leading-[20px] text-muted-foreground">
          Las tareas que Orión ha realizado. Las recuerda en cada conversación y tarea nueva.
        </Text>
      }
      ListEmptyComponent={
        <Text className="pt-pause text-center text-[17px] leading-[22px] text-muted-foreground">
          Aquí aparecerá cada tarea que Orión realice, con lo que hizo y cómo terminó.
        </Text>
      }
      ItemSeparatorComponent={() => <View className="ml-[36px] h-hairline bg-border" />}
      renderItem={({ item }) => (
        <View className="flex-row gap-item py-stack">
          <View className="w-[24px] items-center pt-[2px]">
            <SymbolView
              {...symbolProps(item.outcome === "done" ? "checkmark.circle" : "circle", { android: (item.outcome === "done" ? "check_circle" : "circle") as never })}
              size={20}
              tintColor={item.outcome === "done" ? colors.accentText : colors.mutedForeground}
            />
          </View>
          <View className="flex-1">
            <Text className="text-[17px] leading-[22px]">{item.task}</Text>
            <Text className="mt-inline text-[13px] leading-[18px] text-muted-foreground">
              {new Date(item.createdAt).toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} ·{" "}
              {OUTCOME[item.outcome] ?? "Completada"} · {item.steps} pasos
            </Text>
            {item.summary ? (
              <Text numberOfLines={6} className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
                {item.summary}
              </Text>
            ) : null}
          </View>
        </View>
      )}
    />
  );
}
