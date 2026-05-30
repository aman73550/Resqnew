import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { Tabs, router } from "expo-router";
import { Feather, MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp, type EmergencyEvent } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";
import {
  cancelEmergencyEvent,
  createEmergencyEvent,
  updateEmergencyDescription,
} from "@/services/emergencyService";
import {
  canTriggerSOS,
  recordSOSCancel,
  recordSOSTrigger,
  COOLDOWN_DURATION_MS,
} from "@/services/trustService";
import { getDeviceId } from "@/services/deviceService";
import {
  getUserCommunities,
  sendCommunityAlerts,
  type UserCommunity,
} from "@/services/communityService";
import {
  getHighAccuracyLocation,
  reverseGeocode,
} from "@/services/locationService";
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from "@/services/notificationService";
import {
  startVolunteerListener,
  type NearbyEmergency,
} from "@/services/volunteerService";
import { USER_TYPE_COLORS, USER_TYPE_ICONS } from "@/services/profileService";
import { SETUP_DONE_KEY } from "@/app/profile-setup";
import { T, type Translations } from "@/i18n/translations";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const HOLD_DURATION = 3000;
const CANCEL_WINDOW_SECS = 5;

type SOSState = "loading" | "idle" | "holding" | "triggered" | "blocked";

const VOICE_QUESTIONS = [
  {
    id: "real",
    text: "Kya sach me emergency hua hai?",
    sub: "Was this a real emergency?",
    options: [
      { label: "Yes, real emergency", value: "yes" },
      { label: "It was a mistake", value: "mistake" },
    ],
  },
  {
    id: "type",
    text: "Emergency kis type ki hai?",
    sub: "Type of emergency?",
    options: [
      { label: "Road Accident", value: "road_accident" },
      { label: "Medical", value: "medical" },
      { label: "Fire", value: "fire" },
      { label: "Other", value: "other" },
    ],
  },
  {
    id: "injured",
    text: "Kitne log injured dikh rahe hain?",
    sub: "People visually injured?",
    options: [
      { label: "Unsure", value: "unsure" },
      { label: "1–2 people", value: "1-2" },
      { label: "3+ people", value: "3+" },
    ],
  },
] as const;

function buildDescription(
  real: string,
  type: string,
  injured: string,
  reporterName: string,
  reporterType: string,
  locationText: string,
): { desc: string; typeName: string } {
  if (real === "mistake") {
    return { desc: "Alert triggered by mistake. Please disregard.", typeName: "Unknown" };
  }
  const typeNames: Record<string, string> = {
    road_accident: "Road Accident",
    medical: "Medical Emergency",
    fire: "Fire Emergency",
    other: "Emergency",
  };
  const typeName = typeNames[type] ?? "Emergency";
  const locPart = locationText ? `near ${locationText}` : "nearby";
  const helperTag = reporterType && reporterType !== "Volunteer" && reporterType !== "Other"
    ? ` (${reporterType})` : "";
  const who = reporterName ? `Reported by ${reporterName}${helperTag}.` : "";
  const injuredStr = injured === "1-2"
    ? " 1–2 people may be injured."
    : injured === "3+" ? " 3 or more people may be injured." : "";
  return {
    desc: `${typeName} reported ${locPart}. ${who}${injuredStr} Tap to view live location.`.trim(),
    typeName,
  };
}

export default function EmergencyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const {
    refreshHistory, userProfile, userCommunityIds,
    isVolunteerActive, setVolunteerActive,
    pendingAlert, setPendingAlert,
    language,
  } = useApp();
  const t = T[language];

  const svgSize = useMemo(
    () => Math.min(Math.round(screenW * 0.78), Math.round(screenH * 0.42), 340),
    [screenW, screenH],
  );
  const strokeW = useMemo(() => Math.max(12, Math.round(svgSize * 0.046)), [svgSize]);
  const circleR = useMemo(() => svgSize / 2 - strokeW - 4, [svgSize, strokeW]);
  const circumference = useMemo(() => 2 * Math.PI * circleR, [circleR]);
  const innerSize = useMemo(() => Math.round(svgSize * 0.72), [svgSize]);
  const sosTextSize = useMemo(() => Math.round(svgSize * 0.18), [svgSize]);

  const bottomNavH = Platform.OS === "web" ? 84 : insets.bottom;

  const [sosState, setSosState] = useState<SOSState>("loading");
  const [blockMessage, setBlockMessage] = useState<string | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [currentEvent, setCurrentEvent] = useState<EmergencyEvent | null>(null);
  const [cancelTimeLeft, setCancelTimeLeft] = useState(CANCEL_WINDOW_SECS);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [networkWarning, setNetworkWarning] = useState(false);
  const [voiceStep, setVoiceStep] = useState(0);
  const [showVoiceVerify, setShowVoiceVerify] = useState(false);
  const [voiceAnswers, setVoiceAnswers] = useState<Record<string, string>>({});
  const [deviceId, setDeviceId] = useState("");
  const [myCommunities, setMyCommunities] = useState<UserCommunity[]>([]);
  const [selectedCommunityIds, setSelectedCommunityIds] = useState<Set<string>>(new Set());
  const [communityAlertSent, setCommunityAlertSent] = useState(false);
  const [communityAlertSending, setCommunityAlertSending] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [volToggleLoading, setVolToggleLoading] = useState(false);

  const progress = useSharedValue(0);
  const buttonScale = useSharedValue(1);
  const glowOpacity = useSharedValue(0);
  const circumShared = useSharedValue(circumference);

  useEffect(() => { circumShared.value = circumference; }, [circumference, circumShared]);

  const cancelTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cooldownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentEventRef = useRef<EmergencyEvent | null>(null);
  const listenerUnsubRef = useRef<(() => void) | null>(null);

  useEffect(() => { currentEventRef.current = currentEvent; }, [currentEvent]);

  useEffect(() => {
    void checkOnboarding();
    void initState();
  }, []);

  const checkOnboarding = async () => {
    try {
      const done = await AsyncStorage.getItem(SETUP_DONE_KEY);
      if (!done) router.replace("/profile-setup");
    } catch {}
  };

  const initState = async () => {
    const [result, id] = await Promise.all([canTriggerSOS(), getDeviceId()]);
    setDeviceId(id);
    if (!result.allowed) {
      if (result.cooldownUntil) {
        setCooldownUntil(result.cooldownUntil);
        startCooldownTick(result.cooldownUntil);
      }
      setBlockMessage(result.reason ?? null);
      setSosState(result.cooldownUntil ? "idle" : "blocked");
    } else {
      setSosState("idle");
    }
  };

  const fetchCurrentLocation = useCallback(async (): Promise<{ lat: number; lng: number } | null> => {
    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      return { lat: loc.coords.latitude, lng: loc.coords.longitude };
    } catch { return null; }
  }, []);

  useEffect(() => {
    if (!deviceId) return;
    if (isVolunteerActive) {
      listenerUnsubRef.current?.();
      void fetchCurrentLocation().then((loc) => {
        if (!loc) return;
        listenerUnsubRef.current = startVolunteerListener(
          loc.lat, loc.lng, deviceId, userCommunityIds,
          (alert) => setPendingAlert(alert), userProfile,
        );
      });
    } else {
      listenerUnsubRef.current?.();
      listenerUnsubRef.current = null;
    }
    return () => { listenerUnsubRef.current?.(); };
  }, [isVolunteerActive, deviceId, userCommunityIds]);

  const handleToggleVolunteer = useCallback(async () => {
    const next = !isVolunteerActive;
    setVolToggleLoading(true);
    if (next) {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setVolToggleLoading(false);
        return;
      }
      await requestNotificationPermission();
    } else {
      listenerUnsubRef.current?.();
      listenerUnsubRef.current = null;
    }
    if (Platform.OS !== "web") {
      void Haptics.impactAsync(next ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
    }
    await setVolunteerActive(next);
    setVolToggleLoading(false);
  }, [isVolunteerActive, setVolunteerActive]);

  const startCooldownTick = useCallback((until: number) => {
    if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current);
    cooldownTimerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setCooldownRemaining(remaining);
      if (remaining === 0) {
        if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current);
        setCooldownUntil(0); setBlockMessage(null); setSosState("idle");
      }
    }, 500);
  }, []);

  const glowPulse = useCallback(() => {
    glowOpacity.value = withRepeat(
      withSequence(withTiming(0.4, { duration: 900 }), withTiming(0.1, { duration: 900 })),
      -1, true,
    );
  }, [glowOpacity]);

  const glowOff = useCallback(() => {
    cancelAnimation(glowOpacity);
    glowOpacity.value = withTiming(0, { duration: 300 });
  }, [glowOpacity]);

  const animatedCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: circumShared.value * (1 - progress.value),
  }));
  const buttonAnimStyle = useAnimatedStyle(() => ({ transform: [{ scale: buttonScale.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glowOpacity.value }));

  const resetCommunityState = useCallback(() => {
    setMyCommunities([]); setSelectedCommunityIds(new Set());
    setCommunityAlertSent(false); setCommunityAlertSending(false);
  }, []);

  const doSendCommunityAlerts = useCallback(async (
    event: EmergencyEvent, selectedIds: Set<string>,
  ) => {
    if (selectedIds.size === 0) return;
    setCommunityAlertSending(true);
    await sendCommunityAlerts(
      event.id, Array.from(selectedIds), deviceId,
      event.latitude ?? 0, event.longitude ?? 0,
      event.description, event.type, event.timestamp,
      {
        reporterName: userProfile.fullName || undefined,
        reporterType: userProfile.userType || undefined,
        reporterThumbUri: userProfile.profilePicThumbUri ?? null,
      },
    );
    setCommunityAlertSending(false);
    setCommunityAlertSent(true);
  }, [deviceId, userProfile]);

  const triggerEmergency = useCallback(async () => {
    buttonScale.value = withSpring(1);
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setGpsError(null); setNetworkWarning(false); resetCommunityState();

    let lat: number | null = null;
    let lng: number | null = null;
    let accuracy: number | null = null;
    let locationText = "Location unavailable";
    let geocodedArea = "";

    const locResult = await getHighAccuracyLocation();
    if (locResult) {
      lat = locResult.lat; lng = locResult.lng; accuracy = locResult.accuracy;
      locationText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      geocodedArea = await reverseGeocode(lat, lng);
    } else {
      setGpsError("GPS unavailable. Alert sent without exact coordinates.");
    }

    const profile = userProfile;
    const helperTag = profile.userType && profile.userType !== "Volunteer" && profile.userType !== "Other"
      ? ` (${profile.userType})` : "";
    const who = profile.fullName ? `Reported by ${profile.fullName}${helperTag}.` : "";
    const locPart = geocodedArea ? `near ${geocodedArea}` : "nearby";
    const initialDesc = `Emergency alert reported ${locPart}. ${who} Someone may need urgent help.`.trim();

    const event: EmergencyEvent = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 9),
      timestamp: Date.now(),
      latitude: lat, longitude: lng,
      locationText: geocodedArea || locationText,
      status: "sent", type: "Unknown", description: initialDesc,
    };

    const { savedToCloud } = await createEmergencyEvent(event, deviceId, {
      reporterName: profile.fullName || undefined,
      reporterType: profile.userType || undefined,
      reporterThumbUri: profile.profilePicThumbUri ?? null,
      communityIds: userCommunityIds,
    });
    if (!savedToCloud && process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID) setNetworkWarning(true);

    await recordSOSTrigger();
    void refreshHistory();
    setCurrentEvent(event);
    setSosState("triggered");
    setCooldownUntil(Date.now() + COOLDOWN_DURATION_MS);
    glowPulse();

    void getUserCommunities(deviceId).then((all) => {
      const approved = all.filter((uc) => uc.membership.status === "approved");
      setMyCommunities(approved);
      setSelectedCommunityIds(new Set(approved.map((uc) => uc.community.communityId)));
    });

    let tl = CANCEL_WINDOW_SECS;
    setCancelTimeLeft(tl);
    if (cancelTimerRef.current) clearInterval(cancelTimerRef.current);
    cancelTimerRef.current = setInterval(() => {
      tl -= 1;
      setCancelTimeLeft(tl);
      if (tl <= 0 && cancelTimerRef.current) {
        clearInterval(cancelTimerRef.current);
        setShowVoiceVerify(true);
      }
    }, 1000);
  }, [deviceId, buttonScale, glowPulse, refreshHistory, resetCommunityState, userProfile, userCommunityIds]);

  const handlePressIn = useCallback(() => {
    if (sosState !== "idle" || Date.now() < cooldownUntil) return;
    setSosState("holding");
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    buttonScale.value = withSpring(0.94, { damping: 20 });
    glowOpacity.value = withTiming(0.2, { duration: 200 });
    progress.value = withTiming(1, { duration: HOLD_DURATION, easing: Easing.linear }, (fin) => {
      if (fin) runOnJS(triggerEmergency)();
    });
  }, [sosState, cooldownUntil, buttonScale, glowOpacity, progress, triggerEmergency]);

  const handlePressOut = useCallback(() => {
    if (sosState !== "holding") return;
    cancelAnimation(progress);
    progress.value = withTiming(0, { duration: 300 });
    buttonScale.value = withSpring(1);
    glowOpacity.value = withTiming(0, { duration: 200 });
    setSosState("idle");
  }, [sosState, progress, buttonScale, glowOpacity]);

  const handleCancel = useCallback(async () => {
    if (cancelTimerRef.current) clearInterval(cancelTimerRef.current);
    glowOff();
    if (currentEvent) {
      await cancelEmergencyEvent(currentEvent.id);
      await recordSOSCancel();
      void refreshHistory();
    }
    setSosState("idle"); setCurrentEvent(null); setCooldownUntil(0);
    setGpsError(null); setNetworkWarning(false); resetCommunityState();
    setShowVoiceVerify(false); setVoiceStep(0); setVoiceAnswers({});
    progress.value = withTiming(0, { duration: 300 });
  }, [currentEvent, glowOff, progress, refreshHistory, resetCommunityState]);

  const handleReset = useCallback(() => {
    glowOff(); setSosState("idle"); setCurrentEvent(null);
    setGpsError(null); setNetworkWarning(false); resetCommunityState();
    setShowVoiceVerify(false); setVoiceStep(0); setVoiceAnswers({});
    progress.value = withTiming(0, { duration: 300 });
    startCooldownTick(cooldownUntil);
  }, [glowOff, progress, cooldownUntil, startCooldownTick, resetCommunityState]);

  const handleVoiceAnswer = useCallback(async (qId: string, val: string) => {
    const updated = { ...voiceAnswers, [qId]: val };
    setVoiceAnswers(updated);
    const nextStep = voiceStep + 1;
    if (nextStep >= VOICE_QUESTIONS.length) {
      setShowVoiceVerify(false); setVoiceStep(0); setVoiceAnswers({});
      const event = currentEventRef.current;
      if (event) {
        const { desc, typeName } = buildDescription(
          updated.real ?? "yes", updated.type ?? "other", updated.injured ?? "unsure",
          userProfile.fullName, userProfile.userType, event.locationText,
        );
        const updatedEvent: EmergencyEvent = { ...event, description: desc, type: typeName };
        setCurrentEvent(updatedEvent);
        await updateEmergencyDescription(event.id, desc, typeName, {
          reporterName: userProfile.fullName || undefined,
          reporterType: userProfile.userType || undefined,
        });
        void refreshHistory();
        if (selectedCommunityIds.size > 0 && !communityAlertSent) {
          await doSendCommunityAlerts(updatedEvent, selectedCommunityIds);
        }
      }
      if (updated.real === "mistake") await handleCancel();
    } else {
      setVoiceStep(nextStep);
    }
  }, [voiceAnswers, voiceStep, userProfile, refreshHistory, selectedCommunityIds, communityAlertSent, doSendCommunityAlerts, handleCancel]);

  const isCooldown = Date.now() < cooldownUntil && sosState !== "triggered";
  const isDisabled = sosState === "triggered" || sosState === "blocked" || isCooldown;

  const hasStatusContent = sosState === "triggered" || sosState === "blocked" || !!gpsError || networkWarning;
  const showCommunitySection = sosState === "triggered" && cancelTimeLeft <= 0 && myCommunities.length > 0 && !communityAlertSent;
  const showVoiceSheet = showVoiceVerify && sosState === "triggered";

  const topPad = insets.top;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <Tabs.Screen options={{ headerShown: false }} />

      {/* ── Custom Header ──────────────────────────────────────── */}
      <View style={[styles.header, { paddingTop: topPad + 10, paddingHorizontal: Math.max(16, screenW * 0.04) }]}>
        <TouchableOpacity
          style={styles.headerProfile}
          onPress={() => router.push("/(tabs)/profile")}
          activeOpacity={0.8}
        >
          {userProfile.profilePicUri && Platform.OS !== "web" ? (
            <Image source={{ uri: userProfile.profilePicUri }} style={[styles.headerAvatar, { borderColor: USER_TYPE_COLORS[userProfile.userType] }]} />
          ) : (
            <View style={[styles.headerAvatarPlaceholder, { backgroundColor: colors.card, borderColor: USER_TYPE_COLORS[userProfile.userType] }]}>
              <MaterialIcons name={USER_TYPE_ICONS[userProfile.userType] as React.ComponentProps<typeof MaterialIcons>["name"]} size={14} color={USER_TYPE_COLORS[userProfile.userType]} />
            </View>
          )}
          <View style={styles.headerNameBlock}>
            <Text style={[styles.headerName, { color: colors.foreground }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {userProfile.fullName || "ResQ"}
            </Text>
            <View style={[styles.helperChip, { backgroundColor: USER_TYPE_COLORS[userProfile.userType] + "22", borderColor: USER_TYPE_COLORS[userProfile.userType] }]}>
              <Text style={[styles.helperChipText, { color: USER_TYPE_COLORS[userProfile.userType] }]} maxFontSizeMultiplier={1.0}>
                {userProfile.userType}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={[
              styles.volHeaderPill,
              {
                backgroundColor: isVolunteerActive ? "#052e16" : colors.card,
                borderColor: isVolunteerActive ? "#16A34A" : colors.border,
              },
            ]}
            onPress={handleToggleVolunteer}
            disabled={volToggleLoading}
            activeOpacity={0.8}
            accessibilityRole="switch"
            accessibilityState={{ checked: isVolunteerActive }}
          >
            <View style={[styles.volHeaderDot, { backgroundColor: volToggleLoading ? colors.mutedForeground : isVolunteerActive ? "#22C55E" : colors.border }]} />
            <Feather name="shield" size={13} color={isVolunteerActive ? "#22C55E" : colors.mutedForeground} />
            <Text style={[styles.volHeaderText, { color: isVolunteerActive ? "#22C55E" : colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
              {volToggleLoading ? "…" : isVolunteerActive ? "ON" : "OFF"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuBtn} onPress={() => setShowMenu(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <MaterialIcons name="more-vert" size={24} color={colors.mutedForeground} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── 3-Dot Menu Modal ───────────────────────────────────── */}
      <Modal visible={showMenu} transparent animationType="fade" onRequestClose={() => setShowMenu(false)}>
        <Pressable style={styles.menuOverlay} onPress={() => setShowMenu(false)}>
          <View style={[styles.menuDropdown, { backgroundColor: colors.card, borderColor: colors.border, top: topPad + 56 }]}>
            <MenuItem icon="person" label={t.profile} onPress={() => { setShowMenu(false); router.push("/(tabs)/profile"); }} colors={colors} />
            <MenuDivider colors={colors} />
            <View style={styles.menuVolRow}>
              <View style={styles.menuVolLeft}>
                <Feather name="shield" size={17} color={isVolunteerActive ? "#22C55E" : colors.mutedForeground} />
                <View>
                  <Text style={[styles.menuItemText, { color: colors.foreground }]}>{t.volunteerMode}</Text>
                  <Text style={[styles.menuItemSub, { color: isVolunteerActive ? "#22C55E" : colors.mutedForeground }]}>
                    {isVolunteerActive ? t.volunteerActive : t.volunteerOff}
                  </Text>
                </View>
              </View>
              <Switch
                value={isVolunteerActive}
                onValueChange={async () => { setShowMenu(false); await handleToggleVolunteer(); }}
                trackColor={{ false: colors.border, true: "#166534" }}
                thumbColor={isVolunteerActive ? "#22C55E" : colors.mutedForeground}
                ios_backgroundColor={colors.border}
              />
            </View>
            <MenuDivider colors={colors} />
            <MenuItem icon="groups" label={t.myCommunities} onPress={() => { setShowMenu(false); router.push("/communities"); }} colors={colors} />
            <MenuItem icon="history" label={t.emergencyHistory} onPress={() => { setShowMenu(false); router.push("/emergency-history"); }} colors={colors} />
            <MenuItem icon="volunteer-activism" label={t.donation} onPress={() => { setShowMenu(false); router.push("/donate"); }} colors={colors} />
            <MenuItem icon="settings" label={t.settings} onPress={() => { setShowMenu(false); router.push("/settings"); }} colors={colors} />
          </View>
        </Pressable>
      </Modal>

      {/* ── Volunteer alert banner ─────────────────────────────── */}
      {pendingAlert && (
        <AlertBanner
          alert={pendingAlert}
          onView={() => {
            setPendingAlert(null);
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
                isCommunityAlert: pendingAlert.isCommunityAlert ? "1" : "0",
                communityName: pendingAlert.communityName ?? "",
              },
            });
          }}
          onDismiss={() => setPendingAlert(null)}
          colors={colors}
          t={t}
        />
      )}

      {/* ── Status Cards (scrollable, above center) ───────────── */}
      {(hasStatusContent || showCommunitySection || communityAlertSent || showVoiceSheet) && (
        <ScrollView
          style={styles.topScroll}
          contentContainerStyle={[styles.topArea, { paddingHorizontal: Math.max(16, screenW * 0.04) }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {sosState === "triggered" && currentEvent && !showVoiceSheet && (
            <View style={[styles.statusCard, { backgroundColor: "#0D0000", borderColor: colors.primary }]}>
              <View style={styles.statusRow}>
                <MaterialIcons name="send" size={15} color={colors.primary} />
                <Text style={[styles.statusTitle, { color: colors.primary }]}>{t.emergencyAlertSent}</Text>
              </View>
              <Text style={[styles.statusSub, { color: colors.mutedForeground }]}>
                {t.nearbyVolunteersNotified}
              </Text>
              <View style={styles.locRow}>
                <MaterialIcons name="location-on" size={12} color={colors.mutedForeground} />
                <Text style={[styles.locText, { color: colors.mutedForeground }]} numberOfLines={1}>
                  {currentEvent.locationText}
                </Text>
              </View>
            </View>
          )}

          {showVoiceSheet && (
            <VoiceVerifySheet
              step={voiceStep}
              answers={voiceAnswers}
              onAnswer={handleVoiceAnswer}
              colors={colors}
            />
          )}

          {showCommunitySection && !showVoiceSheet && (
            <CommunitySection
              communities={myCommunities}
              selectedIds={selectedCommunityIds}
              onToggle={(id) => setSelectedCommunityIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id); else next.add(id);
                return next;
              })}
              onSend={async () => {
                const event = currentEventRef.current;
                if (event) await doSendCommunityAlerts(event, selectedCommunityIds);
              }}
              sending={communityAlertSending}
              colors={colors}
              t={t}
            />
          )}

          {sosState === "triggered" && cancelTimeLeft <= 0 && communityAlertSent && (
            <View style={[styles.sentBadge, { backgroundColor: "#052e16", borderColor: "#22C55E" }]}>
              <MaterialIcons name="check-circle" size={14} color="#22C55E" />
              <Text style={styles.sentBadgeText}>{t.communityMembersNotified}</Text>
            </View>
          )}

          {gpsError && (
            <InfoChip icon="location-off" text={t.gpsUnavailable} color="#F59E0B" bg="#1A0A00" />
          )}
          {networkWarning && (
            <InfoChip icon="wifi-off" text={t.noInternet} color="#3B82F6" bg="#0A1020" />
          )}
          {sosState === "blocked" && blockMessage && (
            <InfoChip icon="block" text={blockMessage} color={colors.mutedForeground} bg={colors.card} />
          )}
        </ScrollView>
      )}

      {/* ── Center SOS area ───────────────────────────────────── */}
      <View style={styles.centerArea}>
        <View style={[styles.sosWrapper, { width: svgSize, height: svgSize }]}>
          <Animated.View
            style={[
              styles.glowCircle,
              { width: svgSize, height: svgSize, borderRadius: svgSize / 2, backgroundColor: colors.primary },
              glowStyle,
            ]}
          />
          <Svg width={svgSize} height={svgSize} style={[StyleSheet.absoluteFill as object, { zIndex: 0 }]}>
            <Circle cx={svgSize / 2} cy={svgSize / 2} r={circleR} stroke={colors.border} strokeWidth={strokeW} fill="none" strokeLinecap="round" />
            <AnimatedCircle
              cx={svgSize / 2} cy={svgSize / 2} r={circleR}
              stroke={colors.primary} strokeWidth={strokeW} fill="none" strokeLinecap="round"
              strokeDasharray={circumference} animatedProps={animatedCircleProps}
              rotation="-90" origin={`${svgSize / 2}, ${svgSize / 2}`}
            />
          </Svg>

          <Animated.View
            style={[
              styles.sosInner,
              {
                width: innerSize, height: innerSize, borderRadius: innerSize / 2,
                backgroundColor: isDisabled ? colors.card : sosState === "holding" ? "#7C0000" : "#3D0000",
                borderColor: isDisabled ? colors.border : colors.primary,
              },
              buttonAnimStyle,
            ]}
            onStartShouldSetResponder={() => !isDisabled}
            onResponderGrant={handlePressIn}
            onResponderRelease={handlePressOut}
            onResponderTerminate={handlePressOut}
          >
            <Text
              style={[styles.sosText, { fontSize: sosTextSize, color: isDisabled ? colors.mutedForeground : "#FFFFFF" }]}
              maxFontSizeMultiplier={1}
            >
              {sosState === "triggered" ? t.sosStateTriggered : sosState === "holding" ? t.sosStateHolding : t.sosStateIdle}
            </Text>
            {sosState === "idle" && !isCooldown && (
              <Text style={[styles.holdHint, { color: colors.mutedForeground, fontSize: Math.round(svgSize * 0.052) }]} maxFontSizeMultiplier={1}>
                {t.sosHold}
              </Text>
            )}
            {isCooldown && cooldownRemaining > 0 && (
              <Text style={[styles.holdHint, { color: colors.mutedForeground, fontSize: Math.round(svgSize * 0.052) }]} maxFontSizeMultiplier={1}>
                {Math.floor(cooldownRemaining / 60)}:{String(cooldownRemaining % 60).padStart(2, "0")}
              </Text>
            )}
          </Animated.View>

        </View>

        {sosState === "triggered" && cancelTimeLeft > 0 && (
          <TouchableOpacity style={[styles.cancelBtn, { borderColor: colors.border, backgroundColor: colors.card }]} onPress={handleCancel}>
            <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>{t.cancel(cancelTimeLeft)}</Text>
          </TouchableOpacity>
        )}
        {sosState === "triggered" && cancelTimeLeft <= 0 && (
          <TouchableOpacity style={[styles.cancelBtn, { borderColor: colors.border, backgroundColor: colors.card }]} onPress={handleReset}>
            <Text style={[styles.cancelBtnText, { color: colors.mutedForeground }]}>{t.done}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── Bottom hints + sweet warning ─────────────────────── */}
      <View style={[styles.bottomHints, {
        paddingHorizontal: Math.max(16, Math.round(screenW * 0.05)),
        paddingBottom: Math.max(bottomNavH + 18, 28),
        paddingTop: screenH < 700 ? 6 : 10,
      }]}>
        {sosState === "idle" && !isCooldown && !blockMessage && (
          <Text style={[styles.hintText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
            {t.holdHint(HOLD_DURATION / 1000)}
          </Text>
        )}
        {isCooldown && (
          <Text style={[styles.hintText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
            {t.cooldownHint}
          </Text>
        )}
        <View style={[styles.sweetWarn, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <Text style={styles.sweetIcon}>🙏</Text>
          <Text style={[styles.sweetText, { color: colors.mutedForeground, fontSize: screenH < 700 ? 11 : 12 }]} maxFontSizeMultiplier={1.0}>
            {t.sweetWarn}
          </Text>
        </View>
      </View>
    </View>
  );
}

// ── Alert Banner ──────────────────────────────────────────────────────────────

function AlertBanner({
  alert, onView, onDismiss, colors, t,
}: {
  alert: NearbyEmergency;
  onView: () => void;
  onDismiss: () => void;
  colors: ReturnType<typeof useColors>;
  t: Translations;
}) {
  const isCommunity = alert.isCommunityAlert;
  const themeColor = isCommunity ? "#3B82F6" : "#FF2D2D";
  const bgColor = isCommunity ? "#0D1A2E" : "#1A0000";
  return (
    <View style={[styles.alertBanner, { backgroundColor: bgColor, borderColor: themeColor, marginHorizontal: 12, borderRadius: 12 }]}>
      <View style={styles.alertLeft}>
        <MaterialIcons name={isCommunity ? "groups" : "warning"} size={16} color={themeColor} />
        <View style={styles.alertText}>
          <Text style={[styles.alertTitle, { color: themeColor }]} maxFontSizeMultiplier={1.1}>
            {isCommunity ? t.communityAlert : t.emergencyNearby}
          </Text>
          <Text style={[styles.alertSub, { color: colors.mutedForeground }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
            {t.mightNeedHelp(alert.reporterName)}
            {alert.communityName ? ` · ${alert.communityName}` : ""}
          </Text>
        </View>
      </View>
      <View style={styles.alertActions}>
        <TouchableOpacity style={[styles.viewBtn, { backgroundColor: themeColor }]} onPress={onView}>
          <Text style={styles.viewBtnText}>{t.view}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onDismiss} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          <MaterialIcons name="close" size={18} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Voice Verify Sheet ────────────────────────────────────────────────────────

function VoiceVerifySheet({
  step, answers, onAnswer, colors,
}: {
  step: number;
  answers: Record<string, string>;
  onAnswer: (id: string, val: string) => void;
  colors: ReturnType<typeof useColors>;
}) {
  const q = VOICE_QUESTIONS[step];
  if (!q) return null;
  return (
    <View style={[styles.voiceSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.voiceDots}>
        {VOICE_QUESTIONS.map((_, i) => (
          <View key={i} style={[styles.voiceDot, {
            backgroundColor: i < step ? "#22C55E" : i === step ? colors.primary : colors.border,
            width: i === step ? 20 : 8,
          }]} />
        ))}
      </View>
      <Text style={[styles.voiceQ, { color: colors.foreground }]} maxFontSizeMultiplier={1.2}>{q.text}</Text>
      <Text style={[styles.voiceQSub, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.2}>{q.sub}</Text>
      <View style={styles.voiceOptions}>
        {q.options.map((opt) => {
          const sel = answers[q.id] === opt.value;
          return (
            <TouchableOpacity
              key={opt.value}
              style={[styles.voiceOpt, { backgroundColor: sel ? colors.primary : colors.background, borderColor: sel ? colors.primary : colors.border }]}
              onPress={() => onAnswer(q.id, opt.value)}
              activeOpacity={0.75}
            >
              <Text style={[styles.voiceOptText, { color: sel ? "#fff" : colors.foreground }]} maxFontSizeMultiplier={1.2}>{opt.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

// ── Community Section ─────────────────────────────────────────────────────────

function CommunitySection({
  communities, selectedIds, onToggle, onSend, sending, colors, t,
}: {
  communities: UserCommunity[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onSend: () => void;
  sending: boolean;
  colors: ReturnType<typeof useColors>;
  t: Translations;
}) {
  return (
    <View style={[styles.commCard, { backgroundColor: "#0A0F1A", borderColor: "#3B82F6" }]}>
      <View style={styles.commHeader}>
        <MaterialIcons name="groups" size={15} color="#3B82F6" />
        <Text style={styles.commHeaderText}>{t.notifyCommunities}</Text>
      </View>
      {communities.map((uc) => {
        const id = uc.community.communityId;
        const sel = selectedIds.has(id);
        return (
          <TouchableOpacity
            key={id}
            style={[styles.commRow, { borderColor: sel ? "#3B82F6" : colors.border, backgroundColor: sel ? "#0D1A2E" : colors.card }]}
            onPress={() => onToggle(id)} activeOpacity={0.75}
          >
            <View style={[styles.commCheck, { borderColor: sel ? "#3B82F6" : colors.border, backgroundColor: sel ? "#3B82F6" : "transparent" }]}>
              {sel && <MaterialIcons name="check" size={11} color="#fff" />}
            </View>
            <Text style={[styles.commName, { color: colors.foreground }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{uc.community.name}</Text>
            <Text style={[styles.commType, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>{uc.community.type}</Text>
          </TouchableOpacity>
        );
      })}
      <TouchableOpacity
        style={[styles.commSendBtn, { backgroundColor: selectedIds.size > 0 ? "#1D4ED8" : colors.card, borderColor: selectedIds.size > 0 ? "#3B82F6" : colors.border }]}
        onPress={onSend} disabled={sending || selectedIds.size === 0}
      >
        <MaterialIcons name="send" size={14} color={selectedIds.size > 0 ? "#fff" : colors.mutedForeground} />
        <Text style={[styles.commSendText, { color: selectedIds.size > 0 ? "#fff" : colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
          {sending ? t.sending : t.sendTo(selectedIds.size)}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// ── Menu helpers ──────────────────────────────────────────────────────────────

function MenuItem({ icon, label, onPress, colors }: { icon: React.ComponentProps<typeof MaterialIcons>["name"]; label: string; onPress: () => void; colors: ReturnType<typeof useColors> }) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress} activeOpacity={0.75}>
      <MaterialIcons name={icon} size={18} color={colors.foreground} />
      <Text style={[styles.menuItemText, { color: colors.foreground }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function MenuDivider({ colors }: { colors: ReturnType<typeof useColors> }) {
  return <View style={[styles.menuDivider, { backgroundColor: colors.border }]} />;
}

function InfoChip({ icon, text, color, bg }: { icon: React.ComponentProps<typeof MaterialIcons>["name"]; text: string; color: string; bg: string }) {
  return (
    <View style={[styles.infoChip, { backgroundColor: bg, borderColor: color }]}>
      <MaterialIcons name={icon} size={14} color={color} />
      <Text style={[styles.infoChipText, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: 10 },
  headerProfile: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, marginRight: 8 },
  headerAvatar: { width: 38, height: 38, borderRadius: 19, borderWidth: 2 },
  headerAvatarPlaceholder: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  headerNameBlock: { flex: 1, gap: 3 },
  headerName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  helperChip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, alignSelf: "flex-start" },
  helperChipText: { fontSize: 10, fontFamily: "Inter_600SemiBold" },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  volHeaderPill: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 10, paddingVertical: 7,
    borderRadius: 20, borderWidth: 1.5,
  },
  volHeaderDot: { width: 6, height: 6, borderRadius: 3 },
  volHeaderText: { fontSize: 12, fontFamily: "Inter_700Bold", letterSpacing: 0.5 },
  menuBtn: { padding: 6 },
  menuOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
  menuDropdown: {
    position: "absolute", right: 12, borderRadius: 14, borderWidth: 1,
    minWidth: 240, overflow: "hidden",
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 12, elevation: 10,
  },
  menuItem: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, paddingHorizontal: 18 },
  menuItemText: { fontSize: 15, fontFamily: "Inter_500Medium", flex: 1 },
  menuItemSub: { fontSize: 12, fontFamily: "Inter_400Regular" },
  menuVolRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 18 },
  menuVolLeft: { flexDirection: "row", alignItems: "center", gap: 14, flex: 1 },
  menuDivider: { height: StyleSheet.hairlineWidth, marginHorizontal: 14 },
  alertBanner: { borderWidth: 1, padding: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 4 },
  alertLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  alertText: { flex: 1, gap: 2 },
  alertTitle: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  alertSub: { fontSize: 12, fontFamily: "Inter_400Regular" },
  alertActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  viewBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  viewBtnText: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  topScroll: { flex: 0, maxHeight: "42%" },
  topArea: { paddingTop: 6, paddingBottom: 8, gap: 10 },
  statusCard: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 5 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  statusTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  statusSub: { fontSize: 12, fontFamily: "Inter_400Regular" },
  locRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  locText: { fontSize: 11, fontFamily: "Inter_400Regular", flex: 1 },
  sentBadge: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 10, borderWidth: 1 },
  sentBadgeText: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#22C55E" },
  infoChip: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12, borderRadius: 10, borderWidth: 1 },
  infoChipText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 18 },
  centerArea: { flex: 1, alignItems: "center", justifyContent: "center", gap: 18 },
  sosWrapper: { alignItems: "center", justifyContent: "center", position: "relative" },
  glowCircle: { position: "absolute", zIndex: 0 },
  sosInner: {
    alignItems: "center", justifyContent: "center", borderWidth: 2.5, zIndex: 2, gap: 4,
    shadowColor: "#FF2D2D", shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 8,
  },
  sosText: { fontFamily: "Inter_700Bold", letterSpacing: 4, color: "#FFFFFF" },
  holdHint: { fontFamily: "Inter_400Regular" },
  cancelBtn: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 28, paddingVertical: 12 },
  cancelBtnText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  bottomHints: { alignItems: "center", gap: 8 },
  hintText: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  sweetWarn: {
    flexDirection: "row", alignItems: "flex-start", gap: 10,
    borderWidth: 1, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 13,
    width: "100%",
  },
  sweetIcon: { fontSize: 16, lineHeight: 21, marginTop: 1 },
  sweetText: { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 19 },
  voiceSheet: { borderRadius: 16, borderWidth: 1, padding: 18, gap: 12 },
  voiceDots: { flexDirection: "row", gap: 6, alignItems: "center" },
  voiceDot: { height: 8, borderRadius: 4 },
  voiceQ: { fontSize: 17, fontFamily: "Inter_600SemiBold", lineHeight: 26 },
  voiceQSub: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: -4 },
  voiceOptions: { gap: 8 },
  voiceOpt: { borderWidth: 1, borderRadius: 10, paddingVertical: 13, paddingHorizontal: 16, alignItems: "center" },
  voiceOptText: { fontSize: 15, fontFamily: "Inter_500Medium" },
  commCard: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 10 },
  commHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  commHeaderText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#3B82F6", flex: 1 },
  commRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 8, borderWidth: 1 },
  commCheck: { width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  commName: { flex: 1, fontSize: 13, fontFamily: "Inter_500Medium" },
  commType: { fontSize: 11, fontFamily: "Inter_400Regular" },
  commSendBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 12, borderRadius: 10, borderWidth: 1 },
  commSendText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
