import { router, useLocalSearchParams } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import QRCode from "react-native-qrcode-svg";

import { useColors } from "@/hooks/useColors";
import { useApp } from "@/context/AppContext";
import { getDeviceId } from "@/services/deviceService";
import {
  getCommunityById,
  getCommunityMembers,
  getPendingRequests,
  getMyMembership,
  approveMember,
  rejectMember,
  removeMember,
  promoteMember,
  leaveCommunity,
  deleteCommunity,
  type Community,
  type CommunityMember,
} from "@/services/communityService";

const WEB_HEADER_OFFSET = 67;
const TABS = ["Members", "Pending"] as const;
type Tab = (typeof TABS)[number];

export default function CommunityDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const { refreshCommunityIds } = useApp();

  const topPad = Platform.OS === "web" ? WEB_HEADER_OFFSET + insets.top : insets.top;
  const hPad = Math.max(16, Math.round(screenW * 0.042));

  const [deviceId, setDeviceId] = useState("");
  const [community, setCommunity] = useState<Community | null>(null);
  const [membership, setMembership] = useState<CommunityMember | null>(null);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [pending, setPending] = useState<CommunityMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("Members");
  const [showQR, setShowQR] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const communityId = id ?? "";

  const load = useCallback(
    async (dId: string) => {
      const [comm, memb, mems, pends] = await Promise.all([
        getCommunityById(communityId),
        getMyMembership(communityId, dId),
        getCommunityMembers(communityId, dId),
        getPendingRequests(communityId, dId),
      ]);
      setCommunity(comm);
      setMembership(memb);
      setMembers(mems);
      setPending(pends);
    },
    [communityId],
  );

  useEffect(() => {
    void (async () => {
      const dId = await getDeviceId();
      setDeviceId(dId);
      await load(dId);
      setLoading(false);
    })();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    if (deviceId) await load(deviceId);
    setRefreshing(false);
  }, [deviceId, load]);

  const isAdmin = membership?.role === "admin" && membership?.status === "approved";
  const isApproved = membership?.status === "approved";

  const handleApprove = async (m: CommunityMember) => {
    setActionLoading(m.userId);
    await approveMember(communityId, m.userId, deviceId);
    await load(deviceId);
    setActionLoading(null);
  };

  const handleReject = (m: CommunityMember) => {
    Alert.alert("Reject Request", `Reject join request from "${m.displayName}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reject",
        style: "destructive",
        onPress: async () => {
          setActionLoading(m.userId);
          await rejectMember(communityId, m.userId, deviceId);
          await load(deviceId);
          setActionLoading(null);
        },
      },
    ]);
  };

  const handleRemove = (m: CommunityMember) => {
    Alert.alert("Remove Member", `Remove "${m.displayName}" from the community?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          setActionLoading(m.userId);
          await removeMember(communityId, m.userId, deviceId);
          await load(deviceId);
          setActionLoading(null);
        },
      },
    ]);
  };

  const handlePromote = (m: CommunityMember) => {
    Alert.alert("Promote to Admin", `Make "${m.displayName}" an admin?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Promote",
        onPress: async () => {
          setActionLoading(m.userId);
          await promoteMember(communityId, m.userId, deviceId);
          await load(deviceId);
          setActionLoading(null);
        },
      },
    ]);
  };

  const handleLeave = () => {
    Alert.alert("Leave Community", "Are you sure you want to leave this community?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Leave",
        style: "destructive",
        onPress: async () => {
          await leaveCommunity(communityId, deviceId);
          await refreshCommunityIds();
          router.replace("/communities");
        },
      },
    ]);
  };

  const handleDelete = () => {
    Alert.alert(
      "Delete Community",
      `Delete "${community?.name}"? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deleteCommunity(communityId, deviceId);
            await refreshCommunityIds();
            router.replace("/communities");
          },
        },
      ],
    );
  };

  const handleShare = async () => {
    if (!community) return;
    try {
      await Share.share({
        message: `Join my ResQ community "${community.name}" with invite code: ${community.inviteCode}`,
      });
    } catch {}
  };

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: topPad + 14, paddingHorizontal: hPad, borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <MaterialIcons name="arrow-back" size={24} color={colors.foreground} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>Community</Text>
        </View>
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      </View>
    );
  }

  if (!community) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: topPad + 14, paddingHorizontal: hPad, borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <MaterialIcons name="arrow-back" size={24} color={colors.foreground} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>Community</Text>
        </View>
        <View style={styles.center}>
          <Text style={[styles.notFound, { color: colors.mutedForeground }]}>Community not found.</Text>
        </View>
      </View>
    );
  }

  const showTabs = isAdmin;
  const adminMember = members.find((m) => m.role === "admin");
  const adminLabel = adminMember
    ? adminMember.userId === deviceId
      ? "You (Admin)"
      : adminMember.displayName
    : "Admin";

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
        <Text style={[styles.headerTitle, { color: colors.foreground }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
          {community.name}
        </Text>
        {isAdmin && (
          <TouchableOpacity
            style={[styles.shareIconBtn, { borderColor: colors.border }]}
            onPress={handleShare}
          >
            <MaterialIcons name="share" size={20} color={colors.foreground} />
          </TouchableOpacity>
        )}
      </View>

      {/* Info strip */}
      <View style={[styles.infoStrip, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <InfoChip icon="label" label={community.type} colors={colors} />
        {community.cityArea ? <InfoChip icon="location-on" label={community.cityArea} colors={colors} /> : null}
        <InfoChip icon="people" label={`${members.length} member${members.length !== 1 ? "s" : ""}`} colors={colors} />
        <InfoChip icon="shield" label={`Admin: ${adminLabel}`} colors={colors} />
      </View>

      {/* Invite code strip */}
      {isAdmin && (
        <TouchableOpacity
          style={[styles.inviteStrip, { backgroundColor: colors.card, borderBottomColor: colors.border }]}
          onPress={() => setShowQR(!showQR)}
        >
          <MaterialIcons name="vpn-key" size={15} color={colors.mutedForeground} />
          <Text style={[styles.inviteStripCode, { color: colors.foreground }]}>{community.inviteCode}</Text>
          <Text style={[styles.inviteStripHint, { color: colors.mutedForeground }]}>Invite code</Text>
          <MaterialIcons name={showQR ? "keyboard-arrow-up" : "qr-code"} size={18} color={colors.mutedForeground} />
        </TouchableOpacity>
      )}

      {/* QR panel */}
      {isAdmin && showQR && (
        <View style={[styles.qrPanel, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <View style={styles.qrInner}>
            {Platform.OS !== "web" ? (
              <QRCode value={community.inviteCode} size={140} color="#FFFFFF" backgroundColor="#000000" />
            ) : (
              <View style={styles.qrWebBox}>
                <Text style={[styles.qrWebText, { color: colors.foreground }]}>{community.inviteCode}</Text>
              </View>
            )}
          </View>
          <Text style={[styles.qrHint, { color: colors.mutedForeground }]}>Scan this QR or share the 6-character code</Text>
          <TouchableOpacity style={[styles.shareMiniBtn, { backgroundColor: colors.primary }]} onPress={handleShare}>
            <MaterialIcons name="share" size={14} color="#fff" />
            <Text style={styles.shareMiniText}>Share Invite</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Pending badge */}
      {isAdmin && pending.length > 0 && activeTab === "Members" && (
        <TouchableOpacity
          style={[styles.pendingBanner, { backgroundColor: "#1A1200", borderColor: "#F59E0B" }]}
          onPress={() => setActiveTab("Pending")}
        >
          <MaterialIcons name="pending" size={15} color="#F59E0B" />
          <Text style={[styles.pendingBannerText, { color: "#F59E0B" }]} maxFontSizeMultiplier={1.1}>
            {pending.length} pending request{pending.length !== 1 ? "s" : ""} — tap to review
          </Text>
          <MaterialIcons name="chevron-right" size={16} color="#F59E0B" />
        </TouchableOpacity>
      )}

      {/* Tabs */}
      {showTabs && (
        <View style={[styles.tabBar, { borderBottomColor: colors.border }]}>
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tab, activeTab === tab && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]}
              onPress={() => setActiveTab(tab)}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: activeTab === tab ? colors.primary : colors.mutedForeground },
                ]}
                maxFontSizeMultiplier={1.1}
              >
                {tab}
                {tab === "Pending" && pending.length > 0 ? ` (${pending.length})` : ""}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.listContent,
          { paddingHorizontal: hPad, paddingBottom: Math.max(insets.bottom + 40, 56) },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Pending requests tab (admin only) */}
        {activeTab === "Pending" && isAdmin && (
          <>
            {pending.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialIcons name="hourglass-empty" size={36} color={colors.border} />
                <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No pending requests</Text>
              </View>
            ) : (
              pending.map((m) => (
                <MemberRow
                  key={m.userId}
                  member={m}
                  isOwnRow={m.userId === deviceId}
                  viewerIsAdmin={isAdmin}
                  isPendingRow
                  loading={actionLoading === m.userId}
                  onApprove={() => handleApprove(m)}
                  onReject={() => handleReject(m)}
                  colors={colors}
                />
              ))
            )}
          </>
        )}

        {/* Members tab */}
        {activeTab === "Members" && (
          <>
            {members.length === 0 ? (
              isApproved ? (
                <View style={styles.emptyState}>
                  <MaterialIcons name="groups" size={36} color={colors.border} />
                  <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No members yet</Text>
                </View>
              ) : (
                <View style={styles.pendingStateBox}>
                  <MaterialIcons name="hourglass-top" size={40} color={colors.border} />
                  <Text style={[styles.pendingStateTitle, { color: colors.foreground }]}>Request Pending</Text>
                  <Text style={[styles.pendingStateDesc, { color: colors.mutedForeground }]}>
                    Your join request is waiting for admin approval. You'll be able to see members once approved.
                  </Text>
                </View>
              )
            ) : (
              members.map((m) => (
                <MemberRow
                  key={m.userId}
                  member={m}
                  isOwnRow={m.userId === deviceId}
                  viewerIsAdmin={isAdmin}
                  isPendingRow={false}
                  loading={actionLoading === m.userId}
                  onRemove={() => handleRemove(m)}
                  onPromote={() => handlePromote(m)}
                  colors={colors}
                />
              ))
            )}
          </>
        )}

        {/* Bottom actions */}
        {isApproved && (
          <View style={styles.bottomActions}>
            {isAdmin ? (
              <TouchableOpacity
                style={[styles.dangerBtn, { borderColor: "#EF4444" }]}
                onPress={handleDelete}
              >
                <MaterialIcons name="delete-forever" size={18} color="#EF4444" />
                <Text style={[styles.dangerBtnText, { color: "#EF4444" }]} maxFontSizeMultiplier={1.1}>
                  Delete Community
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.dangerBtn, { borderColor: colors.border }]}
                onPress={handleLeave}
              >
                <MaterialIcons name="exit-to-app" size={18} color={colors.mutedForeground} />
                <Text style={[styles.dangerBtnText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
                  Leave Community
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function InfoChip({
  icon,
  label,
  colors,
}: {
  icon: React.ComponentProps<typeof MaterialIcons>["name"];
  label: string;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.infoChip}>
      <MaterialIcons name={icon} size={13} color={colors.mutedForeground} />
      <Text style={[styles.infoChipText, { color: colors.mutedForeground }]} numberOfLines={1} maxFontSizeMultiplier={1.0}>
        {label}
      </Text>
    </View>
  );
}

function MemberRow({
  member,
  isOwnRow,
  viewerIsAdmin,
  isPendingRow,
  loading,
  onApprove,
  onReject,
  onRemove,
  onPromote,
  colors,
}: {
  member: CommunityMember;
  isOwnRow: boolean;
  viewerIsAdmin: boolean;
  isPendingRow: boolean;
  loading: boolean;
  onApprove?: () => void;
  onReject?: () => void;
  onRemove?: () => void;
  onPromote?: () => void;
  colors: ReturnType<typeof useColors>;
}) {
  const isAdmin = member.role === "admin";
  const joinedDate = member.joinedAt
    ? new Date(member.joinedAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })
    : member.requestedAt
    ? new Date(member.requestedAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })
    : "";

  return (
    <View style={[styles.memberRow, { borderBottomColor: colors.border }]}>
      <View style={[styles.avatar, { backgroundColor: isAdmin ? "#0D2214" : colors.card }]}>
        <MaterialIcons
          name={isAdmin ? "shield" : "person"}
          size={18}
          color={isAdmin ? "#22C55E" : colors.mutedForeground}
        />
      </View>
      <View style={styles.memberInfo}>
        <View style={styles.memberNameRow}>
          <Text style={[styles.memberName, { color: colors.foreground }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
            {member.displayName}
            {isOwnRow ? " (You)" : ""}
          </Text>
          {isAdmin && (
            <View style={[styles.rolePill, { backgroundColor: "#0D2214", borderColor: "#22C55E" }]}>
              <Text style={styles.rolePillAdmin}>Admin</Text>
            </View>
          )}
        </View>
        <Text style={[styles.memberDate, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
          {isPendingRow ? `Requested ${joinedDate}` : `Joined ${joinedDate}`}
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : isPendingRow && viewerIsAdmin ? (
        <View style={styles.pendingActions}>
          <TouchableOpacity
            style={[styles.approveBtn, { backgroundColor: "#052e16", borderColor: "#22C55E" }]}
            onPress={onApprove}
          >
            <Text style={[styles.approveBtnText, { color: "#22C55E" }]}>Approve</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.rejectBtn, { borderColor: colors.border }]}
            onPress={onReject}
          >
            <Text style={[styles.rejectBtnText, { color: colors.mutedForeground }]}>Reject</Text>
          </TouchableOpacity>
        </View>
      ) : viewerIsAdmin && !isOwnRow ? (
        <View style={styles.memberActions}>
          {!isAdmin && (
            <TouchableOpacity
              onPress={onPromote}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.memberActionIcon}
            >
              <MaterialIcons name="shield" size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
          )}
          {!isAdmin && (
            <TouchableOpacity
              onPress={onRemove}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.memberActionIcon}
            >
              <MaterialIcons name="person-remove" size={18} color="#EF4444" />
            </TouchableOpacity>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  notFound: { fontSize: 15, fontFamily: "Inter_400Regular" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 17, fontFamily: "Inter_600SemiBold" },
  shareIconBtn: { padding: 8, borderRadius: 8, borderWidth: 1 },
  infoStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    padding: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  infoChip: { flexDirection: "row", alignItems: "center", gap: 4 },
  infoChipText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  inviteStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  inviteStripCode: { fontSize: 15, fontFamily: "Inter_700Bold", letterSpacing: 2 },
  inviteStripHint: { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular" },
  qrPanel: { alignItems: "center", gap: 10, padding: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  qrInner: { padding: 12, borderRadius: 8, backgroundColor: "#000" },
  qrHint: { fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center" },
  qrWebBox: { width: 140, height: 140, alignItems: "center", justifyContent: "center" },
  qrWebText: { fontSize: 24, fontFamily: "Inter_700Bold", letterSpacing: 4 },
  shareMiniBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  shareMiniText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#fff" },
  pendingBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    marginHorizontal: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  pendingBannerText: { flex: 1, fontSize: 13, fontFamily: "Inter_500Medium" },
  tabBar: {
    flexDirection: "row",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tab: { flex: 1, alignItems: "center", paddingVertical: 12 },
  tabText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  scroll: { flex: 1 },
  listContent: { paddingTop: 8, gap: 0 },
  emptyState: { alignItems: "center", gap: 10, paddingVertical: 48 },
  emptyTitle: { fontSize: 15, fontFamily: "Inter_500Medium" },
  pendingStateBox: { alignItems: "center", gap: 12, paddingVertical: 48, paddingHorizontal: 20 },
  pendingStateTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold" },
  pendingStateDesc: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  memberInfo: { flex: 1, gap: 3 },
  memberNameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  memberName: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  rolePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20, borderWidth: 1 },
  rolePillAdmin: { fontSize: 10, fontFamily: "Inter_500Medium", color: "#22C55E" },
  memberDate: { fontSize: 11, fontFamily: "Inter_400Regular" },
  pendingActions: { flexDirection: "row", gap: 6 },
  approveBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  approveBtnText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  rejectBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  rejectBtnText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  memberActions: { flexDirection: "row", gap: 4 },
  memberActionIcon: { padding: 6 },
  bottomActions: { marginTop: 20, marginBottom: 8 },
  dangerBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  dangerBtnText: { fontSize: 14, fontFamily: "Inter_500Medium" },
});
