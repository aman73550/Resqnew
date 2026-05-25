import { router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import {
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp, type EmergencyEvent } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";

const WEB_HEADER_OFFSET = 67;

function formatDate(ts: number) {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

function formatTime(ts: number) {
  const d = new Date(ts);
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function StatusBadge({ status }: { status: EmergencyEvent["status"] }) {
  const colors = useColors();
  const config = {
    sent: { color: "#22C55E", bg: "#052e16", label: "Sent" },
    cancelled: { color: colors.mutedForeground, bg: colors.card, label: "Cancelled" },
    failed: { color: "#EF4444", bg: "#1a0000", label: "Failed" },
  }[status];

  return (
    <View style={[styles.badge, { backgroundColor: config.bg }]}>
      <Text style={[styles.badgeText, { color: config.color }]} maxFontSizeMultiplier={1.1}>
        {config.label}
      </Text>
    </View>
  );
}

function EventItem({ item }: { item: EmergencyEvent }) {
  const colors = useColors();
  return (
    <View style={[styles.item, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.itemHeader}>
        <View style={styles.dateTimeBlock}>
          <Text
            style={[styles.date, { color: colors.foreground }]}
            maxFontSizeMultiplier={1.2}
          >
            {formatDate(item.timestamp)}
          </Text>
          <Text
            style={[styles.time, { color: colors.mutedForeground }]}
            maxFontSizeMultiplier={1.2}
          >
            {formatTime(item.timestamp)}
          </Text>
        </View>
        <StatusBadge status={item.status} />
      </View>
      <View style={styles.locRow}>
        <MaterialIcons name="location-on" size={13} color={colors.mutedForeground} />
        <Text
          style={[styles.locText, { color: colors.mutedForeground }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
        >
          {item.locationText}
        </Text>
      </View>
    </View>
  );
}

export default function EmergencyHistoryScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const { emergencyHistory } = useApp();

  const topPad = Platform.OS === "web" ? WEB_HEADER_OFFSET + insets.top : insets.top;
  const hPad = Math.max(16, Math.round(screenW * 0.042));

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
          style={[styles.title, { color: colors.foreground }]}
          maxFontSizeMultiplier={1.2}
        >
          Emergency History
        </Text>
      </View>

      <FlatList
        data={emergencyHistory}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <EventItem item={item} />}
        style={styles.list}
        contentContainerStyle={[
          styles.listContent,
          {
            padding: hPad,
            paddingBottom: Math.max(insets.bottom + 24, 40),
            flexGrow: 1,
          },
        ]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialIcons name="history" size={52} color={colors.border} />
            <Text
              style={[styles.emptyTitle, { color: colors.foreground }]}
              maxFontSizeMultiplier={1.2}
            >
              No emergencies yet
            </Text>
            <Text
              style={[styles.emptyDesc, { color: colors.mutedForeground }]}
              maxFontSizeMultiplier={1.2}
            >
              Past SOS alerts will appear here.
            </Text>
          </View>
        }
      />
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
    gap: 12,
  },
  backBtn: { padding: 4 },
  title: { fontSize: 18, fontFamily: "Inter_600SemiBold" },
  list: { flex: 1 },
  listContent: { gap: 12 },
  item: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  dateTimeBlock: { gap: 2 },
  date: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  time: { fontSize: 12, fontFamily: "Inter_400Regular" },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  locRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  locText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1 },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingVertical: 60,
  },
  emptyTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  emptyDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
});
