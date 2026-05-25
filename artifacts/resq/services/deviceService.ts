import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";

const DEVICE_ID_KEY = "@resq_device_id";

function generateStableId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).substring(2, 11);
  return `${ts}-${rand}`;
}

let _cached: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (_cached) return _cached;

  try {
    const stored = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (stored) {
      _cached = stored;
      return stored;
    }

    const native =
      Constants.deviceName ??
      (Constants as unknown as Record<string, unknown>).installationId as string | undefined;

    const id = native ? `native-${native.replace(/\s/g, "_")}` : generateStableId();
    await AsyncStorage.setItem(DEVICE_ID_KEY, id);
    _cached = id;
    return id;
  } catch {
    const fallback = generateStableId();
    _cached = fallback;
    return fallback;
  }
}
