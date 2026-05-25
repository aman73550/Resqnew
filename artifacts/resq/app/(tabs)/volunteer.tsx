import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { Tabs, router } from "expo-router";
import { MaterialIcons, Feather } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from "@/services/notificationService";
import { startVolunteerListener, type NearbyEmergency } from "@/services/volunteerService";
import { formatDistance, formatTimeAgo } from "@/services/locationService";
import { getDeviceId } from "@/services/deviceService";

function BigToggle({
  value,
  onToggle,
  loading,
}: {
  value: boolean;
  onToggle: () => void;
  loading: boolean;
}) {
  const scale = useSharedValue(1);
  const colors = useColors();

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    if (loading) return;
    scale.value = withSequence(withSpring(0.88, { damping: 15 }), withSpring(1, { damping: 12 }));
    onToggle();
  };

  return (
    <Pressable onPress={handlePress} disabled={loading}>
      <Animated.View
        style={[
          styles.toggleCircle,
          {
            backgroundColor: value ? "#15803D" : colors.card,
            borderColor: value ? "#16A34A" : colors.border,
          },
          animStyle,
        ]}
      >
        {loading ? (
          <MaterialIcons name="hourglass-empty" size={40} color={colors.mutedForeground} />
        ) : value ? (
          <Feather name="shield" size={44} color="#FFFFFF" />
        ) : (
          <Feather name="shield-off" size={44} color={colors.mutedForeground} />
        )}
        <Text style={[styles.toggleLabel, { color: value ? "#FFFFFF" : colors.mutedForeground }]}>
          {value ? "ON" : "OFF"}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function PermRow({
  icon,
  label,
  granted,
  info,
}: {
  icon: React.ComponentProps<typeof MaterialIcons>["name"];
  label: string;
  granted: boolean;
  info?: string;
}) {
  const colors = useColors();
  return (
    <View style={styles.permRow}>
      <MaterialIcons
        name={icon}
        size={15}
        color={granted ? "#22C55E" : colors.mutedForeground}
      />
      <View style={styles.permTextBlock}>
        <Text style={[styles.permLabel, { color: granted ? "#22C55E" : colors.mutedForeground }]}>
          {label}
        </Text>
        {info && !granted && (
          <Text style={[styles.permInfo, { color: colors.mutedForeground }]}>{info}</Text>
        )}
      </View>
      <MaterialIcons
        name={granted ? "check-circle" : "radio-button-unchecked"}
        size={16}
        color={granted ? "#22C55E" : colors.border}
      />
    </View>
  );
}

function AlertBanner({
  alert,
  onView,
  onDismiss,
}: {
  alert: NearbyEmergency;
  onView: () => void;
  onDismiss: () => void;
}) {
  const colors = useColors();
  return (
    <View style={[styles.alertBanner, { backgroundColor: "#1A0000", borderColor: colors.primary }]}>
      <View style={styles.alertBannerLeft}>
        <MaterialIcons name="warning" size={18} color={colors.primary} />
        <View style={styles.alertBannerText}>
          <Text style={[styles.alertBannerTitle, { color: colors.primary }]}>
            Emergency nearby
          </Text>
          <Text style={[styles.alertBannerSub, { color: colors.mutedForeground }]}>
            {formatDistance(alert.distance)} away · {formatTimeAgo(alert.timestamp)}
          </Text>
        </View>
      </View>
      <View style={styles.alertBannerActions}>
        <TouchableOpacity
          style={[styles.viewBtn, { backgroundColor: colors.primary }]}
          onPress={onView}
        >
          <Text style={styles.viewBtnText}>View</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onDismiss}>
          <MaterialIcons name="close" size={20} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function VolunteerScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isVolunteerActive, setVolunteerActive, pendingAlert, setPendingAlert } = useApp();

  const [loading, setLoading] = useState(false);
  const [locationPermission] = Location.useForegroundPermissions();
  const [notifGranted, setNotifGranted] = useState(false);
  const [bgLocationDenied, setBgLocationDenied] = useState(false);
  const [locationDeniedError, setLocationDeniedError] = useState(false);
  const [notifDeniedError, setNotifDeniedError] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [deviceId, setDeviceId] = useState("");

  const listenerUnsubRef = useRef<(() => void) | null>(null);
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  useEffect(() => {
    void checkInitialPermissions();
    void getDeviceId().then(setDeviceId);
  }, []);

  const checkInitialPermissions = async () => {
    const notifStatus = await getNotificationPermissionStatus();
    setNotifGranted(notifStatus === "granted");
  };

  useEffect(() => {
    if (isVolunteerActive && currentLocation) {
      listenerUnsubRef.current?.();
      listenerUnsubRef.current = startVolunteerListener(
        currentLocation.lat,
        currentLocation.lng,
        deviceId,
        (alert) => setPendingAlert(alert),
      );
    } else if (!isVolunteerActive) {
      listenerUnsubRef.current?.();
      listenerUnsubRef.current = null;
    }
    return () => {
      listenerUnsubRef.current?.();
    };
  }, [isVolunteerActive, currentLocation, deviceId, setPendingAlert]);

  const handleToggle = useCallback(async () => {
    const next = !isVolunteerActive;
    setLocationDeniedError(false);
    setNotifDeniedError(false);

    if (next) {
      setLoading(true);

      let locationOk = locationPermission?.granted ?? false;
      if (!locationOk) {
        const result = await Location.requestForegroundPermissionsAsync();
        locationOk = result.status === "granted";
      }

      if (!locationOk) {
        setLoading(false);
        setLocationDeniedError(true);
        return;
      }

      const bgResult = await Location.requestBackgroundPermissionsAsync().catch(() => ({
        status: "denied",
      }));
      if (bgResult.status !== "granted") {
        setBgLocationDenied(true);
      }

      const notifOk = await requestNotificationPermission();
      setNotifGranted(notifOk);
      if (!notifOk) {
        setLoading(false);
        setNotifDeniedError(true);
        return;
      }

      try {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        setCurrentLocation({ lat: loc.coords.latitude, lng: loc.coords.longitude });
      } catch {}

      setLoading(false);
    }

    if (Platform.OS !== "web") {
      void Haptics.impactAsync(
        next ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
      );
    }

    await setVolunteerActive(next);
  }, [isVolunteerActive, locationPermission?.granted, setVolunteerActive]);

  const handleViewAlert = useCallback(() => {
    if (!pendingAlert) return;
    router.push({
      pathname: "/emergency-detail",
      params: {
        eventId: pendingAlert.eventId,
        lat: pendingAlert.lat.toString(),
        lng: pendingAlert.lng.toString(),
        type: pendingAlert.type,
        description: pendingAlert.description,
        timestamp: pendingAlert.timestamp.toString(),
        distance: pendingAlert.distance.toString(),
      },
    });
  }, [pendingAlert]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Tabs.Screen
        options={{
          title: "Volunteer",
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.foreground,
          headerShadowVisible: false,
          headerRight: () => (
            <TouchableOpacity
              style={styles.menuBtn}
              onPress={() => router.push("/donate")}
            >
              <MaterialIcons name="more-vert" size={24} color={colors.mutedForeground} />
            </TouchableOpacity>
          ),
        }}
      />

      {pendingAlert && (
        <AlertBanner
          alert={pendingAlert}
          onView={handleViewAlert}
          onDismiss={() => setPendingAlert(null)}
        />
      )}

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(bottomPad + 16, 32) },
        ]}
      >
        <BigToggle value={isVolunteerActive} onToggle={handleToggle} loading={loading} />

        <Text style={[styles.stateTitle, { color: colors.foreground }]}>
          {isVolunteerActive ? "Volunteer Mode Active" : "Volunteer Mode Off"}
        </Text>

        <Text style={[styles.stateDesc, { color: colors.mutedForeground }]}>
          {isVolunteerActive
            ? "You may receive loud alerts for nearby emergencies."
            : "Turn it on to receive nearby emergency alerts."}
        </Text>

        {locationDeniedError && (
          <View
            style={[styles.errorBox, { backgroundColor: colors.card, borderColor: colors.primary }]}
          >
            <MaterialIcons name="location-off" size={16} color={colors.primary} />
            <Text style={[styles.errorText, { color: colors.foreground }]}>
              Location permission is required to receive nearby alerts. Please enable it in Settings.
            </Text>
          </View>
        )}

        {notifDeniedError && (
          <View
            style={[styles.errorBox, { backgroundColor: colors.card, borderColor: "#3B82F6" }]}
          >
            <MaterialIcons name="notifications-off" size={16} color="#3B82F6" />
            <Text style={[styles.errorText, { color: colors.foreground }]}>
              Notifications are required to receive emergency alerts. Please enable in Settings.
            </Text>
          </View>
        )}

        {isVolunteerActive && (
          <>
            <View
              style={[
                styles.permCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.permHeader, { color: colors.mutedForeground }]}>PERMISSIONS</Text>
              <PermRow
                icon="location-on"
                label="Location"
                granted={locationPermission?.granted ?? false}
              />
              <PermRow
                icon="location-searching"
                label="Background Location"
                granted={!bgLocationDenied}
                info="Needed for alerts when app is in background"
              />
              <PermRow
                icon="notifications"
                label="Notifications"
                granted={notifGranted}
              />
            </View>

            <View
              style={[
                styles.batteryCard,
                { backgroundColor: colors.card, borderColor: "#F59E0B" },
              ]}
            >
              <MaterialIcons name="battery-saver" size={15} color="#F59E0B" />
              <Text style={[styles.batteryText, { color: colors.mutedForeground }]}>
                Please allow background activity for reliable Volunteer Mode. Go to{" "}
                Settings → Battery → Unrestricted for this app.
              </Text>
            </View>
          </>
        )}

        {!isVolunteerActive && (
          <Text style={[styles.quoteText, { color: colors.mutedForeground }]}>
            "Every alert matters.{"\n"}Someone nearby may need you."
          </Text>
        )}

        <View
          style={[
            styles.infoCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <MaterialIcons name="info-outline" size={15} color={colors.mutedForeground} />
          <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
            When ON, you will receive alerts for emergencies within 2 km. Help only if it is safe.
            Do not put yourself in danger.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  alertBanner: {
    margin: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  alertBannerLeft: { flexDirection: "row", alignItems: "flex-start", gap: 8, flex: 1 },
  alertBannerText: { flex: 1, gap: 2 },
  alertBannerTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  alertBannerSub: { fontSize: 12, fontFamily: "Inter_400Regular" },
  alertBannerActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  viewBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  viewBtnText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  scrollContent: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    gap: 20,
    minHeight: 400,
    paddingTop: 32,
  },
  toggleCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    gap: 4,
  },
  toggleLabel: { fontSize: 16, fontFamily: "Inter_700Bold", letterSpacing: 2 },
  stateTitle: { fontSize: 20, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  stateDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    maxWidth: 280,
    lineHeight: 22,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    maxWidth: 320,
    width: "100%",
  },
  errorText: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 20 },
  permCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  permHeader: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 1.5 },
  permRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  permTextBlock: { flex: 1, gap: 2 },
  permLabel: { fontSize: 14, fontFamily: "Inter_400Regular" },
  permInfo: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },
  quoteText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    fontStyle: "italic",
    lineHeight: 24,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    maxWidth: 320,
    width: "100%",
  },
  infoText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 18 },
  menuBtn: { padding: 8, marginRight: 8 },
  batteryCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    maxWidth: 320,
    width: "100%",
  },
  batteryText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 18 },
});
