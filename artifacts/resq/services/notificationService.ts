import { Platform } from "react-native";

let Notifications: typeof import("expo-notifications") | null = null;

const CHANNELS_CREATED = new Set<string>();
const SEEN_ALERT_IDS = new Set<string>();

async function getNotifications() {
  if (Notifications) return Notifications;
  try {
    Notifications = await import("expo-notifications");
    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
    } catch {}
  } catch {}
  return Notifications;
}

async function ensureChannel(
  N: typeof import("expo-notifications"),
  channelId: string,
  name: string,
  importance: import("expo-notifications").AndroidImportance,
  sound: boolean,
) {
  if (Platform.OS !== "android") return;
  if (CHANNELS_CREATED.has(channelId)) return;
  try {
    await N.setNotificationChannelAsync(channelId, {
      name,
      importance,
      sound: sound ? "default" : undefined,
      enableVibrate: true,
      vibrationPattern: sound ? [0, 300, 200, 300] : [0, 200],
      lightColor: "#FF2D2D",
    });
    CHANNELS_CREATED.add(channelId);
  } catch {}
}

type PermResult = { granted?: boolean; status?: string };

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const N = await getNotifications();
    if (!N) return false;
    const existing = (await N.getPermissionsAsync()) as PermResult;
    if (existing.granted || existing.status === "granted") return true;
    const result = (await N.requestPermissionsAsync()) as PermResult;
    return !!(result.granted || result.status === "granted");
  } catch {
    return false;
  }
}

export async function getNotificationPermissionStatus(): Promise<
  "granted" | "denied" | "undetermined"
> {
  if (Platform.OS === "web") return "denied";
  try {
    const N = await getNotifications();
    if (!N) return "undetermined";
    const result = (await N.getPermissionsAsync()) as PermResult;
    if (result.granted || result.status === "granted") return "granted";
    return "undetermined";
  } catch {
    return "undetermined";
  }
}

export type EmergencyCategory =
  | "medical"
  | "road_accident"
  | "fire"
  | "community"
  | "volunteer"
  | "unknown";

export interface EmergencyNotificationData {
  eventId: string;
  lat: number;
  lng: number;
  distance: number;
  description: string;
  emergencyType: string;
  timestamp: number;
  isCommunityAlert?: boolean;
  communityName?: string;
  reporterName?: string;
  reporterType?: string;
  reporterThumbUri?: string | null;
}

function resolveCategory(type: string, isCommunity?: boolean): EmergencyCategory {
  if (isCommunity) return "community";
  const t = type.toLowerCase();
  if (t.includes("medical") || t.includes("doctor")) return "medical";
  if (t.includes("road") || t.includes("accident")) return "road_accident";
  if (t.includes("fire")) return "fire";
  return "volunteer";
}

function getCategoryMeta(cat: EmergencyCategory): {
  channelId: string;
  title: string;
  color: string;
} {
  switch (cat) {
    case "medical":
      return { channelId: "resq_medical", title: "Medical Emergency", color: "#10B981" };
    case "road_accident":
      return { channelId: "resq_road", title: "Road Accident Nearby", color: "#F59E0B" };
    case "fire":
      return { channelId: "resq_fire", title: "Fire Emergency", color: "#EF4444" };
    case "community":
      return { channelId: "resq_community", title: "Community Emergency", color: "#3B82F6" };
    default:
      return { channelId: "resq_volunteer", title: "Emergency Nearby", color: "#FF2D2D" };
  }
}

function buildNotificationBody(data: EmergencyNotificationData): string {
  const type = data.emergencyType ?? "Emergency";
  const isCommunity = data.isCommunityAlert;

  if (isCommunity) {
    const who = data.reporterName ? `by ${data.reporterName}` : "by a community member";
    const community = data.communityName ? ` in ${data.communityName}` : "";
    return `Emergency reported ${who}${community}. Tap to view live location.`;
  }

  const distText =
    data.distance > 0
      ? data.distance < 1000
        ? `${Math.round(data.distance)} m away`
        : `${(data.distance / 1000).toFixed(1)} km away`
      : "nearby";

  const helperText = data.reporterType ? ` · ${data.reporterType}` : "";
  const who = data.reporterName ? `Reported by ${data.reporterName}${helperText}.` : "";

  return `${type} reported ${distText}. ${who} Tap to view location.`.trim();
}

export async function sendEmergencyAlert(data: EmergencyNotificationData): Promise<void> {
  if (Platform.OS === "web") return;

  const dedupeKey = `${data.eventId}-${data.isCommunityAlert ? "comm" : "vol"}`;
  if (SEEN_ALERT_IDS.has(dedupeKey)) return;
  SEEN_ALERT_IDS.add(dedupeKey);

  if (SEEN_ALERT_IDS.size > 200) {
    const arr = Array.from(SEEN_ALERT_IDS);
    arr.slice(0, 100).forEach((k) => SEEN_ALERT_IDS.delete(k));
  }

  try {
    const N = await getNotifications();
    if (!N) return;

    const cat = resolveCategory(data.emergencyType ?? "", data.isCommunityAlert);
    const { channelId, title, color } = getCategoryMeta(cat);

    if (Platform.OS === "android") {
      await ensureChannel(N, "resq_volunteer", "Emergency Alerts", N.AndroidImportance?.MAX ?? 5, true);
      await ensureChannel(N, "resq_community", "Community Alerts", N.AndroidImportance?.HIGH ?? 4, true);
      await ensureChannel(N, "resq_medical", "Medical Emergency", N.AndroidImportance?.MAX ?? 5, true);
      await ensureChannel(N, "resq_road", "Road Accident", N.AndroidImportance?.MAX ?? 5, true);
      await ensureChannel(N, "resq_fire", "Fire Emergency", N.AndroidImportance?.MAX ?? 5, true);
    }

    const body = buildNotificationBody(data);

    await N.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        color,
        priority: N.AndroidNotificationPriority?.MAX,
        data: {
          notificationType: "emergency_alert",
          isCommunityAlert: data.isCommunityAlert ?? false,
          emergencyCategory: cat,
          ...data,
        },
        ...(Platform.OS === "android" ? { channelId } : {}),
      },
      trigger: null,
    });
  } catch {}
}

export async function sendCommunityEmergencyAlert(data: EmergencyNotificationData): Promise<void> {
  return sendEmergencyAlert({ ...data, isCommunityAlert: true });
}

export async function addNotificationResponseListener(
  handler: (response: import("expo-notifications").NotificationResponse) => void,
): Promise<import("expo-notifications").Subscription | null> {
  try {
    const N = await getNotifications();
    if (!N) return null;
    return N.addNotificationResponseReceivedListener(handler);
  } catch {
    return null;
  }
}

export async function removeNotificationSubscription(
  sub: import("expo-notifications").Subscription | null,
): Promise<void> {
  if (!sub) return;
  try {
    sub.remove();
  } catch {}
}
