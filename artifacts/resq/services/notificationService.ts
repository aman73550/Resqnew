import { Platform } from "react-native";

let Notifications: typeof import("expo-notifications") | null = null;

async function getNotifications() {
  if (Notifications) return Notifications;
  try {
    Notifications = await import("expo-notifications");
    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
    } catch {}
  } catch {}
  return Notifications;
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

export interface EmergencyNotificationData {
  eventId: string;
  lat: number;
  lng: number;
  distance: number;
  description: string;
  emergencyType: string;
  timestamp: number;
}

export async function sendEmergencyAlert(data: EmergencyNotificationData): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const N = await getNotifications();
    if (!N) return;
    await N.scheduleNotificationAsync({
      content: {
        title: "Emergency nearby",
        body: "Someone may need urgent help near you. Tap to view location.",
        sound: true,
        priority: N.AndroidNotificationPriority?.MAX,
        data: { notificationType: "emergency_alert", ...data },
      },
      trigger: null,
    });
  } catch {}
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
