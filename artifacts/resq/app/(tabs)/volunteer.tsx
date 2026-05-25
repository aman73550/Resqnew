import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { Tabs, router } from "expo-router";
import { MaterialIcons, Feather } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  Platform,
  Pressable,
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
  withTiming,
} from "react-native-reanimated";

import { useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";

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
    scale.value = withSequence(
      withSpring(0.9, { damping: 15 }),
      withSpring(1, { damping: 12 }),
    );
    onToggle();
  };

  const bgColor = value ? "#15803D" : colors.card;
  const borderColor = value ? "#16A34A" : colors.border;

  return (
    <Pressable onPress={handlePress} disabled={loading}>
      <Animated.View
        style={[
          styles.toggleCircle,
          { backgroundColor: bgColor, borderColor },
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

function PermissionRow({
  icon,
  label,
  granted,
}: {
  icon: React.ComponentProps<typeof MaterialIcons>["name"];
  label: string;
  granted: boolean;
}) {
  const colors = useColors();
  return (
    <View style={styles.permRow}>
      <MaterialIcons name={icon} size={16} color={granted ? "#22C55E" : colors.mutedForeground} />
      <Text style={[styles.permLabel, { color: granted ? "#22C55E" : colors.mutedForeground }]}>
        {label}
      </Text>
      <MaterialIcons
        name={granted ? "check-circle" : "cancel"}
        size={16}
        color={granted ? "#22C55E" : colors.mutedForeground}
      />
    </View>
  );
}

export default function VolunteerScreen() {
  const colors = useColors();
  const { isVolunteerActive, setVolunteerActive } = useApp();
  const [loading, setLoading] = useState(false);
  const [locationPermission] = Location.useForegroundPermissions();
  const [deniedAlert, setDeniedAlert] = useState(false);

  const handleToggle = useCallback(async () => {
    const next = !isVolunteerActive;

    if (next) {
      setLoading(true);
      let granted = locationPermission?.granted ?? false;
      if (!granted) {
        const result = await Location.requestForegroundPermissionsAsync();
        granted = result.status === "granted";
      }
      setLoading(false);

      if (!granted) {
        setDeniedAlert(true);
        return;
      }
    }

    if (Platform.OS !== "web") {
      void Haptics.impactAsync(
        next ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
      );
    }

    await setVolunteerActive(next);
    setDeniedAlert(false);
  }, [isVolunteerActive, locationPermission?.granted, setVolunteerActive]);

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

      <View style={styles.content}>
        <BigToggle value={isVolunteerActive} onToggle={handleToggle} loading={loading} />

        <Text style={[styles.stateTitle, { color: colors.foreground }]}>
          {isVolunteerActive ? "Volunteer Mode Active" : "Volunteer Mode Off"}
        </Text>

        <Text style={[styles.stateDesc, { color: colors.mutedForeground }]}>
          {isVolunteerActive
            ? "You may receive loud alerts for nearby emergencies."
            : "Turn it on to receive nearby emergency alerts."}
        </Text>

        {deniedAlert && (
          <View style={[styles.alertBox, { backgroundColor: colors.card, borderColor: colors.primary }]}>
            <MaterialIcons name="location-off" size={18} color={colors.primary} />
            <Text style={[styles.alertText, { color: colors.foreground }]}>
              Location permission required to receive nearby alerts.
            </Text>
          </View>
        )}

        {isVolunteerActive && (
          <View style={[styles.permCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.permHeader, { color: colors.mutedForeground }]}>PERMISSIONS</Text>
            <PermissionRow
              icon="location-on"
              label="Location"
              granted={locationPermission?.granted ?? false}
            />
          </View>
        )}

        {!isVolunteerActive && (
          <View style={styles.quoteContainer}>
            <Text style={[styles.quoteText, { color: colors.mutedForeground }]}>
              "Every alert matters.{"\n"}Someone nearby may need you."
            </Text>
          </View>
        )}

        <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <MaterialIcons name="info-outline" size={16} color={colors.mutedForeground} />
          <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
            When ON, you become eligible to receive emergency alerts from people nearby within 2 km.
            Help only if it is safe.
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 20,
    paddingBottom: Platform.OS === "web" ? 34 : 0,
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
  toggleLabel: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    letterSpacing: 2,
  },
  stateTitle: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
    marginTop: 4,
  },
  stateDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    maxWidth: 280,
    lineHeight: 22,
  },
  alertBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    maxWidth: 320,
  },
  alertText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    flex: 1,
    lineHeight: 20,
  },
  permCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  permHeader: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1.5,
  },
  permRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  permLabel: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  quoteContainer: {
    paddingHorizontal: 12,
  },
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
    marginTop: 4,
  },
  infoText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    flex: 1,
    lineHeight: 18,
  },
  menuBtn: {
    padding: 8,
    marginRight: 8,
  },
});
