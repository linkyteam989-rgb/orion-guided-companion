import { requireOptionalNativeModule } from "expo";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HeaderActions } from "@/components/native";
import { GlassButton } from "@/components/ui/GlassButton";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { addKnowledge, ApiError, deleteKnowledge, listKnowledge, type ListKnowledgeOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

type Doc = ListKnowledgeOutput["docs"][number];
type Picker = typeof import("expo-document-picker");

const DocumentPicker: Picker | null =
  Platform.OS === "web" || requireOptionalNativeModule("ExpoDocumentPicker") ? require("expo-document-picker") : null;

const MAX_BYTES = 6 * 1024 * 1024;

function readBase64(uri: string): Promise<string> {
  return fetch(uri)
    .then((response) => response.blob())
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("read failed"));
          reader.onload = () => {
            const value = typeof reader.result === "string" ? reader.result : "";
            resolve(value.slice(value.indexOf(",") + 1));
          };
          reader.readAsDataURL(blob);
        }),
    );
}

export default function KnowledgeScreen() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    listKnowledge()
      .then((result) => setDocs(result.docs))
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const add = useCallback(async () => {
    if (!DocumentPicker) {
      toast.show({ message: "Añadir archivos estará disponible cuando la app termine de actualizarse." });
      return;
    }
    const picked = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "text/plain"], copyToCacheDirectory: true });
    const asset = picked.assets?.[0];
    if (picked.canceled || !asset) return;
    if ((asset.size ?? 0) > MAX_BYTES) {
      toast.show({ message: "El archivo supera los 6 MB. Divídelo en partes." });
      return;
    }
    const isPdf = asset.mimeType === "application/pdf" || asset.name.toLowerCase().endsWith(".pdf");
    setAdding(asset.name);
    try {
      const fileBase64 = await readBase64(asset.uri);
      const doc = await addKnowledge({ title: asset.name.replace(/\.(pdf|txt)$/i, ""), kind: isPdf ? "pdf" : "txt", fileBase64 });
      setDocs((current) => [doc, ...(current ?? [])]);
      toast.show({ message: "Orión ya puede usar este documento." });
    } catch (error) {
      const body: unknown = error instanceof ApiError ? error.body : null;
      const reason = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "No se pudo añadir el archivo.";
      toast.show({ message: reason });
    } finally {
      setAdding(null);
    }
  }, [toast]);

  const remove = useCallback(
    (doc: Doc) => {
      Alert.alert("Eliminar documento", `Orión dejará de conocer «${doc.title}».`, [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: () => {
            const previous = docs;
            setDocs((current) => (current ?? []).filter((item) => item.id !== doc.id));
            deleteKnowledge({ id: doc.id }).catch(() => {
              setDocs(previous);
              toast.show({ message: "No se pudo eliminar el documento." });
            });
          },
        },
      ]);
    },
    [docs, toast],
  );

  return (
    <View className="flex-1 bg-background">
      <HeaderActions actions={[{ icon: "plus", label: "Añadir archivo", onPress: () => void add() }]} />
      {failed ? (
        <View className="flex-1 items-center justify-center gap-inset px-margin">
          <Text className="text-center text-[17px] leading-[22px] text-muted-foreground">No se pudieron cargar los documentos.</Text>
          <GlassButton label="Reintentar" onPress={load} />
        </View>
      ) : docs === null ? (
        <View className="gap-item px-margin pt-inset">
          {[0, 1, 2].map((row) => (
            <View key={row} className="h-[64px] rounded-control bg-muted" />
          ))}
        </View>
      ) : (
        <FlatList
          data={docs}
          keyExtractor={(doc) => doc.id}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ ...readable, paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 32 }}
          ListHeaderComponent={
            <View className="pb-inset">
              <Text className="text-[15px] leading-[20px] text-muted-foreground">
                Lo que Orión sabe. Añade archivos PDF o TXT y los tendrá en cuenta en sus tareas y respuestas.
              </Text>
              {adding ? (
                <View className="mt-inset flex-row items-center gap-item">
                  <ActivityIndicator color={colors.accentText} />
                  <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">Orión está leyendo «{adding}»…</Text>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <View className="items-center gap-inset pt-pause">
              <Text className="text-center text-[17px] leading-[22px] text-muted-foreground">Aquí aparecerán los documentos de Orión.</Text>
              <GlassButton label="Añadir archivo" prominent onPress={() => void add()} />
            </View>
          }
          ItemSeparatorComponent={() => <View className="ml-[36px] h-hairline bg-border" />}
          renderItem={({ item }) => (
            <View className="min-h-[64px] flex-row items-center gap-item py-stack">
              <SymbolView {...symbolProps("doc.text")} size={22} tintColor={colors.accentText} />
              <View className="flex-1">
                <Text className="text-[17px] leading-[22px]">{item.title}</Text>
                <Text className="text-[15px] leading-[20px] text-muted-foreground">
                  {item.source.toUpperCase()} · {Math.max(1, Math.round(item.charCount / 1000)).toLocaleString("es")} mil caracteres
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Eliminar ${item.title}`}
                onPress={() => remove(item)}
                className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
              >
                <SymbolView {...symbolProps("trash", { android: "delete" as never })} size={20} tintColor={colors.mutedForeground} />
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}
