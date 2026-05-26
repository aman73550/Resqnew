import { router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useApp } from "@/context/AppContext";
import { getDeviceId } from "@/services/deviceService";
import {
  getUserCommunities,
  type UserCommunity,
} from "@/services/communityService";
import { isFirebaseConfigured } from "@/services/firebase";

const WEB_HEADER_OFFSET = 67;

const COMMUNITY_TYPE_ICONS: Record<string, React.ComponentProps<typeof MaterialIcons>["name"]> = {
  Family: "people",
  NGO: "volunteer-activism",
  Political: "account-balance",
  "Local Area": "location-city",
  College: "school",
  Office: "business",
  Other: "groups",
};

export default function CommunitiesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const { refreshCommunityIds } = useApp();

  const [deviceId, setDeviceId] = useState("");
  const [communities, setCommunities] = useState<UserCommunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const topPad = Platform.OS === "web" ? WEB_HEADER_OFFSET + insets.top : insets.top;
  const hPad = Math.max(16, Math.round(screenW * 0.042));

  const load = useCallback(async (id: string) => {
    const data = await getUserCommunities(id);
    setCommunities(data);
    await refreshCommunityIds();
  }, [refreshCommunityIds]);

  useEffect(() => {
    void (async () => {
      const id = await getDeviceId();
      setDeviceId(id);
      await load(id);
      setLoading(false);
    })();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (deviceId) await load(deviceId);
    setRefreshing(false);
  }, [deviceId, load]);

  const joined = communities.filter((uc) => uc.membership.status === "approved");
  const pending = communities.filter((uc) => uc.membership.status === "pending");

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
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
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialIcons name="arrow-back" size={24} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]} maxFontSizeMultiplier={1.2}>
          My Communities
        </Text>
        <TouchableOpacity
          style={[styles.joinBtn, { borderColor: colors.border }]}
          onPress={() => router.push("/communities/join")}
        >
          <Text style={[styles.joinBtnText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
            Join
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.createBtn, { backgroundColor: colors.primary }]}
          onPress={() => router.push("/communities/create")}
        >
          <MaterialIcons name="add" size={18} color="#fff" />
          <Text style={styles.createBtnText} maxFontSizeMultiplier={1.1}>
            Create
          </Text>
        </TouchableOpacity>
      </View>

      {!isFirebaseConfigured && (
        <View style={[styles.firebaseWarning, { backgroundColor: "#1A0A00", borderColor: "#F59E0B" }]}>
          <MaterialIcons name="warning" size={15} color="#F59E0B" />
          <Text style={[styles.firebaseWarningText, { color: "#F59E0B" }]} maxFontSizeMultiplier={1.1}>
            Firebase not configured. Communities work across devices only with Firebase. Set your
            EXPO_PUBLIC_FIREBASE_* environment variables to enable.
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.loadingCenter}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            {
              padding: hPad,
              paddingBottom: Math.max(insets.bottom + 32, 48),
            },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <SectionHeader label="JOINED" count={joined.length} colors={colors} />
          {joined.length === 0 ? (
            <EmptyState
              icon="groups"
              title="No communities yet"
              desc="Create one or join using an invite code."
              colors={colors}
            />
          ) : (
            joined.map((uc) => (
              <CommunityCard
                key={uc.community.communityId}
                uc={uc}
                colors={colors}
                onPress={() =>
                  router.push({
                    pathname: "/communities/[id]",
                    params: { id: uc.community.communityId },
                  })
                }
              />
            ))
          )}

          <SectionHeader label="PENDING REQUESTS" count={pending.length} colors={colors} />
          {pending.length === 0 ? (
            <EmptyState
              icon="hourglass-empty"
              title="No pending requests"
              desc="Join a community — requests await admin approval."
              colors={colors}
            />
          ) : (
            pending.map((uc) => (
              <CommunityCard
                key={uc.community.communityId}
                uc={uc}
                colors={colors}
                onPress={() =>
                  router.push({
                    pathname: "/communities/[id]",
                    params: { id: uc.community.communityId },
                  })
                }
              />
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

function SectionHeader({
  label,
  count,
  colors,
}: {
  label: string;
  count: number;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
        {label}
      </Text>
      {count > 0 && (
        <View style={[styles.countBadge, { backgroundColor: colors.card }]}>
          <Text style={[styles.countText, { color: colors.mutedForeground }]}>{count}</Text>
        </View>
      )}
    </View>
  );
}

function CommunityCard({
  uc,
  colors,
  onPress,
}: {
  uc: UserCommunity;
  colors: ReturnType<typeof useColors>;
  onPress: () => void;
}) {
  const isPending = uc.membership.status === "pending";
  const isAdmin = uc.membership.role === "admin";
  const iconName = COMMUNITY_TYPE_ICONS[uc.community.type] ?? "groups";

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={[styles.cardIconWrap, { backgroundColor: colors.background }]}>
        <MaterialIcons name={iconName} size={22} color={colors.mutedForeground} />
      </View>
      <View style={styles.cardBody}>
        <Text style={[styles.cardName, { color: colors.foreground }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {uc.community.name}
        </Text>
        <Text style={[styles.cardSub, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
          {uc.community.type}
          {uc.community.cityArea ? ` · ${uc.community.cityArea}` : ""}
        </Text>
      </View>
      <View style={styles.cardRight}>
        {isPending ? (
          <View style={[styles.statusPill, { backgroundColor: "#1A1200", borderColor: "#F59E0B" }]}>
            <Text style={[styles.statusPillText, { color: "#F59E0B" }]}>Pending</Text>
          </View>
        ) : isAdmin ? (
          <View style={[styles.statusPill, { backgroundColor: "#0D1A0A", borderColor: "#22C55E" }]}>
            <Text style={[styles.statusPillText, { color: "#22C55E" }]}>Admin</Text>
          </View>
        ) : null}
        <MaterialIcons name="chevron-right" size={20} color={colors.border} />
      </View>
    </TouchableOpacity>
  );
}

function EmptyState({
  icon,
  title,
  desc,
  colors,
}: {
  icon: React.ComponentProps<typeof MaterialIcons>["name"];
  title: string;
  desc: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.empty}>
      <MaterialIcons name={icon} size={36} color={colors.border} />
      <Text style={[styles.emptyTitle, { color: colors.foreground }]} maxFontSizeMultiplier={1.2}>
        {title}
      </Text>
      <Text style={[styles.emptyDesc, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.2}>
        {desc}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 17, fontFamily: "Inter_600SemiBold" },
  joinBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  joinBtnText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  createBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  createBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#fff" },
  firebaseWarning: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    margin: 16,
    marginBottom: 0,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  firebaseWarningText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 18 },
  loadingCenter: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { flex: 1 },
  scrollContent: { gap: 10 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
    marginBottom: 2,
  },
  sectionLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 1.4 },
  countBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20 },
  countText: { fontSize: 11, fontFamily: "Inter_500Medium" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  cardIconWrap: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  cardBody: { flex: 1, gap: 3 },
  cardName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  cardSub: { fontSize: 12, fontFamily: "Inter_400Regular" },
  cardRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, borderWidth: 1 },
  statusPillText: { fontSize: 11, fontFamily: "Inter_500Medium" },
  empty: { alignItems: "center", gap: 8, paddingVertical: 24 },
  emptyTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  emptyDesc: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
});
