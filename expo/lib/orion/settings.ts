// What the person chooses in Ajustes. The custom service's key stays in the phone's secure storage.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

type SecureStoreModule = typeof import("expo-secure-store");
const SecureStore: SecureStoreModule | null =
  Platform.OS !== "web" && requireOptionalNativeModule("ExpoSecureStore") ? require("expo-secure-store") : null;

const KEY = "orion.settings.v1";
const SECRET_KEY = "orion.gateway.key";

export interface OrionSettings {
  useCustom: boolean;
  baseUrl: string;
  model: string;
  voice: boolean;
  maxSteps: number;
}

export const defaultSettings: OrionSettings = { useCustom: false, baseUrl: "", model: "", voice: true, maxSteps: 60 };

// Quick view has no secure storage: the key lives only until the tab closes.
let memoryKey = "";

export async function loadSettings(): Promise<OrionSettings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...defaultSettings, ...(JSON.parse(raw) as Partial<OrionSettings>) } : defaultSettings;
  } catch {
    return defaultSettings;
  }
}

export async function saveSettings(settings: OrionSettings): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(settings));
}

export async function loadGatewayKey(): Promise<string> {
  if (!SecureStore) return memoryKey;
  return (await SecureStore.getItemAsync(SECRET_KEY)) ?? "";
}

export async function saveGatewayKey(value: string): Promise<void> {
  memoryKey = value;
  if (!SecureStore) return;
  if (value) await SecureStore.setItemAsync(SECRET_KEY, value);
  else await SecureStore.deleteItemAsync(SECRET_KEY);
}

export interface GatewayChoice {
  baseUrl: string;
  apiKey: string;
  model: string;
}

/** The custom service to send with each request, or undefined to use the main model. */
export async function activeGateway(): Promise<GatewayChoice | undefined> {
  const settings = await loadSettings();
  if (!settings.useCustom) return undefined;
  const apiKey = await loadGatewayKey();
  if (!settings.baseUrl || !settings.model || !apiKey) return undefined;
  return { baseUrl: settings.baseUrl, apiKey, model: settings.model };
}
