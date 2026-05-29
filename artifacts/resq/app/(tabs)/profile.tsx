import * as Haptics from "expo-haptics";
import { Tabs, router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActionSheetIOS,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";
import {
  captureProfileImage,
  getDisplayName,
  hasCompletedProfile,
  pickAndCompressProfileImage,
  saveProfile,
  USER_TYPE_COLORS,
  USER_TYPE_ICONS,
  USER_TYPES,
  type UserType,
} from "@/services/profileService";
import {
  getCityArea,
  getBalancedLocation,
} from "@/services/locationService";

const TAB_BAR_HEIGHT_WEB = 84;

function HelperBadge({ type, selected, onPress }: { type: UserType; selected: boolean; onPress: () => void }) {
  const colors = useColors();
  const badgeColor = USER_TYPE_COLORS[type];
  return (
    <TouchableOpacity
      style={[
        badgeStyles.badge,
        {
          backgroundColor: selected ? badgeColor + "22" : colors.card,
          borderColor: selected ? badgeColor : colors.border,
        },
      ]}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <MaterialIcons
        name={USER_TYPE_ICONS[type] as React.ComponentProps<typeof MaterialIcons>["name"]}
        size={16}
        color={selected ? badgeColor : colors.mutedForeground}
      />
      <Text
        style={[badgeStyles.badgeText, { color: selected ? badgeColor : colors.mutedForeground }]}
        maxFontSizeMultiplier={1.1}
      >
        {type}
      </Text>
    </TouchableOpacity>
  );
}

const badgeStyles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  badgeText: { fontSize: 13, fontFamily: "Inter_500Medium" },
});

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { userProfile, refreshProfile } = useApp();
  const bottomPad = Platform.OS === "web" ? TAB_BAR_HEIGHT_WEB : insets.bottom;

  const [fullName, setFullName] = useState(userProfile.fullName);
  const [mobileNumber, setMobileNumber] = useState(userProfile.mobileNumber);
  const [mobileVisible, setMobileVisible] = useState(userProfile.mobileVisible);
  const [userType, setUserType] = useState<UserType>(userProfile.userType);
  const [profilePicUri, setProfilePicUri] = useState<string | null>(userProfile.profilePicUri);
  const [locationText, setLocationText] = useState(userProfile.locationText);
  const [saving, setSaving] = useState(false);
  const [fetchingLoc, setFetchingLoc] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);

  const saveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setFullName(userProfile.fullName);
    setMobileNumber(userProfile.mobileNumber);
    setMobileVisible(userProfile.mobileVisible);
    setUserType(userProfile.userType);
    setProfilePicUri(userProfile.profilePicUri);
    setLocationText(userProfile.locationText);
  }, [userProfile]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await saveProfile({
      fullName: fullName.trim(),
      mobileNumber: mobileNumber.trim(),
      mobileVisible,
      userType,
      profilePicUri,
      profilePicThumbUri: profilePicUri,
      locationText: locationText.trim(),
    });
    await refreshProfile();
    setSaving(false);
    setSaved(true);
    if (saveTimeout.current) clearTimeout(saveTimeout.current);
    saveTimeout.current = setTimeout(() => setSaved(false), 2500);
  }, [fullName, mobileNumber, mobileVisible, userType, profilePicUri, locationText, refreshProfile]);

  const handleFetchLocation = useCallback(async () => {
    setFetchingLoc(true);
    const loc = await getBalancedLocation();
    if (loc) {
      const area = await getCityArea(loc.lat, loc.lng);
      setLocationText(area || `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`);
    } else {
      Alert.alert("Location unavailable", "Could not fetch GPS. Please enter your area manually.");
    }
    setFetchingLoc(false);
  }, []);

  const handlePhotoPress = useCallback(() => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Cancel", "Take Photo", "Choose from Library"],
          cancelButtonIndex: 0,
        },
        async (i) => {
          if (i === 1) {
            const r = await captureProfileImage();
            if (r) setProfilePicUri(r.uri);
          } else if (i === 2) {
            const r = await pickAndCompressProfileImage();
            if (r) setProfilePicUri(r.uri);
          }
        },
      );
    } else {
      setShowPhotoModal(true);
    }
  }, []);

  const isComplete = hasCompletedProfile({ ...userProfile, fullName, userType });

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <Tabs.Screen
        options={{
          title: "Profile",
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.foreground,
          headerShadowVisible: false,
          headerRight: () => (
            <TouchableOpacity
              style={styles.saveBtn}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={[styles.saveBtnText, { color: saved ? "#22C55E" : colors.primary }]}>
                {saving ? "Saving..." : saved ? "Saved ✓" : "Save"}
              </Text>
            </TouchableOpacity>
          ),
        }}
      />

      <Modal
        visible={showPhotoModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPhotoModal(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowPhotoModal(false)}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Profile Photo</Text>
            <TouchableOpacity
              style={[styles.modalItem, { borderBottomColor: colors.border }]}
              onPress={async () => {
                setShowPhotoModal(false);
                const r = await captureProfileImage();
                if (r) setProfilePicUri(r.uri);
              }}
            >
              <MaterialIcons name="camera-alt" size={20} color={colors.foreground} />
              <Text style={[styles.modalItemText, { color: colors.foreground }]}>Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalItem}
              onPress={async () => {
                setShowPhotoModal(false);
                const r = await pickAndCompressProfileImage();
                if (r) setProfilePicUri(r.uri);
              }}
            >
              <MaterialIcons name="photo-library" size={20} color={colors.foreground} />
              <Text style={[styles.modalItemText, { color: colors.foreground }]}>Choose from Library</Text>
            </TouchableOpacity>
            {profilePicUri && (
              <TouchableOpacity
                style={[styles.modalItem, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
                onPress={() => {
                  setShowPhotoModal(false);
                  setProfilePicUri(null);
                }}
              >
                <MaterialIcons name="delete" size={20} color="#EF4444" />
                <Text style={[styles.modalItemText, { color: "#EF4444" }]}>Remove Photo</Text>
              </TouchableOpacity>
            )}
          </View>
        </Pressable>
      </Modal>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(bottomPad + 32, 48) },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {!isComplete && (
            <View style={[styles.setupBanner, { backgroundColor: "#1A2A0A", borderColor: "#22C55E" }]}>
              <MaterialIcons name="info-outline" size={15} color="#22C55E" />
              <Text style={[styles.setupBannerText, { color: "#22C55E" }]}>
                Complete your profile so responders and community members can identify you.
              </Text>
            </View>
          )}

          <TouchableOpacity style={styles.avatarSection} onPress={handlePhotoPress} activeOpacity={0.8}>
            <View style={[styles.avatarWrap, { borderColor: USER_TYPE_COLORS[userType] }]}>
              {profilePicUri ? (
                <Image source={{ uri: profilePicUri }} style={styles.avatarImg} />
              ) : (
                <View style={[styles.avatarPlaceholder, { backgroundColor: colors.card }]}>
                  <MaterialIcons name="person" size={40} color={colors.mutedForeground} />
                </View>
              )}
              <View style={[styles.avatarEditBadge, { backgroundColor: colors.primary }]}>
                <MaterialIcons name="camera-alt" size={12} color="#fff" />
              </View>
            </View>
            <Text style={[styles.avatarHint, { color: colors.mutedForeground }]}>
              {profilePicUri ? "Tap to change photo" : "Tap to add photo"}
            </Text>
          </TouchableOpacity>

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>FULL NAME</Text>
            <TextInput
              style={[styles.input, {
                color: colors.foreground,
                borderColor: fullName.trim() ? colors.primary : colors.border,
                backgroundColor: colors.card,
              }]}
              placeholder="Your full name"
              placeholderTextColor={colors.mutedForeground}
              value={fullName}
              onChangeText={setFullName}
              maxLength={60}
              returnKeyType="next"
              autoCapitalize="words"
            />
          </View>

          <View style={styles.section}>
            <View style={styles.sectionLabelRow}>
              <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>MOBILE NUMBER</Text>
              <TouchableOpacity
                style={[styles.privacyToggle, {
                  backgroundColor: mobileVisible ? "#0D1A2E" : colors.card,
                  borderColor: mobileVisible ? "#3B82F6" : colors.border,
                }]}
                onPress={() => setMobileVisible((v) => !v)}
              >
                <MaterialIcons
                  name={mobileVisible ? "visibility" : "visibility-off"}
                  size={13}
                  color={mobileVisible ? "#3B82F6" : colors.mutedForeground}
                />
                <Text style={[styles.privacyToggleText, { color: mobileVisible ? "#3B82F6" : colors.mutedForeground }]}>
                  {mobileVisible ? "Visible to community" : "Private"}
                </Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.input, {
                color: colors.foreground,
                borderColor: colors.border,
                backgroundColor: colors.card,
              }]}
              placeholder="+91 98765 43210"
              placeholderTextColor={colors.mutedForeground}
              value={mobileNumber}
              onChangeText={setMobileNumber}
              keyboardType="phone-pad"
              maxLength={20}
              returnKeyType="next"
            />
            <Text style={[styles.fieldHint, { color: colors.mutedForeground }]}>
              {mobileVisible
                ? "Visible only to approved community members. Not public."
                : "Hidden from everyone including nearby volunteers."}
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>HELPER TYPE</Text>
            <View style={styles.badgeGrid}>
              {USER_TYPES.map((t) => (
                <HelperBadge
                  key={t}
                  type={t}
                  selected={userType === t}
                  onPress={() => setUserType(t)}
                />
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionLabelRow}>
              <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>YOUR AREA</Text>
              <TouchableOpacity
                style={[styles.gpsBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={handleFetchLocation}
                disabled={fetchingLoc}
              >
                <MaterialIcons name="my-location" size={13} color={colors.primary} />
                <Text style={[styles.gpsBtnText, { color: colors.primary }]}>
                  {fetchingLoc ? "Fetching..." : "Auto-detect"}
                </Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.input, {
                color: colors.foreground,
                borderColor: colors.border,
                backgroundColor: colors.card,
              }]}
              placeholder="e.g. Sector 18, Noida, UP"
              placeholderTextColor={colors.mutedForeground}
              value={locationText}
              onChangeText={setLocationText}
              maxLength={80}
              returnKeyType="done"
            />
          </View>

          <View style={[styles.historyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TouchableOpacity
              style={styles.historyRow}
              onPress={() => router.push("/emergency-history")}
              activeOpacity={0.75}
            >
              <MaterialIcons name="history" size={18} color={colors.mutedForeground} />
              <Text style={[styles.historyText, { color: colors.foreground }]}>Emergency History</Text>
              <MaterialIcons name="chevron-right" size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
            <View style={[styles.historyDivider, { backgroundColor: colors.border }]} />
            <TouchableOpacity
              style={styles.historyRow}
              onPress={() => router.push("/communities")}
              activeOpacity={0.75}
            >
              <MaterialIcons name="groups" size={18} color={colors.mutedForeground} />
              <Text style={[styles.historyText, { color: colors.foreground }]}>My Communities</Text>
              <MaterialIcons name="chevron-right" size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.saveFullBtn, { backgroundColor: colors.primary }]}
            onPress={handleSave}
            disabled={saving}
          >
            <Text style={styles.saveFullBtnText}>
              {saving ? "Saving..." : saved ? "Profile Saved ✓" : "Save Profile"}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  saveBtn: { paddingHorizontal: 16, paddingVertical: 8 },
  saveBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  content: { paddingHorizontal: 16, paddingTop: 16, gap: 20 },
  setupBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  setupBannerText: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 20 },
  avatarSection: { alignItems: "center", gap: 8, paddingVertical: 8 },
  avatarWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2.5,
    overflow: "visible",
    position: "relative",
  },
  avatarImg: { width: 92, height: 92, borderRadius: 46 },
  avatarPlaceholder: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarEditBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarHint: { fontSize: 12, fontFamily: "Inter_400Regular" },
  section: { gap: 10 },
  sectionLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 1.4 },
  sectionLabelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    minHeight: 50,
  },
  fieldHint: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },
  privacyToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  privacyToggleText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  badgeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gpsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  gpsBtnText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  historyCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
  },
  historyText: { flex: 1, fontSize: 14, fontFamily: "Inter_500Medium" },
  historyDivider: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },
  saveFullBtn: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 4,
  },
  saveFullBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#fff" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    paddingTop: 16,
    paddingBottom: 32,
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
    paddingBottom: 12,
    paddingHorizontal: 20,
  },
  modalItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalItemText: { fontSize: 15, fontFamily: "Inter_500Medium" },
});
