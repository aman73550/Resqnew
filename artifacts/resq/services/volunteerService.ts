import { collection, onSnapshot, query, where } from "firebase/firestore";

import { getDistanceMeters } from "./locationService";
import { db, isFirebaseConfigured } from "./firebase";
import { sendEmergencyAlert, type EmergencyNotificationData } from "./notificationService";

const RADII_METERS = [500, 1000, 2000];
const MAX_RADIUS_METERS = RADII_METERS[RADII_METERS.length - 1];
const RECENT_EVENT_WINDOW_MS = 10 * 60 * 1000;

export interface NearbyEmergency {
  eventId: string;
  lat: number;
  lng: number;
  description: string;
  type: string;
  timestamp: number;
  distance: number;
  radiusUsed: number;
}

export function startVolunteerListener(
  volunteerLat: number,
  volunteerLng: number,
  volunteerDeviceId: string,
  onNewAlert: (event: NearbyEmergency) => void,
): () => void {
  if (!isFirebaseConfigured || !db) {
    return () => {};
  }

  const seenIds = new Set<string>();
  const tenMinsAgo = Date.now() - RECENT_EVENT_WINDOW_MS;

  const q = query(
    collection(db, "emergencyEvents"),
    where("status", "==", "active"),
  );

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type !== "added") return;

        const eventId = change.doc.id;
        if (seenIds.has(eventId)) return;

        const data = change.doc.data();

        if ((data.timestamp as number) < tenMinsAgo) return;
        if ((data.expiresAt as number) && Date.now() > (data.expiresAt as number)) return;

        const reporterDevice = data.reporterDeviceId as string | undefined;
        if (reporterDevice && reporterDevice === volunteerDeviceId) return;

        seenIds.add(eventId);

        const loc = data.location as { latitude: number; longitude: number };
        const distance = getDistanceMeters(volunteerLat, volunteerLng, loc.latitude, loc.longitude);
        const radiusUsed = (data.radiusUsed as number) ?? 500;

        if (distance > MAX_RADIUS_METERS) return;
        if (distance > radiusUsed) return;

        const alert: NearbyEmergency = {
          eventId,
          lat: loc.latitude,
          lng: loc.longitude,
          description: (data.description as string) || "Emergency nearby",
          type: (data.emergencyType as string) || "Unknown",
          timestamp: data.timestamp as number,
          distance,
          radiusUsed,
        };

        const notifData: EmergencyNotificationData = {
          eventId: alert.eventId,
          lat: alert.lat,
          lng: alert.lng,
          distance: alert.distance,
          description: alert.description,
          emergencyType: alert.type,
          timestamp: alert.timestamp,
        };

        void sendEmergencyAlert(notifData);
        onNewAlert(alert);
      });
    },
    () => {},
  );

  return unsubscribe;
}
