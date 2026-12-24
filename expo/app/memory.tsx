import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassButton } from "@/components/ui/GlassButton";
import { Text } from "@/components/ui/Text";
import { forgetUserMemory, listUserMemories, type ListUserMemoriesOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Person = ListUserMemoriesOutput["people"][number];

// Orión's memory of the Builda users she interacts with, one group per person.
export default function MemoryScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    listUserMemories()
      .then((result) => setPeople(result.people))
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const forget = (person: string, id: string) => {
    Alert.alert("Borrar este recuerdo", `Orión olvidará esto sobre ${person}. No se puede deshacer.`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Borrar",
        style: "destructive",
        onPress: () => {
          forgetUserMemory({ id })
            .then(load)
            .catch(() => Alert.alert("No se pudo borrar el recuerdo", "Inténtalo de nuevo."));
        },
      },
    ]);
  };

  if (failed) {
    return (
      <View className="flex-1 items-center justify-center gap-inset bg-background px-margin">
        <Text className="text-center text-[17px] leading-[22px] text-muted-foreground">No se pudo cargar la memoria de Orión.</Text>
        <GlassButton label="Reintentar" onPress={load} />
      </View>
    );
  }
  if (people === null) {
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
      data={people}
      keyExtractor={(person) => person.person}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ ...readable, paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 32 }}
      ListHeaderComponent={
        <Text className="pb-inset text-[15px] leading-[20px] text-muted-foreground">
          Lo que Orión recuerda de cada usuario de Builda con quien ha interactuado.
        </Text>
      }
      ListEmptyComponent={
        <Text className="pt-pause text-center text-[17px] leading-[22px] text-muted-foreground">
          Aquí aparecerá cada usuario de Builda con quien Orión interactúe, con lo que recuerda de esa persona.
        </Text>
      }
      ItemSeparatorComponent={() => <View className="h-hairline bg-border" />}
      renderItem={({ item }) => (
        <View className="py-stack">
          <View className="flex-row items-center gap-item">
            <SymbolView {...symbolProps("person.circle", { android: "account_circle" as never })} size={22} tintColor={colors.accentText} />
            <Text className="flex-1 text-[17px] font-semibold leading-[22px]">{item.person}</Text>
            <Text className="text-[13px] leading-[18px] text-muted-foreground">
              {item.notes.length} {item.notes.length === 1 ? "recuerdo" : "recuerdos"}
            </Text>
          </View>
          {item.notes.map((note) => (
            <View key={note.id} className="ml-[34px] flex-row items-center gap-item">
              <View className="flex-1 py-inline">
                <Text className="text-[15px] leading-[20px]">{note.note}</Text>
                <Text className="text-[13px] leading-[18px] text-muted-foreground">
                  {new Date(note.createdAt).toLocaleString("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Borrar recuerdo de ${item.person}`}
                onPress={() => forget(item.person, note.id)}
                className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
              >
                <SymbolView {...symbolProps("trash", { android: "delete" as never })} size={18} tintColor={colors.mutedForeground} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    />
  );
}
