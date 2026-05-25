import { router, useLocalSearchParams } from "expo-router";
import { MaterialIcons, Feather } from "@expo/vector-icons";
import React from "react";
import {
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { formatDistance, formatTimeAgo, getMapsUrl } from "@/services/locationService";

const WEB_HEADER_OFFSET = 67;

export default function EmergencyDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const params = useLocalSearchParams<{
    eventId: string;
    lat: string;
    lng: string;
    type: string;
    description: string;
    timestamp: string;
    distance: string;
  }>();

  const lat = parseFloat(params.lat ?? "0");
  const lng = parseFloat(params.lng ?? "0");
  const type = params.type ?? "Unknown";
  const description =
    params.description ??
    "Emergency alert reported near your location. Someone may need urgent help.";
  const timestamp = parseInt(params.timestamp ?? "0", 10);
  const distance = parseFloat(params.distance ?? "0");
  const hasLocation = lat !== 0 && lng !== 0;

  const topPad = Platform.OS === "web" ? WEB_HEADER_OFFSET + insets.top : insets.top;
  const hPad = Math.max(16, Math.round(screenW * 0.042));

  const handleOpenMaps = async () => {
    if (!hasLocation) return;
    const url = getMapsUrl(lat, lng);
    try {
      await Linking.openURL(url);
    } catch {}
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: topPad + 14,
            paddingHorizontal: hPad,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialIcons name="arrow-back" size={24} color={colors.foreground} />
        </TouchableOpacity>
        <Text
          style={[styles.headerTitle, { color: colors.foreground }]}
          maxFontSizeMultiplier={1.2}
        >
          Emergency Alert
        </Text>
        <View style={[styles.urgentBadge, { backgroundColor: "#7F1D1D" }]}>
          <Text style={styles.urgentText} maxFontSizeMultiplier={1.0}>URGENT</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.body,
          {
            padding: hPad,
            paddingBottom: Math.max(insets.bottom + 36, 52),
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.alertCard, { backgroundColor: "#1A0000", borderColor: colors.primary }]}>
          <View style={styles.alertRow}>
            <MaterialIcons name="warning" size={20} color={colors.primary} />
            <Text
              style={[styles.alertTitle, { color: colors.primary }]}
              maxFontSizeMultiplier={1.2}
            >
              Emergency nearby
            </Text>
          </View>
          <Text
            style={[styles.alertBody, { color: colors.foreground }]}
            maxFontSizeMultiplier={1.2}
          >
            {description}
          </Text>
        </View>

        <View style={styles.metaGrid}>
          <View style={[styles.metaItem, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="clock" size={18} color={colors.mutedForeground} />
            <Text style={[styles.metaLabel, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
              Time
            </Text>
            <Text style={[styles.metaValue, { color: colors.foreground }]} maxFontSizeMultiplier={1.1}>
              {timestamp > 0 ? formatTimeAgo(timestamp) : "Just now"}
            </Text>
          </View>
          <View style={[styles.metaItem, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="map-pin" size={18} color={colors.mutedForeground} />
            <Text style={[styles.metaLabel, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
              Distance
            </Text>
            <Text style={[styles.metaValue, { color: colors.foreground }]} maxFontSizeMultiplier={1.1}>
              {distance > 0 ? formatDistance(distance) : "Nearby"}
            </Text>
          </View>
          <View style={[styles.metaItem, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <MaterialIcons name="category" size={18} color={colors.mutedForeground} />
            <Text style={[styles.metaLabel, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
              Type
            </Text>
            <Text style={[styles.metaValue, { color: colors.foreground }]} maxFontSizeMultiplier={1.1}>
              {type === "Unknown" ? "Not specified" : type}
            </Text>
          </View>
        </View>

        {hasLocation && (
          <View
            style={[styles.coordCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Feather name="map-pin" size={14} color={colors.mutedForeground} />
            <Text
              style={[styles.coordText, { color: colors.mutedForeground }]}
              maxFontSizeMultiplier={1.1}
              selectable
            >
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.mapsBtn,
            {
              backgroundColor: hasLocation ? colors.primary : colors.card,
              borderColor: hasLocation ? colors.primary : colors.border,
            },
          ]}
          onPress={handleOpenMaps}
          disabled={!hasLocation}
          accessibilityLabel="Open emergency location in maps"
        >
          <MaterialIcons
            name="navigation"
            size={22}
            color={hasLocation ? "#FFFFFF" : colors.mutedForeground}
          />
          <Text
            style={[
              styles.mapsBtnText,
              { color: hasLocation ? "#FFFFFF" : colors.mutedForeground },
            ]}
            maxFontSizeMultiplier={1.2}
          >
            Open Location in Maps
          </Text>
        </TouchableOpacity>

        <View
          style={[styles.safetyNote, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <MaterialIcons name="health-and-safety" size={16} color="#F59E0B" />
          <Text
            style={[styles.safetyText, { color: colors.mutedForeground }]}
            maxFontSizeMultiplier={1.2}
          >
            Help only if it is safe. Do not put yourself in danger. If unsure, call emergency
            services (112).
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold", flex: 1 },
  urgentBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  urgentText: {
    color: "#FF6B6B",
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1,
  },
  body: { gap: 14 },
  alertCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  alertRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  alertTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  alertBody: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 22 },
  metaGrid: { flexDirection: "row", gap: 10 },
  metaItem: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 4,
    alignItems: "center",
  },
  metaLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  metaValue: { fontSize: 13, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  coordCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  coordText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    fontVariant: ["tabular-nums"],
    flex: 1,
  },
  mapsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 17,
    marginTop: 4,
    minHeight: 56,
  },
  mapsBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  safetyNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  safetyText: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 20 },
});
