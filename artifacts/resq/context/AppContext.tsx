import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";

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
  addEmergencyEvent: (event: EmergencyEvent) => Promise<void>;
  cancelEmergencyEvent: (id: string) => Promise<void>;
  isVolunteerActive: boolean;
  setVolunteerActive: (active: boolean) => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const HISTORY_KEY = "@resq_emergency_history";
const VOLUNTEER_KEY = "@resq_volunteer_active";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [emergencyHistory, setEmergencyHistory] = useState<EmergencyEvent[]>([]);
  const [isVolunteerActive, setIsVolunteerActiveState] = useState(false);

  useEffect(() => {
    void loadData();
  }, []);

  const loadData = async () => {
    try {
      const [historyStr, volunteerStr] = await Promise.all([
        AsyncStorage.getItem(HISTORY_KEY),
        AsyncStorage.getItem(VOLUNTEER_KEY),
      ]);
      if (historyStr) setEmergencyHistory(JSON.parse(historyStr) as EmergencyEvent[]);
      if (volunteerStr) setIsVolunteerActiveState(JSON.parse(volunteerStr) as boolean);
    } catch {}
  };

  const addEmergencyEvent = async (event: EmergencyEvent) => {
    const updated = [event, ...emergencyHistory];
    setEmergencyHistory(updated);
    try {
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch {}
  };

  const cancelEmergencyEvent = async (id: string) => {
    const updated = emergencyHistory.map((e) =>
      e.id === id ? { ...e, status: "cancelled" as const } : e,
    );
    setEmergencyHistory(updated);
    try {
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch {}
  };

  const setVolunteerActive = async (active: boolean) => {
    setIsVolunteerActiveState(active);
    try {
      await AsyncStorage.setItem(VOLUNTEER_KEY, JSON.stringify(active));
    } catch {}
  };

  return (
    <AppContext.Provider
      value={{
        emergencyHistory,
        addEmergencyEvent,
        cancelEmergencyEvent,
        isVolunteerActive,
        setVolunteerActive,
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
