import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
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
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";
import {
  captureProfileImage,
  pickAndCompressProfileImage,
  saveProfile,
  USER_TYPE_COLORS,
  USER_TYPE_ICONS,
  USER_TYPES,
  type UserType,
} from "@/services/profileService";
import { getCityArea } from "@/services/locationService";

export const SETUP_DONE_KEY = "@resq_profile_setup_done";

export default function ProfileSetupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const { refreshProfile } = useApp();

  const hPad = Math.max(20, Math.round(screenW * 0.06));

  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [mobileVisible, setMobileVisible] = useState(false);
  const [userType, setUserType] = useState<UserType>("Volunteer");
  const [profilePicUri, setProfilePicUri] = useState<string | null>(null);
  const [locationText, setLocationText] = useState("");
  const [fetchingLoc, setFetchingLoc] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);

  useEffect(() => {
    void autoFetchLocation();
  }, []);

  const autoFetchLocation = async () => {
    setFetchingLoc(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const area = await getCityArea(loc.coords.latitude, loc.coords.longitude);
        if (area) setLocationText(area);
      }
    } catch {}
    setFetchingLoc(false);
  };

  const handlePhotoPress = useCallback(() => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ["Cancel", "Take Photo", "Choose from Library"], cancelButtonIndex: 0 },
        async (i) => {
          if (i === 1) { const r = await captureProfileImage(); if (r) setProfilePicUri(r.uri); }
          else if (i === 2) { const r = await pickAndCompressProfileImage(); if (r) setProfilePicUri(r.uri); }
        },
      );
    } else {
      setShowPhotoModal(true);
    }
  }, []);

  const handleContinue = useCallback(async () => {
    if (!fullName.trim()) {
      Alert.alert("Name required", "Please enter your full name to continue.");
      return;
    }
    setSaving(true);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await saveProfile({
      fullName: fullName.trim(),
      mobileNumber: mobileNumber.trim(),
      mobileVisible,
      userType,
      profilePicUri,
      profilePicThumbUri: profilePicUri,
      locationText: locationText.trim(),
    });
    await AsyncStorage.setItem(SETUP_DONE_KEY, "1");
    await refreshProfile();
    setSaving(false);
    router.replace("/");
  }, [fullName, mobileNumber, mobileVisible, userType, profilePicUri, locationText, refreshProfile]);

  const canContinue = fullName.trim().length > 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <Modal visible={showPhotoModal} transparent animationType="fade" onRequestClose={() => setShowPhotoModal(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowPhotoModal(false)}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Profile Photo</Text>
            <TouchableOpacity style={[styles.modalItem, { borderBottomColor: colors.border }]} onPress={async () => { setShowPhotoModal(false); const r = await captureProfileImage(); if (r) setProfilePicUri(r.uri); }}>
              <MaterialIcons name="camera-alt" size={20} color={colors.foreground} />
              <Text style={[styles.modalItemText, { color: colors.foreground }]}>Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalItem} onPress={async () => { setShowPhotoModal(false); const r = await pickAndCompressProfileImage(); if (r) setProfilePicUri(r.uri); }}>
              <MaterialIcons name="photo-library" size={20} color={colors.foreground} />
              <Text style={[styles.modalItemText, { color: colors.foreground }]}>Choose from Library</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingHorizontal: hPad, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 40 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <View style={[styles.logoBadge, { backgroundColor: "#3D0000" }]}>
              <MaterialIcons name="warning" size={26} color="#FF2D2D" />
            </View>
            <Text style={[styles.appName, { color: colors.foreground }]}>ResQ</Text>
            <Text style={[styles.setupTitle, { color: colors.foreground }]}>Create your profile</Text>
            <Text style={[styles.setupSub, { color: colors.mutedForeground }]}>
              Your info helps responders identify you. You can change it anytime.
            </Text>
          </View>

          <TouchableOpacity style={styles.avatarSection} onPress={handlePhotoPress} activeOpacity={0.8}>
            <View style={[styles.avatarWrap, { borderColor: USER_TYPE_COLORS[userType] }]}>
              {profilePicUri ? (
                <Image source={{ uri: profilePicUri }} style={styles.avatarImg} />
              ) : (
                <View style={[styles.avatarPlaceholder, { backgroundColor: colors.card }]}>
                  <MaterialIcons name="person" size={38} color={colors.mutedForeground} />
                </View>
              )}
              <View style={[styles.avatarEditBadge, { backgroundColor: colors.primary }]}>
                <MaterialIcons name="camera-alt" size={12} color="#fff" />
              </View>
            </View>
            <Text style={[styles.avatarHint, { color: colors.mutedForeground }]}>Add photo (optional)</Text>
          </TouchableOpacity>

          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.mutedForeground }]}>FULL NAME *</Text>
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: fullName.trim() ? colors.primary : colors.border, backgroundColor: colors.card }]}
              placeholder="Your full name"
              placeholderTextColor={colors.mutedForeground}
              value={fullName}
              onChangeText={setFullName}
              maxLength={60}
              autoCapitalize="words"
              returnKeyType="next"
              autoFocus
            />
          </View>

          <View style={styles.section}>
            <Text style={[styles.label, { color: colors.mutedForeground }]}>HELPER TYPE *</Text>
            <View style={styles.badgeGrid}>
              {USER_TYPES.map((t) => {
                const sel = userType === t;
                const bc = USER_TYPE_COLORS[t];
                return (
                  <TouchableOpacity
                    key={t}
                    style={[styles.badge, { backgroundColor: sel ? bc + "22" : colors.card, borderColor: sel ? bc : colors.border }]}
                    onPress={() => setUserType(t)}
                    activeOpacity={0.75}
                  >
                    <MaterialIcons name={USER_TYPE_ICONS[t] as React.ComponentProps<typeof MaterialIcons>["name"]} size={15} color={sel ? bc : colors.mutedForeground} />
                    <Text style={[styles.badgeText, { color: sel ? bc : colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>{t}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>MOBILE NUMBER</Text>
              <TouchableOpacity
                style={[styles.visToggle, { backgroundColor: mobileVisible ? "#0D1A2E" : colors.card, borderColor: mobileVisible ? "#3B82F6" : colors.border }]}
                onPress={() => setMobileVisible(v => !v)}
              >
                <MaterialIcons name={mobileVisible ? "visibility" : "visibility-off"} size={12} color={mobileVisible ? "#3B82F6" : colors.mutedForeground} />
                <Text style={[styles.visToggleText, { color: mobileVisible ? "#3B82F6" : colors.mutedForeground }]}>
                  {mobileVisible ? "Public" : "Group members only"}
                </Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
              placeholder="+91 98765 43210"
              placeholderTextColor={colors.mutedForeground}
              value={mobileNumber}
              onChangeText={setMobileNumber}
              keyboardType="phone-pad"
              maxLength={20}
              returnKeyType="done"
            />
            <Text style={[styles.fieldHint, { color: colors.mutedForeground }]}>
              {mobileVisible ? "Visible to public volunteers." : "Default: visible only to approved community members."}
            </Text>
          </View>

          <View style={styles.section}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>YOUR AREA</Text>
              <TouchableOpacity
                style={[styles.gpsBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={autoFetchLocation}
                disabled={fetchingLoc}
              >
                <MaterialIcons name="my-location" size={12} color={colors.primary} />
                <Text style={[styles.gpsBtnText, { color: colors.primary }]}>{fetchingLoc ? "Fetching…" : "Auto-detect"}</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
              placeholder="e.g. Sector 18, Noida"
              placeholderTextColor={colors.mutedForeground}
              value={locationText}
              onChangeText={setLocationText}
              maxLength={80}
              returnKeyType="done"
            />
          </View>

          <TouchableOpacity
            style={[styles.continueBtn, { backgroundColor: canContinue ? colors.primary : colors.card, borderColor: canContinue ? colors.primary : colors.border }]}
            onPress={handleContinue}
            disabled={saving || !canContinue}
            activeOpacity={0.85}
          >
            <Text style={[styles.continueBtnText, { color: canContinue ? "#fff" : colors.mutedForeground }]}>
              {saving ? "Saving…" : "Let's Go →"}
            </Text>
          </TouchableOpacity>

          <Text style={[styles.skipNote, { color: colors.mutedForeground }]}>You can edit your profile anytime from the menu</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { gap: 22 },
  header: { alignItems: "center", gap: 10, paddingBottom: 6 },
  logoBadge: { width: 56, height: 56, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  appName: { fontSize: 28, fontFamily: "Inter_700Bold", letterSpacing: 2 },
  setupTitle: { fontSize: 20, fontFamily: "Inter_600SemiBold", marginTop: 4 },
  setupSub: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20, marginHorizontal: 8 },
  avatarSection: { alignItems: "center", gap: 8 },
  avatarWrap: { width: 88, height: 88, borderRadius: 44, borderWidth: 2.5, overflow: "visible", position: "relative" },
  avatarImg: { width: 84, height: 84, borderRadius: 42 },
  avatarPlaceholder: { width: 84, height: 84, borderRadius: 42, alignItems: "center", justifyContent: "center" },
  avatarEditBadge: { position: "absolute", bottom: 0, right: 0, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  avatarHint: { fontSize: 12, fontFamily: "Inter_400Regular" },
  section: { gap: 10 },
  label: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 1.4 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, fontFamily: "Inter_400Regular", minHeight: 50 },
  fieldHint: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },
  badgeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5 },
  badgeText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  visToggle: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, borderWidth: 1 },
  visToggleText: { fontSize: 11, fontFamily: "Inter_500Medium" },
  gpsBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, borderWidth: 1 },
  gpsBtnText: { fontSize: 11, fontFamily: "Inter_500Medium" },
  continueBtn: { borderRadius: 14, borderWidth: 1, paddingVertical: 17, alignItems: "center", marginTop: 8 },
  continueBtnText: { fontSize: 17, fontFamily: "Inter_700Bold" },
  skipNote: { fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalCard: { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, paddingTop: 16, paddingBottom: 32 },
  modalTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", textAlign: "center", paddingBottom: 12, paddingHorizontal: 20 },
  modalItem: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  modalItemText: { fontSize: 15, fontFamily: "Inter_500Medium" },
});
