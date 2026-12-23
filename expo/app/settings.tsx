import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Stepper, Toggle } from "@/components/native";
import { GlassButton } from "@/components/ui/GlassButton";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { readable } from "@/lib/layout";
import { useAccess } from "@/lib/orion/access";
import { defaultSettings, loadGatewayKey, loadSettings, saveGatewayKey, saveSettings, type OrionSettings } from "@/lib/orion/settings";
import { signOut } from "@/lib/supabase-auth";
import { useThemeColors } from "@/lib/theme";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const colors = useThemeColors();
  return (
    <View className="mb-group">
      <Text className="mb-item text-[13px] uppercase text-muted-foreground" style={{ letterSpacing: 0.6 }}>
        {title}
      </Text>
      <View style={{ backgroundColor: colors.glass, borderColor: colors.glassLine, borderWidth: 1 }} className="gap-inset rounded-card p-inset">
        {children}
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const access = useAccess();
  const [settings, setSettings] = useState<OrionSettings>(defaultSettings);
  const [apiKey, setApiKey] = useState("");

  useEffect(() => {
    void loadSettings().then(setSettings);
    void loadGatewayKey().then(setApiKey);
  }, []);

  const update = (patch: Partial<OrionSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    void saveSettings(next);
  };

  const saveGateway = () => {
    const baseUrl = settings.baseUrl.trim().replace(/\/+$/, "");
    if (!/^https:\/\/.+/.test(baseUrl) || !settings.model.trim() || !apiKey.trim()) {
      toast.show({ message: "Completa la dirección (https), el modelo y la clave." });
      return;
    }
    update({ baseUrl, model: settings.model.trim() });
    void saveGatewayKey(apiKey.trim()).then(() => toast.show({ message: "Servicio personalizado guardado." }));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...readable, paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 32 }}
      >
        <Section title="Modelo">
          <View>
            <Text className="text-[17px] leading-[22px]">GPT-6 Luna</Text>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">Modelo principal de Orión</Text>
          </View>
          <Toggle
            label="Usar otro servicio de IA"
            detail="Para seguir trabajando si se agota el crédito o el límite del modelo principal"
            value={settings.useCustom}
            onChange={(useCustom) => update({ useCustom })}
          />
          {settings.useCustom ? (
            <View className="gap-item">
              <Input
                value={settings.baseUrl}
                onChangeText={(baseUrl) => setSettings({ ...settings, baseUrl })}
                placeholder="https://api.ejemplo.com/v1"
                accessibilityLabel="Dirección del servicio"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
              <Input
                value={settings.model}
                onChangeText={(model) => setSettings({ ...settings, model })}
                placeholder="Nombre del modelo"
                accessibilityLabel="Modelo"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Input
                value={apiKey}
                onChangeText={setApiKey}
                placeholder="Clave del servicio"
                accessibilityLabel="Clave del servicio"
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
              <Text className="text-[13px] leading-[18px] text-muted-foreground">
                Debe aceptar el formato de OpenAI (chat/completions) e imágenes. La clave se guarda solo en este teléfono.
              </Text>
              <GlassButton label="Guardar servicio" prominent fullWidth onPress={saveGateway} />
            </View>
          ) : null}
        </Section>

        <Section title="Tareas">
          <Toggle
            label="Voz mientras trabaja"
            detail="Orión te escucha y te responde sin detener la tarea"
            value={settings.voice}
            onChange={(voice) => update({ voice })}
          />
          <Stepper
            label="Límite de pasos"
            detail="Orión se detiene al llegar a este número"
            value={settings.maxSteps}
            min={10}
            max={150}
            step={10}
            onChange={(maxSteps) => update({ maxSteps })}
          />
        </Section>

        <Section title="Cuenta">
          <Text className="text-[17px] leading-[22px]">{access.status === "ready" ? access.email : "…"}</Text>
          <GlassButton label="Cerrar sesión" fullWidth onPress={() => void signOut()} />
        </Section>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
