import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { Tabs, router } from "expo-router";
import { MaterialIcons, Feather } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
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

const TAB_BAR_HEIGHT_WEB = 84;

function BigToggle({
  value,
  onToggle,
  loading,
  size,
}: {
  value: boolean;
  onToggle: () => void;
  loading: boolean;
  size: number;
}) {
  const scale = useSharedValue(1);
  const colors = useColors();
  const iconSize = Math.round(size * 0.31);
  const labelSize = Math.round(size * 0.115);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    if (loading) return;
    scale.value = withSequence(
      withSpring(0.88, { damping: 15 }),
      withSpring(1, { damping: 12 }),
    );
    onToggle();
  };

  return (
    <Pressable onPress={handlePress} disabled={loading} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <Animated.View
        style={[
          styles.toggleCircle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: value ? "#15803D" : colors.card,
            borderColor: value ? "#16A34A" : colors.border,
          },
          animStyle,
        ]}
      >
        {loading ? (
          <MaterialIcons name="hourglass-empty" size={iconSize} color={colors.mutedForeground} />
        ) : value ? (
          <Feather name="shield" size={iconSize} color="#FFFFFF" />
        ) : (
          <Feather name="shield-off" size={iconSize} color={colors.mutedForeground} />
        )}
        <Text
          style={[styles.toggleLabel, { color: value ? "#FFFFFF" : colors.mutedForeground, fontSize: labelSize }]}
          maxFontSizeMultiplier={1.1}
        >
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
      <MaterialIcons name={icon} size={15} color={granted ? "#22C55E" : colors.mutedForeground} />
      <View style={styles.permTextBlock}>
        <Text
          style={[styles.permLabel, { color: granted ? "#22C55E" : colors.mutedForeground }]}
          maxFontSizeMultiplier={1.2}
        >
          {label}
        </Text>
        {info && !granted && (
          <Text
            style={[styles.permInfo, { color: colors.mutedForeground }]}
            maxFontSizeMultiplier={1.2}
          >
            {info}
          </Text>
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
  const isCommunity = alert.isCommunityAlert;
  return (
    <View style={[styles.alertBanner, { backgroundColor: "#1A0000", borderColor: colors.primary }]}>
      <View style={styles.alertBannerLeft}>
        <MaterialIcons name={isCommunity ? "groups" : "warning"} size={18} color={colors.primary} />
        <View style={styles.alertBannerText}>
          <Text
            style={[styles.alertBannerTitle, { color: colors.primary }]}
            maxFontSizeMultiplier={1.2}
          >
            {isCommunity ? "Community emergency" : "Emergency nearby"}
          </Text>
          <Text
            style={[styles.alertBannerSub, { color: colors.mutedForeground }]}
            maxFontSizeMultiplier={1.2}
          >
            {isCommunity
              ? "A community member may need help"
              : `${formatDistance(alert.distance)} away · ${formatTimeAgo(alert.timestamp)}`}
          </Text>
        </View>
      </View>
      <View style={styles.alertBannerActions}>
        <TouchableOpacity
          style={[styles.viewBtn, { backgroundColor: colors.primary }]}
          onPress={onView}
          accessibilityLabel="View emergency details"
        >
          <Text style={styles.viewBtnText}>View</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onDismiss} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <MaterialIcons name="close" size={20} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function VolunteerScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const { isVolunteerActive, setVolunteerActive, pendingAlert, setPendingAlert, userCommunityIds } = useApp();

  const toggleSize = useMemo(() => Math.min(Math.round(screenW * 0.37), 156), [screenW]);

  const [loading, setLoading] = useState(false);
  const [locationPermission] = Location.useForegroundPermissions();
  const [notifGranted, setNotifGranted] = useState(false);
  const [bgLocationDenied, setBgLocationDenied] = useState(false);
  const [locationDeniedError, setLocationDeniedError] = useState(false);
  const [notifDeniedError, setNotifDeniedError] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [deviceId, setDeviceId] = useState("");
  const [showMenu, setShowMenu] = useState(false);

  const listenerUnsubRef = useRef<(() => void) | null>(null);
  const bottomPad = Platform.OS === "web" ? TAB_BAR_HEIGHT_WEB : insets.bottom;
  const cardMaxWidth = Math.min(screenW - 32, 360);

  useEffect(() => {
    void checkInitialPermissions();
    void getDeviceId().then(setDeviceId);
  }, []);

  const checkInitialPermissions = async () => {
    const notifStatus = await getNotificationPermissionStatus();
    setNotifGranted(notifStatus === "granted");
  };

  useEffect(() => {
    if (isVolunteerActive && currentLocation && deviceId) {
      listenerUnsubRef.current?.();
      listenerUnsubRef.current = startVolunteerListener(
        currentLocation.lat,
        currentLocation.lng,
        deviceId,
        userCommunityIds,
        (alert) => setPendingAlert(alert),
      );
    } else if (!isVolunteerActive) {
      listenerUnsubRef.current?.();
      listenerUnsubRef.current = null;
    }
    return () => {
      listenerUnsubRef.current?.();
    };
  }, [isVolunteerActive, currentLocation, deviceId, userCommunityIds, setPendingAlert]);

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

      const bgResult = await Location.requestBackgroundPermissionsAsync().catch(() => ({ status: "denied" }));
      if (bgResult.status !== "granted") setBgLocationDenied(true);

      const notifOk = await requestNotificationPermission();
      setNotifGranted(notifOk);
      if (!notifOk) {
        setLoading(false);
        setNotifDeniedError(true);
        return;
      }

      try {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setCurrentLocation({ lat: loc.coords.latitude, lng: loc.coords.longitude });
      } catch {}

      setLoading(false);
    }

    if (Platform.OS !== "web") {
      void Haptics.impactAsync(next ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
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
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <Tabs.Screen
        options={{
          title: "Volunteer",
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.foreground,
          headerShadowVisible: false,
          headerRight: () => (
            <TouchableOpacity style={styles.menuBtn} onPress={() => setShowMenu(true)}>
              <MaterialIcons name="more-vert" size={24} color={colors.mutedForeground} />
            </TouchableOpacity>
          ),
        }}
      />

      {/* Dropdown Menu Modal */}
      <Modal
        visible={showMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMenu(false)}
      >
        <Pressable style={styles.menuOverlay} onPress={() => setShowMenu(false)}>
          <View style={[styles.menuDropdown, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                setShowMenu(false);
                router.push("/communities");
              }}
            >
              <MaterialIcons name="groups" size={18} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>My Communities</Text>
            </TouchableOpacity>
            <View style={[styles.menuDivider, { backgroundColor: colors.border }]} />
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => {
                setShowMenu(false);
                router.push("/donate");
              }}
            >
              <MaterialIcons name="volunteer-activism" size={18} color={colors.foreground} />
              <Text style={[styles.menuItemText, { color: colors.foreground }]}>Donate to ResQ</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      {pendingAlert && (
        <AlertBanner
          alert={pendingAlert}
          onView={handleViewAlert}
          onDismiss={() => setPendingAlert(null)}
        />
      )}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(bottomPad + 24, 40) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <BigToggle
          value={isVolunteerActive}
          onToggle={handleToggle}
          loading={loading}
          size={toggleSize}
        />

        <View style={styles.textBlock}>
          <Text
            style={[styles.stateTitle, { color: colors.foreground }]}
            maxFontSizeMultiplier={1.3}
          >
            {isVolunteerActive ? "Volunteer Mode Active" : "Volunteer Mode Off"}
          </Text>
          <Text
            style={[styles.stateDesc, { color: colors.mutedForeground, maxWidth: cardMaxWidth }]}
            maxFontSizeMultiplier={1.2}
          >
            {isVolunteerActive
              ? "You may receive loud alerts for nearby emergencies."
              : "Turn it on to receive nearby emergency alerts."}
          </Text>
        </View>

        {locationDeniedError && (
          <View
            style={[styles.errorBox, { backgroundColor: colors.card, borderColor: colors.primary, maxWidth: cardMaxWidth }]}
          >
            <MaterialIcons name="location-off" size={16} color={colors.primary} />
            <Text style={[styles.errorText, { color: colors.foreground }]} maxFontSizeMultiplier={1.2}>
              Location permission is required. Please enable it in Settings → Apps → ResQ → Permissions.
            </Text>
          </View>
        )}

        {notifDeniedError && (
          <View
            style={[styles.errorBox, { backgroundColor: colors.card, borderColor: "#3B82F6", maxWidth: cardMaxWidth }]}
          >
            <MaterialIcons name="notifications-off" size={16} color="#3B82F6" />
            <Text style={[styles.errorText, { color: colors.foreground }]} maxFontSizeMultiplier={1.2}>
              Notifications are required to receive emergency alerts. Please enable in Settings.
            </Text>
          </View>
        )}

        {isVolunteerActive && (
          <>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, maxWidth: cardMaxWidth }]}>
              <Text style={[styles.cardHeader, { color: colors.mutedForeground }]}>PERMISSIONS</Text>
              <PermRow
                icon="location-on"
                label="Location"
                granted={locationPermission?.granted ?? false}
              />
              <PermRow
                icon="location-searching"
                label="Background Location"
                granted={!bgLocationDenied}
                info="Needed to detect nearby alerts when app is in background"
              />
              <PermRow
                icon="notifications"
                label="Notifications"
                granted={notifGranted}
              />
            </View>

            {userCommunityIds.length > 0 && (
              <View style={[styles.communityCard, { backgroundColor: "#0D1A0A", borderColor: "#22C55E", maxWidth: cardMaxWidth }]}>
                <MaterialIcons name="groups" size={15} color="#22C55E" />
                <Text style={[styles.communityCardText, { color: "#22C55E" }]} maxFontSizeMultiplier={1.1}>
                  Community alerts active for {userCommunityIds.length} communit{userCommunityIds.length !== 1 ? "ies" : "y"}
                </Text>
              </View>
            )}

            <View
              style={[
                styles.batteryCard,
                { backgroundColor: colors.card, borderColor: "#F59E0B", maxWidth: cardMaxWidth },
              ]}
            >
              <MaterialIcons name="battery-saver" size={15} color="#F59E0B" />
              <Text style={[styles.batteryText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.2}>
                For reliable alerts, allow background activity:{" "}
                Settings → Battery → ResQ → Unrestricted.
              </Text>
            </View>
          </>
        )}

        {!isVolunteerActive && (
          <Text
            style={[styles.quoteText, { color: colors.mutedForeground, maxWidth: cardMaxWidth }]}
            maxFontSizeMultiplier={1.2}
          >
            {'"Every alert matters.\nSomeone nearby may need you."'}
          </Text>
        )}

        <View
          style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border, maxWidth: cardMaxWidth }]}
        >
          <MaterialIcons name="info-outline" size={15} color={colors.mutedForeground} />
          <Text style={[styles.infoText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.2}>
            When ON, you will receive alerts for emergencies within 2 km. Help only if it is safe.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  menuBtn: { padding: 8, marginRight: 8 },
  menuOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.3)",
    alignItems: "flex-end",
    paddingTop: Platform.OS === "ios" ? 100 : 56,
    paddingRight: 8,
  },
  menuDropdown: {
    borderRadius: 12,
    borderWidth: 1,
    minWidth: 200,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  menuItemText: { fontSize: 15, fontFamily: "Inter_500Medium" },
  menuDivider: { height: StyleSheet.hairlineWidth, marginHorizontal: 12 },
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
  viewBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  viewBtnText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  scroll: { flex: 1 },
  scrollContent: {
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 32,
    gap: 20,
  },
  toggleCircle: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    gap: 4,
  },
  toggleLabel: { fontFamily: "Inter_700Bold", letterSpacing: 2 },
  textBlock: { alignItems: "center", gap: 8 },
  stateTitle: { fontSize: 20, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  stateDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    width: "100%",
  },
  errorText: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 20 },
  card: {
    width: "100%",
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardHeader: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 1.5 },
  permRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  permTextBlock: { flex: 1, gap: 2 },
  permLabel: { fontSize: 14, fontFamily: "Inter_400Regular" },
  permInfo: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },
  communityCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    width: "100%",
  },
  communityCardText: { fontSize: 13, fontFamily: "Inter_500Medium", flex: 1 },
  batteryCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    width: "100%",
  },
  batteryText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 18 },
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
    borderRadius: 12,
    borderWidth: 1,
    width: "100%",
  },
  infoText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 18 },
});
