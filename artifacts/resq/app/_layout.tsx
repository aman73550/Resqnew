import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as SystemUI from "expo-system-ui";
import React, { useEffect, useRef, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AppProvider } from "@/context/AppContext";
import {
  addNotificationResponseListener,
  removeNotificationSubscription,
} from "@/services/notificationService";
import { SETUP_DONE_KEY } from "@/app/profile-setup";
import type { NotificationResponse } from "expo-notifications";

SplashScreen.preventAutoHideAsync();
void SystemUI.setBackgroundColorAsync("#0D0D0D");

const queryClient = new QueryClient();

function RootLayoutNav() {
  const responseListenerRef = useRef<import("expo-notifications").Subscription | null>(null);
  const [profileChecked, setProfileChecked] = useState(false);

  useEffect(() => {
    void checkProfileSetup();
  }, []);

  const checkProfileSetup = async () => {
    try {
      const done = await AsyncStorage.getItem(SETUP_DONE_KEY);
      if (!done) {
        setProfileChecked(true);
        setTimeout(() => router.replace("/profile-setup"), 0);
        return;
      }
    } catch {}
    setProfileChecked(true);
  };

  useEffect(() => {
    void addNotificationResponseListener((response: NotificationResponse) => {
      const data = response.notification.request.content.data as Record<string, unknown>;
      if (data.notificationType === "emergency_alert") {
        router.push({
          pathname: "/emergency-detail",
          params: {
            eventId: String(data.eventId ?? ""),
            lat: String(data.lat ?? "0"),
            lng: String(data.lng ?? "0"),
            type: String(data.emergencyType ?? "Unknown"),
            description: String(data.description ?? "Emergency alert reported nearby."),
            timestamp: String(data.timestamp ?? Date.now()),
            distance: String(data.distance ?? "0"),
            isCommunityAlert: String(data.isCommunityAlert ?? "0"),
            communityName: String(data.communityName ?? ""),
          },
        });
      }
    }).then((sub) => {
      responseListenerRef.current = sub;
    });
    return () => {
      void removeNotificationSubscription(responseListenerRef.current);
    };
  }, []);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="profile-setup" options={{ headerShown: false, presentation: "fullScreenModal" }} />
      <Stack.Screen name="emergency-history" options={{ headerShown: false, presentation: "card" }} />
      <Stack.Screen name="donate" options={{ headerShown: false, presentation: "card" }} />
      <Stack.Screen name="emergency-detail" options={{ headerShown: false, presentation: "card" }} />
      <Stack.Screen name="communities/index" options={{ headerShown: false, presentation: "card" }} />
      <Stack.Screen name="communities/create" options={{ headerShown: false, presentation: "card" }} />
      <Stack.Screen name="communities/[id]" options={{ headerShown: false, presentation: "card" }} />
      <Stack.Screen name="communities/join" options={{ headerShown: false, presentation: "card" }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <AppProvider>
          <QueryClientProvider client={queryClient}>
            <GestureHandlerRootView>
              <KeyboardProvider>
                <RootLayoutNav />
              </KeyboardProvider>
            </GestureHandlerRootView>
          </QueryClientProvider>
        </AppProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
