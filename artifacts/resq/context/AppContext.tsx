import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

import type { NearbyEmergency } from "@/services/volunteerService";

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
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const HISTORY_KEY = "@resq_emergency_history";
const VOLUNTEER_KEY = "@resq_volunteer_active";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [emergencyHistory, setEmergencyHistoryState] = useState<EmergencyEvent[]>([]);
  const [isVolunteerActive, setIsVolunteerActiveState] = useState(false);
  const [pendingAlert, setPendingAlert] = useState<NearbyEmergency | null>(null);

  useEffect(() => {
    void loadData();
  }, []);

  const loadData = async () => {
    try {
      const [historyStr, volunteerStr] = await Promise.all([
        AsyncStorage.getItem(HISTORY_KEY),
        AsyncStorage.getItem(VOLUNTEER_KEY),
      ]);
      if (historyStr) setEmergencyHistoryState(JSON.parse(historyStr) as EmergencyEvent[]);
      if (volunteerStr) setIsVolunteerActiveState(JSON.parse(volunteerStr) as boolean);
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
