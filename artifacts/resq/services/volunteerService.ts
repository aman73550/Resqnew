import { collection, onSnapshot, query, where } from "firebase/firestore";

import { getDistanceMeters } from "./locationService";
import { db, isFirebaseConfigured } from "./firebase";
import { sendEmergencyAlert, sendCommunityEmergencyAlert, type EmergencyNotificationData } from "./notificationService";
import { startCommunityAlertListener } from "./communityService";
import type { UserProfile } from "./profileService";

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
  isCommunityAlert?: boolean;
  communityName?: string;
  reporterName?: string;
  reporterType?: string;
}

export function startVolunteerListener(
  volunteerLat: number,
  volunteerLng: number,
  volunteerDeviceId: string,
  userCommunityIds: string[],
  onNewAlert: (event: NearbyEmergency) => void,
  volunteerProfile?: UserProfile | null,
): () => void {
  const unsubscribers: Array<() => void> = [];

  if (isFirebaseConfigured && db) {
    const firestore = db;
    const seenIds = new Set<string>();
    const tenMinsAgo = Date.now() - RECENT_EVENT_WINDOW_MS;

    const q = query(collection(firestore, "emergencyEvents"), where("status", "==", "active"));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type !== "added") return;

          const eventId = change.doc.id;
          if (seenIds.has(eventId)) return;

          const data = change.doc.data() as Record<string, unknown>;

          if ((data.timestamp as number) < tenMinsAgo) return;
          if ((data.expiresAt as number) && Date.now() > (data.expiresAt as number)) return;

          const reporterDevice = data.reporterDeviceId as string | undefined;
          if (reporterDevice && reporterDevice === volunteerDeviceId) return;

          seenIds.add(eventId);

          const loc = data.location as { latitude: number; longitude: number };
          const distance = getDistanceMeters(
            volunteerLat,
            volunteerLng,
            loc.latitude,
            loc.longitude,
          );
          const radiusUsed = (data.radiusUsed as number) ?? 500;

          if (distance > MAX_RADIUS_METERS) return;
          if (distance > radiusUsed) return;

          const reporterName = (data.reporterName as string | undefined) ?? undefined;
          const reporterType = (data.reporterType as string | undefined) ?? undefined;
          const reporterThumbUri = (data.reporterThumbUri as string | undefined) ?? null;

          const alert: NearbyEmergency = {
            eventId,
            lat: loc.latitude,
            lng: loc.longitude,
            description: (data.description as string) || "Emergency nearby",
            type: (data.emergencyType as string) || "Unknown",
            timestamp: data.timestamp as number,
            distance,
            radiusUsed,
            reporterName,
            reporterType,
          };

          const notifData: EmergencyNotificationData = {
            eventId: alert.eventId,
            lat: alert.lat,
            lng: alert.lng,
            distance: alert.distance,
            description: alert.description,
            emergencyType: alert.type,
            timestamp: alert.timestamp,
            isCommunityAlert: false,
            reporterName,
            reporterType,
            reporterThumbUri,
          };

          void sendEmergencyAlert(notifData);
          onNewAlert(alert);
        });
      },
      () => {},
    );

    unsubscribers.push(unsub);
  }

  if (userCommunityIds.length > 0) {
    const communityUnsub = startCommunityAlertListener(
      userCommunityIds,
      volunteerDeviceId,
      (payload) => {
        const communityAlert: NearbyEmergency = {
          eventId: payload.eventId,
          lat: payload.lat,
          lng: payload.lng,
          description: payload.description,
          type: payload.emergencyType,
          timestamp: payload.timestamp,
          distance: 0,
          radiusUsed: 0,
          isCommunityAlert: true,
          communityName: payload.communityName,
          reporterName: payload.reporterName,
          reporterType: payload.reporterType,
        };

        void sendCommunityEmergencyAlert({
          eventId: payload.eventId,
          lat: payload.lat,
          lng: payload.lng,
          distance: 0,
          description: payload.description,
          emergencyType: payload.emergencyType,
          timestamp: payload.timestamp,
          isCommunityAlert: true,
          communityName: payload.communityName,
          reporterName: payload.reporterName,
          reporterType: payload.reporterType,
          reporterThumbUri: payload.reporterThumbUri ?? null,
        });

        onNewAlert(communityAlert);
      },
    );
    unsubscribers.push(communityUnsub);
  }

  return () => {
    for (const unsub of unsubscribers) unsub();
  };
}
