import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Backdrop } from "@/components/orion/Backdrop";
import { GoogleButton } from "@/components/orion/GoogleButton";
import { IconButton } from "@/components/orion/IconButton";
import { Orb } from "@/components/orion/Orb";
import { GlassButton } from "@/components/ui/GlassButton";
import { Text } from "@/components/ui/Text";
import { lovable, NativeSignInError } from "@/integrations/lovable";
import { readable } from "@/lib/layout";
import { useAccess } from "@/lib/orion/access";
import { send as sendToOrion, stopTask, useAgent, type AgentStatus, type LogEntry, type LogKind } from "@/lib/orion/agent";
import { signOut } from "@/lib/supabase-auth";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { OrionControl } from "@/modules/orion-control";

const DISPLAY = "Sora_600SemiBold";

export default function HomeScreen() {
  const access = useAccess();
  if (access.status === "loading") return <Waiting />;
  if (access.status === "signedOut") return <SignIn />;
  if (access.status === "denied") return <Denied email={access.email} />;
  if (access.status === "error") return <Failed retry={access.retry} />;
  return <Console />;
}

function Shell({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-background">
      <Backdrop />
      <View
        style={{ flex: 1, paddingTop: insets.top + 48, paddingBottom: insets.bottom + 32 }}
        className="items-center justify-between px-margin"
      >
        {children}
      </View>
    </View>
  );
}

function Waiting() {
  return (
    <Shell>
      <View className="flex-1 items-center justify-center gap-group">
        <Orb size={132} active />
        <View className="h-[22px] w-[160px] rounded-control bg-muted" />
      </View>
    </Shell>
  );
}

function SignIn() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const signIn = () => {
    setBusy(true);
    setFailed(false);
    lovable.auth
      .signInWithOAuth("google")
      .then((result) => {
        const cancelled = result.error instanceof NativeSignInError && result.error.code === "cancelled";
        if (result.error && !cancelled) setFailed(true);
      })
      .catch(() => setFailed(true))
      .finally(() => setBusy(false));
  };
  return (
    <Shell>
      <View className="flex-1 items-center justify-center gap-group">
        <Orb size={148} active={false} />
        <View className="items-center gap-stack">
          <Text style={{ fontFamily: DISPLAY, fontSize: 34, lineHeight: 42, letterSpacing: -0.6 }}>Orión Infinity</Text>
          <Text className="text-center text-[17px] leading-[22px] text-muted-foreground">
            Herramienta interna. Entra con la cuenta de Google autorizada.
          </Text>
        </View>
      </View>
      <View className="w-full max-w-[420px] gap-item">
        {failed ? <Text className="text-center text-[15px] text-destructive">No se pudo iniciar sesión. Inténtalo de nuevo.</Text> : null}
        <GoogleButton onPress={signIn} disabled={busy} />
      </View>
    </Shell>
  );
}

function Denied({ email }: { email: string }) {
  return (
    <Shell>
      <View className="flex-1 items-center justify-center gap-group">
        <Orb size={120} active={false} />
        <View className="items-center gap-stack">
          <Text style={{ fontFamily: DISPLAY, fontSize: 22, lineHeight: 28 }} className="text-center">
            Esta cuenta no tiene acceso
          </Text>
          <Text className="text-center text-[17px] leading-[22px] text-muted-foreground">
            {email} no está en la lista de personas autorizadas de Orión.
          </Text>
        </View>
      </View>
      <GlassButton label="Usar otra cuenta" fullWidth onPress={() => void signOut()} />
    </Shell>
  );
}

function Failed({ retry }: { retry: () => void }) {
  return (
    <Shell>
      <View className="flex-1 items-center justify-center gap-group">
        <Orb size={120} active={false} />
        <Text className="text-center text-[17px] leading-[22px] text-muted-foreground">
          No se pudo comprobar tu acceso. Revisa la conexión.
        </Text>
      </View>
      <GlassButton label="Reintentar" prominent fullWidth onPress={retry} />
    </Shell>
  );
}

const HEADLINE: Record<AgentStatus, string> = {
  idle: "En espera",
  working: "Trabajando",
  waiting: "Observando la pantalla",
  asking: "Necesita tu respuesta",
};

const LOG_ICON: Record<LogKind, { sf: Parameters<typeof symbolProps>[0]; android: string }> = {
  step: { sf: "hand.tap", android: "touch_app" },
  wait: { sf: "eye", android: "visibility" },
  say: { sf: "waveform", android: "graphic_eq" },
  heard: { sf: "mic", android: "mic" },
  note: { sf: "circle", android: "circle" },
  error: { sf: "exclamationmark.triangle", android: "warning" },
  done: { sf: "checkmark.circle", android: "check_circle" },
};

function useServiceEnabled(): boolean {
  const [enabled, setEnabled] = useState(() => OrionControl?.isServiceEnabled() ?? false);
  useEffect(() => {
    const refresh = () => setEnabled(OrionControl?.isServiceEnabled() ?? false);
    const fromService = OrionControl?.addListener("onServiceState", (event) => setEnabled(event.enabled));
    const fromApp = AppState.addEventListener("change", refresh);
    return () => {
      fromService?.remove();
      fromApp.remove();
    };
  }, []);
  return enabled;
}

function Console() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const agent = useAgent();
  const enabled = useServiceEnabled();
  const [draft, setDraft] = useState("");
  const running = agent.status !== "idle";
  const text = draft.trim();

  const send = useCallback(() => {
    if (!text) return;
    setDraft("");
    void sendToOrion(text);
  }, [text]);

  const header = (
    <View className="items-center pb-group">
      <Orb size={132} active={running} />
      <Text style={{ fontFamily: DISPLAY, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 }} className="mt-item">
        {HEADLINE[agent.status]}
      </Text>
      <Text className="mt-inline text-center text-[15px] leading-[20px] text-muted-foreground">
        {running
          ? `${agent.step > 0 ? `Paso ${agent.step}` : "Pensando"}${agent.listening ? " · te escucha" : ""}`
          : enabled
            ? "Háblale o pídele una tarea"
            : "Falta activar el control de pantalla"}
      </Text>
      {!enabled ? <Setup /> : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Backdrop />
      {/* The bar floats over the list, so the orb's light reaches the top of the screen instead of being cut by the list's edge. */}
      <View
        style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 1, paddingTop: insets.top + 8 }}
        className="flex-row items-center justify-between px-margin"
      >
        <Text style={{ fontFamily: DISPLAY, fontSize: 15, color: colors.accentText }}>Orión Infinity</Text>
        <View className="flex-row gap-stack">
          <IconButton symbol="clock.arrow.circlepath" android="history" label="Memoria" onPress={() => router.push("/memory")} />
          <IconButton symbol="books.vertical" android="menu_book" label="Conocimiento" onPress={() => router.push("/knowledge")} />
          <IconButton symbol="gearshape" android="settings" label="Ajustes" onPress={() => router.push("/settings")} />
        </View>
      </View>

      <FlatList
        data={agent.log}
        keyExtractor={(entry) => String(entry.id)}
        renderItem={({ item }) => <LogRow entry={item} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text className="px-margin text-center text-[15px] leading-[20px] text-muted-foreground">
            Aquí aparecerá vuestra conversación y cada paso que dé Orión: lo que ve, lo que hace y lo que os decís.
          </Text>
        }
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...readable, paddingTop: insets.top + 68, paddingBottom: 24, paddingHorizontal: 20 }}
      />

      <View style={{ paddingBottom: insets.bottom + 12 }} className="px-inset pt-stack">
        <View
          style={{ backgroundColor: colors.glass, borderColor: colors.glassLine, borderWidth: 1, borderRadius: 28 }}
          className="flex-row items-end gap-stack py-[6px] pl-inset pr-[6px]"
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            multiline
            placeholder={running ? "Dile qué cambiar…" : "Escríbele a Orión…"}
            placeholderTextColor={colors.mutedForeground}
            accessibilityLabel={running ? "Indicación para Orión" : "Mensaje para Orión"}
            style={{ flex: 1, minHeight: 44, maxHeight: 132, paddingVertical: 11, fontSize: 17, lineHeight: 22, color: colors.foreground }}
          />
          {running && !text ? (
            <IconButton symbol="stop.fill" android="stop" label="Detener" filled onPress={stopTask} />
          ) : (
            <IconButton symbol="arrow.up" android="arrow_upward" label={running ? "Enviar indicación" : "Enviar"} filled disabled={!text} onPress={send} />
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Setup() {
  const available = OrionControl !== null;
  const read = () => OrionControl?.serviceState?.() ?? "off";
  const [state, setState] = useState(read);
  useEffect(() => {
    const fromApp = AppState.addEventListener("change", () => setState(read()));
    return () => fromApp.remove();
  }, []);
  const stuck = state === "stuck";
  return (
    <View className="mt-group w-full max-w-[420px] gap-item">
      <Text className="text-center text-[15px] leading-[20px] text-muted-foreground">
        {!available
          ? "El control de pantalla solo funciona en la app instalada en un teléfono Android."
          : stuck
            ? "Accesibilidad aparece activada, pero Android no la conectó (pasa al reinstalar la app). Apágala y vuelve a encenderla en Accesibilidad."
            : "Para que Orión vea la pantalla y actúe en ella, actívala en Accesibilidad. Solo se hace una vez."}
      </Text>
      {available ? (
        <GlassButton label="Abrir Accesibilidad" prominent fullWidth onPress={() => OrionControl?.openAccessibilitySettings()} />
      ) : null}
      {available && !stuck && OrionControl?.openAppSettings ? (
        <>
          <Text className="text-center text-[13px] leading-[18px] text-muted-foreground">
            Si el interruptor sale bloqueado como "ajuste restringido", abre los ajustes de la app, toca los tres puntos de arriba y elige "Permitir ajustes restringidos".
          </Text>
          <GlassButton label="Ajustes de la app" fullWidth onPress={() => OrionControl?.openAppSettings?.()} />
        </>
      ) : null}
    </View>
  );
}

function LogRow({ entry }: { entry: LogEntry }) {
  const colors = useThemeColors();
  const icon = LOG_ICON[entry.kind];
  const tint = entry.kind === "error" ? colors.destructive : entry.kind === "say" || entry.kind === "done" ? colors.accentText : colors.mutedForeground;
  const time = new Date(entry.at).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return (
    <View className="flex-row gap-item py-[10px]">
      <View className="w-[24px] items-center pt-[2px]">
        <SymbolView {...symbolProps(icon.sf, { android: icon.android as never })} size={18} tintColor={tint} />
      </View>
      <View className="flex-1">
        <Text className={entry.kind === "heard" ? "text-[17px] leading-[22px] text-muted-foreground" : "text-[17px] leading-[22px]"}>
          {entry.text}
        </Text>
        {entry.detail ? <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{entry.detail}</Text> : null}
      </View>
      <Text style={{ fontVariant: ["tabular-nums"] }} className="pt-[3px] text-[13px] text-muted-foreground">
        {time}
      </Text>
    </View>
  );
}
