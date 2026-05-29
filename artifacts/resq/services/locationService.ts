import * as Location from "expo-location";
import { Platform } from "react-native";

export function getDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatTimeAgo(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs} hr${hrs > 1 ? "s" : ""} ago`;
}

export function getMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}

export interface LocationResult {
  lat: number;
  lng: number;
  accuracy: number | null;
  locationText: string;
}

const MIN_ACCURACY_METERS = 50;
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1500;

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function getHighAccuracyLocation(): Promise<LocationResult | null> {
  if (Platform.OS === "web") return null;
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return null;

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 5000,
          distanceInterval: 0,
        });

        const accuracy = loc.coords.accuracy ?? null;
        const lat = loc.coords.latitude;
        const lng = loc.coords.longitude;

        if (accuracy === null || accuracy <= MIN_ACCURACY_METERS || attempt === MAX_RETRIES - 1) {
          const locationText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
          return { lat, lng, accuracy, locationText };
        }

        if (attempt < MAX_RETRIES - 1) {
          await sleep(RETRY_DELAY_MS);
        }
      } catch {
        if (attempt === MAX_RETRIES - 1) return null;
        await sleep(RETRY_DELAY_MS);
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function getBalancedLocation(): Promise<LocationResult | null> {
  if (Platform.OS === "web") return null;
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") return null;

    const loc = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    const lat = loc.coords.latitude;
    const lng = loc.coords.longitude;
    return {
      lat,
      lng,
      accuracy: loc.coords.accuracy ?? null,
      locationText: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    };
  } catch {
    return null;
  }
}

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  if (Platform.OS === "web") return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  try {
    const result = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (result && result.length > 0) {
      const r = result[0];
      const parts: string[] = [];
      if (r.street) parts.push(r.street);
      if (r.district ?? r.subregion) parts.push((r.district ?? r.subregion) as string);
      if (r.city) parts.push(r.city);
      if (r.region) parts.push(r.region);
      if (parts.length > 0) return parts.slice(0, 3).join(", ");
    }
  } catch {}
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

export async function getCityArea(lat: number, lng: number): Promise<string> {
  if (Platform.OS === "web") return "";
  try {
    const result = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (result && result.length > 0) {
      const r = result[0];
      const parts: string[] = [];
      if (r.district ?? r.subregion) parts.push((r.district ?? r.subregion) as string);
      if (r.city) parts.push(r.city);
      if (r.region) parts.push(r.region);
      return parts.slice(0, 2).join(", ");
    }
  } catch {}
  return "";
}
