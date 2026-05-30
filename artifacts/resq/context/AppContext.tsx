import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

import type { NearbyEmergency } from "@/services/volunteerService";
import { getApprovedCommunityIds } from "@/services/communityService";
import { getProfile, type UserProfile } from "@/services/profileService";
import type { Language } from "@/i18n/translations";

export interface EmergencyEvent {
  id: string;
  timestamp: number;
  latitude: number | null;
  longitude: number | null;
  locationText: string;
  status: "sent" | "cancelled" | "failed";
  type: string;
  description: string;
}

interface AppContextType {
  emergencyHistory: EmergencyEvent[];
  setEmergencyHistory: (events: EmergencyEvent[]) => void;
  refreshHistory: () => Promise<void>;
  isVolunteerActive: boolean;
  setVolunteerActive: (active: boolean) => Promise<void>;
  pendingAlert: NearbyEmergency | null;
  setPendingAlert: (alert: NearbyEmergency | null) => void;
  userCommunityIds: string[];
  setUserCommunityIds: (ids: string[]) => void;
  refreshCommunityIds: () => Promise<void>;
  userProfile: UserProfile;
  refreshProfile: () => Promise<void>;
  language: Language;
  setLanguage: (lang: Language) => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const HISTORY_KEY = "@resq_emergency_history";
const VOLUNTEER_KEY = "@resq_volunteer_active";
const LANGUAGE_KEY = "@resq_language";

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

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [emergencyHistory, setEmergencyHistoryState] = useState<EmergencyEvent[]>([]);
  const [isVolunteerActive, setIsVolunteerActiveState] = useState(false);
  const [pendingAlert, setPendingAlert] = useState<NearbyEmergency | null>(null);
  const [userCommunityIds, setUserCommunityIdsState] = useState<string[]>([]);
  const [userProfile, setUserProfileState] = useState<UserProfile>(DEFAULT_PROFILE);
  const [language, setLanguageState] = useState<Language>("hi");

  useEffect(() => {
    void loadData();
  }, []);

  const loadData = async () => {
    try {
      const [historyStr, volunteerStr, communityIds, profile, langStr] = await Promise.all([
        AsyncStorage.getItem(HISTORY_KEY),
        AsyncStorage.getItem(VOLUNTEER_KEY),
        getApprovedCommunityIds(),
        getProfile(),
        AsyncStorage.getItem(LANGUAGE_KEY),
      ]);
      if (historyStr) setEmergencyHistoryState(JSON.parse(historyStr) as EmergencyEvent[]);
      if (volunteerStr) setIsVolunteerActiveState(JSON.parse(volunteerStr) as boolean);
      setUserCommunityIdsState(communityIds);
      setUserProfileState(profile);
      if (langStr === "en" || langStr === "hi") setLanguageState(langStr);
    } catch {}
  };

  const refreshHistory = useCallback(async () => {
    try {
      const str = await AsyncStorage.getItem(HISTORY_KEY);
      if (str) setEmergencyHistoryState(JSON.parse(str) as EmergencyEvent[]);
    } catch {}
  }, []);

  const setEmergencyHistory = useCallback((events: EmergencyEvent[]) => {
    setEmergencyHistoryState(events);
  }, []);

  const setVolunteerActive = useCallback(async (active: boolean) => {
    setIsVolunteerActiveState(active);
    try {
      await AsyncStorage.setItem(VOLUNTEER_KEY, JSON.stringify(active));
    } catch {}
  }, []);

  const setUserCommunityIds = useCallback((ids: string[]) => {
    setUserCommunityIdsState(ids);
  }, []);

  const refreshCommunityIds = useCallback(async () => {
    const ids = await getApprovedCommunityIds();
    setUserCommunityIdsState(ids);
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await getProfile();
    setUserProfileState(profile);
  }, []);

  const setLanguage = useCallback(async (lang: Language) => {
    setLanguageState(lang);
    try {
      await AsyncStorage.setItem(LANGUAGE_KEY, lang);
    } catch {}
  }, []);

  return (
    <AppContext.Provider
      value={{
        emergencyHistory,
        setEmergencyHistory,
        refreshHistory,
        isVolunteerActive,
        setVolunteerActive,
        pendingAlert,
        setPendingAlert,
        userCommunityIds,
        setUserCommunityIds,
        refreshCommunityIds,
        userProfile,
        refreshProfile,
        language,
        setLanguage,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
