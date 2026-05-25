import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";

import type { EmergencyEvent } from "@/context/AppContext";
import { db, isFirebaseConfigured } from "./firebase";

const HISTORY_KEY = "@resq_emergency_history";
const EVENT_TTL_MS = 30 * 60 * 1000;

export async function createEmergencyEvent(
  event: EmergencyEvent,
  reporterDeviceId: string,
): Promise<{ savedToCloud: boolean }> {
  const existing = await AsyncStorage.getItem(HISTORY_KEY);
  const history: EmergencyEvent[] = existing ? (JSON.parse(existing) as EmergencyEvent[]) : [];
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify([event, ...history]));

  if (isFirebaseConfigured && db && event.latitude && event.longitude) {
    try {
      await addDoc(collection(db, "emergencyEvents"), {
        reporterDeviceId,
        anonymousReporterId: event.id.substring(0, 8),
        location: { latitude: event.latitude, longitude: event.longitude },
        locationAccuracy: event.locationAccuracy ?? null,
        timestamp: event.timestamp,
        expiresAt: event.timestamp + EVENT_TTL_MS,
        status: "active",
        emergencyType: event.type,
        description: event.description,
        confidenceScore: 70,
        radiusUsed: 500,
        notifiedVolunteerIds: [],
      });
      return { savedToCloud: true };
    } catch {
      return { savedToCloud: false };
    }
  }

  return { savedToCloud: false };
}

export async function cancelEmergencyEvent(id: string): Promise<void> {
  const existing = await AsyncStorage.getItem(HISTORY_KEY);
  if (existing) {
    const history = JSON.parse(existing) as EmergencyEvent[];
    await AsyncStorage.setItem(
      HISTORY_KEY,
      JSON.stringify(
        history.map((e) => (e.id === id ? { ...e, status: "cancelled" as const } : e)),
      ),
    );
  }

  if (isFirebaseConfigured && db) {
    try {
      const rid = id.substring(0, 8);
      const snap = await getDocs(
        query(
          collection(db, "emergencyEvents"),
          where("anonymousReporterId", "==", rid),
          where("status", "==", "active"),
        ),
      );
      await Promise.all(
        snap.docs.map((d) =>
          updateDoc(doc(db, "emergencyEvents", d.id), { status: "cancelled" }),
        ),
      );
    } catch {}
  }
}

export async function updateEmergencyDescription(
  id: string,
  description: string,
  type: string,
): Promise<void> {
  const existing = await AsyncStorage.getItem(HISTORY_KEY);
  if (existing) {
    const history = JSON.parse(existing) as EmergencyEvent[];
    await AsyncStorage.setItem(
      HISTORY_KEY,
      JSON.stringify(
        history.map((e) => (e.id === id ? { ...e, description, type } : e)),
      ),
    );
  }

  if (isFirebaseConfigured && db) {
    try {
      const rid = id.substring(0, 8);
      const snap = await getDocs(
        query(collection(db, "emergencyEvents"), where("anonymousReporterId", "==", rid)),
      );
      await Promise.all(
        snap.docs.map((d) =>
          updateDoc(doc(db, "emergencyEvents", d.id), {
            description,
            emergencyType: type,
            confidenceScore: 90,
          }),
        ),
      );
    } catch {}
  }
}
