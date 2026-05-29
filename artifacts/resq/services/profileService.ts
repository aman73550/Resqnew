import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";

const PROFILE_KEY = "@resq_user_profile";

export type UserType =
  | "Volunteer"
  | "Doctor"
  | "Ambulance"
  | "Police"
  | "Fire Brigade"
  | "Public Helper"
  | "Other";

export const USER_TYPES: UserType[] = [
  "Volunteer",
  "Doctor",
  "Ambulance",
  "Police",
  "Fire Brigade",
  "Public Helper",
  "Other",
];

export const USER_TYPE_ICONS: Record<UserType, string> = {
  Volunteer: "volunteer-activism",
  Doctor: "local-hospital",
  Ambulance: "airport-shuttle",
  Police: "local-police",
  "Fire Brigade": "local-fire-department",
  "Public Helper": "people",
  Other: "person",
};

export const USER_TYPE_COLORS: Record<UserType, string> = {
  Volunteer: "#3B82F6",
  Doctor: "#10B981",
  Ambulance: "#F59E0B",
  Police: "#6366F1",
  "Fire Brigade": "#EF4444",
  "Public Helper": "#8B5CF6",
  Other: "#6B7280",
};

export interface UserProfile {
  fullName: string;
  mobileNumber: string;
  mobileVisible: boolean;
  profilePicUri: string | null;
  profilePicThumbUri: string | null;
  userType: UserType;
  locationText: string;
  lat: number | null;
  lng: number | null;
  updatedAt: number;
}

const DEFAULT_PROFILE: UserProfile = {
  fullName: "",
  mobileNumber: "",
  mobileVisible: false,
  profilePicUri: null,
  profilePicThumbUri: null,
  userType: "Volunteer",
  locationText: "",
  lat: null,
  lng: null,
  updatedAt: 0,
};

export async function getProfile(): Promise<UserProfile> {
  try {
    const str = await AsyncStorage.getItem(PROFILE_KEY);
    if (!str) return { ...DEFAULT_PROFILE };
    return { ...DEFAULT_PROFILE, ...(JSON.parse(str) as Partial<UserProfile>) };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export async function saveProfile(profile: Partial<UserProfile>): Promise<void> {
  try {
    const existing = await getProfile();
    const updated: UserProfile = { ...existing, ...profile, updatedAt: Date.now() };
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(updated));
  } catch {}
}

export async function pickAndCompressProfileImage(): Promise<{
  uri: string;
  thumbUri: string;
} | null> {
  if (Platform.OS === "web") return null;
  try {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return null;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images",
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
      base64: false,
    });

    if (result.canceled || !result.assets[0]) return null;

    const uri = result.assets[0].uri;
    return { uri, thumbUri: uri };
  } catch {
    return null;
  }
}

export async function captureProfileImage(): Promise<{
  uri: string;
  thumbUri: string;
} | null> {
  if (Platform.OS === "web") return null;
  try {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
    });

    if (result.canceled || !result.assets[0]) return null;
    const uri = result.assets[0].uri;
    return { uri, thumbUri: uri };
  } catch {
    return null;
  }
}

export function getDisplayName(profile: UserProfile): string {
  return profile.fullName.trim() || "Anonymous";
}

export function hasCompletedProfile(profile: UserProfile): boolean {
  return !!(profile.fullName.trim() && profile.userType);
}
