import * as Haptics from "expo-haptics";
import { Tabs, router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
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
import type { UserProfile } from "@/services/profileService";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const HOLD_DURATION = 3000;
const CANCEL_WINDOW_SECS = 5;
const TAB_BAR_HEIGHT_WEB = 84;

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
  profile: UserProfile,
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
  const who = profile.fullName ? profile.fullName : null;
  const helperTag =
    profile.userType && profile.userType !== "Volunteer" && profile.userType !== "Other"
      ? ` (${profile.userType})`
      : "";
  const reporterStr = who ? `Reported by ${who}${helperTag}.` : "Reported anonymously.";
  const injuredStr =
    injured === "1-2"
      ? " 1–2 people may be injured."
      : injured === "3+"
      ? " 3 or more people may be injured."
      : "";
  const desc =
    `${typeName} reported ${locPart}. ${reporterStr}${injuredStr} Tap to view live location.`.trim();
  return { desc, typeName };
}

function CommunityNotifSection({
  communities,
  selectedIds,
  onToggle,
  onSend,
  sending,
  colors,
}: {
  communities: UserCommunity[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onSend: () => void;
  sending: boolean;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={[commStyles.card, { backgroundColor: "#0A0F1A", borderColor: "#3B82F6" }]}>
      <View style={commStyles.header}>
        <MaterialIcons name="groups" size={16} color="#3B82F6" />
        <Text style={commStyles.headerText}>Notify communities</Text>
      </View>
      <Text style={[commStyles.sub, { color: colors.mutedForeground }]}>
        All your communities are pre-selected. Tap to deselect any.
      </Text>

      {communities.map((uc) => {
        const id = uc.community.communityId;
        const selected = selectedIds.has(id);
        return (
          <TouchableOpacity
            key={id}
            style={[
              commStyles.communityRow,
              {
                borderColor: selected ? "#3B82F6" : colors.border,
                backgroundColor: selected ? "#0D1A2E" : colors.card,
              },
            ]}
            onPress={() => onToggle(id)}
            activeOpacity={0.75}
          >
            <View
              style={[
                commStyles.checkbox,
                {
                  borderColor: selected ? "#3B82F6" : colors.border,
                  backgroundColor: selected ? "#3B82F6" : "transparent",
                },
              ]}
            >
              {selected && <MaterialIcons name="check" size={12} color="#fff" />}
            </View>
            <Text
              style={[commStyles.communityName, { color: colors.foreground }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
            >
              {uc.community.name}
            </Text>
            <Text
              style={[commStyles.communityType, { color: colors.mutedForeground }]}
              maxFontSizeMultiplier={1.0}
            >
              {uc.community.type}
            </Text>
          </TouchableOpacity>
        );
      })}

      <TouchableOpacity
        style={[
          commStyles.sendBtn,
          {
            backgroundColor: selectedIds.size > 0 ? "#1D4ED8" : colors.card,
            borderColor: selectedIds.size > 0 ? "#3B82F6" : colors.border,
          },
        ]}
        onPress={onSend}
        disabled={sending || selectedIds.size === 0}
      >
        <MaterialIcons
          name="send"
          size={15}
          color={selectedIds.size > 0 ? "#fff" : colors.mutedForeground}
        />
        <Text
          style={[
            commStyles.sendBtnText,
            { color: selectedIds.size > 0 ? "#fff" : colors.mutedForeground },
          ]}
          maxFontSizeMultiplier={1.1}
        >
          {sending
            ? "Sending..."
            : `Send to ${selectedIds.size > 0 ? selectedIds.size : "0"} Communit${selectedIds.size !== 1 ? "ies" : "y"}`}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const commStyles = StyleSheet.create({
  card: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 10 },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#3B82F6", flex: 1 },
  sub: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },
  communityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  communityName: { flex: 1, fontSize: 13, fontFamily: "Inter_500Medium" },
  communityType: { fontSize: 11, fontFamily: "Inter_400Regular" },
  sendBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 2,
  },
  sendBtnText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});

// ── Voice Verify Sheet ─────────────────────────────────────────────────────────

function VoiceVerifySheet({
  step,
  answers,
  onAnswer,
  colors,
}: {
  step: number;
  answers: Record<string, string>;
  onAnswer: (qId: string, val: string) => void;
  colors: ReturnType<typeof useColors>;
}) {
  const q = VOICE_QUESTIONS[step];
  if (!q) return null;
  return (
    <View
      style={[
        voiceStyles.sheet,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={voiceStyles.progressDots}>
        {VOICE_QUESTIONS.map((_, i) => (
          <View
            key={i}
            style={[
              voiceStyles.dot,
              {
                backgroundColor:
                  i < step
                    ? "#22C55E"
                    : i === step
                    ? colors.primary
                    : colors.border,
                width: i === step ? 20 : 8,
              },
            ]}
          />
        ))}
      </View>
      <Text
        style={[voiceStyles.questionMain, { color: colors.foreground }]}
        maxFontSizeMultiplier={1.2}
      >
        {q.text}
      </Text>
      <Text
        style={[voiceStyles.questionSub, { color: colors.mutedForeground }]}
        maxFontSizeMultiplier={1.2}
      >
        {q.sub}
      </Text>
      <View style={voiceStyles.options}>
        {q.options.map((opt) => {
          const selected = answers[q.id] === opt.value;
          return (
            <TouchableOpacity
              key={opt.value}
              style={[
                voiceStyles.option,
                {
                  backgroundColor: selected ? colors.primary : colors.background,
                  borderColor: selected ? colors.primary : colors.border,
                },
              ]}
              onPress={() => onAnswer(q.id, opt.value)}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  voiceStyles.optionText,
                  { color: selected ? "#fff" : colors.foreground },
                ]}
                maxFontSizeMultiplier={1.2}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const voiceStyles = StyleSheet.create({
  sheet: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  progressDots: { flexDirection: "row", gap: 6, alignItems: "center" },
  dot: { height: 8, borderRadius: 4 },
  questionMain: { fontSize: 17, fontFamily: "Inter_600SemiBold", lineHeight: 26 },
  questionSub: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: -4 },
  options: { gap: 8 },
  option: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  optionText: { fontSize: 15, fontFamily: "Inter_500Medium" },
});

// ── Main Screen ────────────────────────────────────────────────────────────────

export default function EmergencyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { refreshHistory, userProfile, userCommunityIds } = useApp();

  const svgSize = useMemo(
    () => Math.min(Math.round(screenW * 0.62), Math.round(screenH * 0.35), 290),
    [screenW, screenH],
  );
  const strokeW = useMemo(() => Math.max(10, Math.round(svgSize * 0.05)), [svgSize]);
  const circleR = useMemo(() => svgSize / 2 - strokeW - 4, [svgSize, strokeW]);
  const circumference = useMemo(() => 2 * Math.PI * circleR, [circleR]);
  const innerSize = useMemo(() => Math.round(svgSize * 0.69), [svgSize]);
  const sosTextSize = useMemo(() => Math.round(svgSize * 0.175), [svgSize]);
  const bottomPad = Platform.OS === "web" ? TAB_BAR_HEIGHT_WEB : insets.bottom;

  const [sosState, setSosState] = useState<SOSState>("loading");
  const [blockMessage, setBlockMessage] = useState<string | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [currentEvent, setCurrentEvent] = useState<EmergencyEvent | null>(null);
  const [cancelTimeLeft, setCancelTimeLeft] = useState(CANCEL_WINDOW_SECS);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [networkWarning, setNetworkWarning] = useState(false);
  const [showVoiceVerify, setShowVoiceVerify] = useState(false);
  const [voiceStep, setVoiceStep] = useState(0);
  const [voiceAnswers, setVoiceAnswers] = useState<Record<string, string>>({});
  const [deviceId, setDeviceId] = useState("");

  const [myCommunities, setMyCommunities] = useState<UserCommunity[]>([]);
  const [selectedCommunityIds, setSelectedCommunityIds] = useState<Set<string>>(new Set());
  const [communityAlertSent, setCommunityAlertSent] = useState(false);
  const [communityAlertSending, setCommunityAlertSending] = useState(false);

  const progress = useSharedValue(0);
  const buttonScale = useSharedValue(1);
  const glowOpacity = useSharedValue(0);
  const circumShared = useSharedValue(circumference);

  useEffect(() => {
    circumShared.value = circumference;
  }, [circumference, circumShared]);

  const cancelTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cooldownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentEventRef = useRef<EmergencyEvent | null>(null);

  useEffect(() => {
    currentEventRef.current = currentEvent;
  }, [currentEvent]);

  useEffect(() => {
    void initState();
  }, []);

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

  const startCooldownTick = useCallback((until: number) => {
    if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current);
    cooldownTimerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setCooldownRemaining(remaining);
      if (remaining === 0) {
        if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current);
        setCooldownUntil(0);
        setBlockMessage(null);
        setSosState("idle");
      }
    }, 500);
  }, []);

  const glowPulse = useCallback(() => {
    glowOpacity.value = withRepeat(
      withSequence(
        withTiming(0.4, { duration: 900 }),
        withTiming(0.1, { duration: 900 }),
      ),
      -1,
      true,
    );
  }, [glowOpacity]);

  const glowOff = useCallback(() => {
    cancelAnimation(glowOpacity);
    glowOpacity.value = withTiming(0, { duration: 300 });
  }, [glowOpacity]);

  const animatedCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: circumShared.value * (1 - progress.value),
  }));
  const buttonAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value }],
  }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glowOpacity.value }));

  const resetCommunityState = useCallback(() => {
    setMyCommunities([]);
    setSelectedCommunityIds(new Set());
    setCommunityAlertSent(false);
    setCommunityAlertSending(false);
  }, []);

  const sendCommunityAlertsInternal = useCallback(
    async (
      event: EmergencyEvent,
      communities: UserCommunity[],
      selectedIds: Set<string>,
      profile: UserProfile,
    ) => {
      if (selectedIds.size === 0) return;
      setCommunityAlertSending(true);
      await sendCommunityAlerts(
        event.id,
        Array.from(selectedIds),
        deviceId,
        event.latitude ?? 0,
        event.longitude ?? 0,
        event.description,
        event.type,
        event.timestamp,
        {
          reporterName: profile.fullName || undefined,
          reporterType: profile.userType || undefined,
          reporterThumbUri: profile.profilePicThumbUri ?? null,
        },
      );
      setCommunityAlertSending(false);
      setCommunityAlertSent(true);
    },
    [deviceId],
  );

  const triggerEmergency = useCallback(async () => {
    buttonScale.value = withSpring(1);
    if (Platform.OS !== "web") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    setGpsError(null);
    setNetworkWarning(false);
    resetCommunityState();

    let lat: number | null = null;
    let lng: number | null = null;
    let locationText = "Location unavailable";
    let geocodedArea = "";

    const locResult = await getHighAccuracyLocation();
    if (locResult) {
      lat = locResult.lat;
      lng = locResult.lng;
      locationText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      geocodedArea = await reverseGeocode(lat, lng);
    } else {
      setGpsError("GPS unavailable. Alert sent without coordinates.");
    }

    const profile = userProfile;
    const typeNames: Record<string, string> = {
      road_accident: "Road Accident",
      medical: "Medical Emergency",
      fire: "Fire Emergency",
      other: "Emergency",
    };
    const helperTag =
      profile.userType && profile.userType !== "Volunteer" && profile.userType !== "Other"
        ? ` (${profile.userType})`
        : "";
    const who = profile.fullName ? `Reported by ${profile.fullName}${helperTag}.` : "";
    const locPart = geocodedArea ? `near ${geocodedArea}` : "nearby";
    const initialDesc = `Emergency alert reported ${locPart}. ${who} Someone may need urgent help.`.trim();

    const event: EmergencyEvent = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 9),
      timestamp: Date.now(),
      latitude: lat,
      longitude: lng,
      locationText: geocodedArea || locationText,
      status: "sent",
      type: "Unknown",
      description: initialDesc,
    };

    const { savedToCloud } = await createEmergencyEvent(event, deviceId, {
      reporterName: profile.fullName || undefined,
      reporterType: profile.userType || undefined,
      reporterThumbUri: profile.profilePicThumbUri ?? null,
      communityIds: userCommunityIds,
    });

    if (!savedToCloud && process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID) {
      setNetworkWarning(true);
    }

    await recordSOSTrigger();
    void refreshHistory();
    setCurrentEvent(event);
    setSosState("triggered");
    setCooldownUntil(Date.now() + COOLDOWN_DURATION_MS);
    glowPulse();

    void getUserCommunities(deviceId).then((all) => {
      const approved = all.filter((uc) => uc.membership.status === "approved");
      setMyCommunities(approved);
      const allIds = new Set(approved.map((uc) => uc.community.communityId));
      setSelectedCommunityIds(allIds);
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
    setSosState("idle");
    setCurrentEvent(null);
    setCooldownUntil(0);
    setGpsError(null);
    setNetworkWarning(false);
    resetCommunityState();
    setShowVoiceVerify(false);
    setVoiceStep(0);
    setVoiceAnswers({});
    progress.value = withTiming(0, { duration: 300 });
  }, [currentEvent, glowOff, progress, refreshHistory, resetCommunityState]);

  const handleReset = useCallback(() => {
    glowOff();
    setSosState("idle");
    setCurrentEvent(null);
    setGpsError(null);
    setNetworkWarning(false);
    resetCommunityState();
    setShowVoiceVerify(false);
    setVoiceStep(0);
    setVoiceAnswers({});
    progress.value = withTiming(0, { duration: 300 });
    startCooldownTick(cooldownUntil);
  }, [glowOff, progress, cooldownUntil, startCooldownTick, resetCommunityState]);

  const handleVoiceAnswer = useCallback(
    async (qId: string, val: string) => {
      const updated = { ...voiceAnswers, [qId]: val };
      setVoiceAnswers(updated);

      const nextStep = voiceStep + 1;
      if (nextStep >= VOICE_QUESTIONS.length) {
        setShowVoiceVerify(false);
        setVoiceStep(0);
        setVoiceAnswers({});

        const event = currentEventRef.current;
        if (event) {
          const geocodedText = event.locationText;
          const { desc, typeName } = buildDescription(
            updated.real ?? "yes",
            updated.type ?? "other",
            updated.injured ?? "unsure",
            userProfile,
            geocodedText,
          );
          const updatedEvent: EmergencyEvent = { ...event, description: desc, type: typeName };
          setCurrentEvent(updatedEvent);

          await updateEmergencyDescription(event.id, desc, typeName, {
            reporterName: userProfile.fullName || undefined,
            reporterType: userProfile.userType || undefined,
          });
          void refreshHistory();

          if (selectedCommunityIds.size > 0 && !communityAlertSent) {
            await sendCommunityAlertsInternal(updatedEvent, myCommunities, selectedCommunityIds, userProfile);
          }
        }

        if (updated.real === "mistake") {
          await handleCancel();
        }
      } else {
        setVoiceStep(nextStep);
      }
    },
    [
      voiceAnswers,
      voiceStep,
      userProfile,
      refreshHistory,
      selectedCommunityIds,
      communityAlertSent,
      myCommunities,
      sendCommunityAlertsInternal,
      handleCancel,
    ],
  );

  const handleSendCommunityAlerts = useCallback(async () => {
    const event = currentEventRef.current;
    if (!event || selectedCommunityIds.size === 0) return;
    await sendCommunityAlertsInternal(event, myCommunities, selectedCommunityIds, userProfile);
  }, [selectedCommunityIds, myCommunities, userProfile, sendCommunityAlertsInternal]);

  const handleToggleCommunity = useCallback((id: string) => {
    setSelectedCommunityIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const isCooldown = Date.now() < cooldownUntil && sosState !== "triggered";
  const isDisabled = sosState === "triggered" || sosState === "blocked" || isCooldown;

  const hasTopContent =
    sosState === "triggered" ||
    sosState === "blocked" ||
    !!gpsError ||
    networkWarning;

  const showCommunitySection =
    sosState === "triggered" &&
    cancelTimeLeft <= 0 &&
    myCommunities.length > 0 &&
    !communityAlertSent;

  const showVoiceSheet = showVoiceVerify && sosState === "triggered";

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Tabs.Screen
        options={{
          title: "Emergency",
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.foreground,
          headerShadowVisible: false,
          headerRight: () => (
            <TouchableOpacity
              style={styles.menuBtn}
              onPress={() => router.push("/emergency-history")}
            >
              <MaterialIcons name="more-vert" size={24} color={colors.mutedForeground} />
            </TouchableOpacity>
          ),
        }}
      />

      {(hasTopContent || showCommunitySection || communityAlertSent || showVoiceSheet) && (
        <ScrollView
          style={styles.topScroll}
          contentContainerStyle={[
            styles.topArea,
            { paddingHorizontal: Math.max(16, screenW * 0.04) },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {sosState === "triggered" && currentEvent && !showVoiceSheet && (
            <View
              style={[
                styles.statusCard,
                { backgroundColor: "#0D0000", borderColor: colors.primary },
              ]}
            >
              <View style={styles.statusRow}>
                <MaterialIcons name="send" size={16} color={colors.primary} />
                <Text style={[styles.statusTitle, { color: colors.primary }]}>
                  Emergency alert sent
                </Text>
              </View>
              <Text style={[styles.statusSub, { color: colors.mutedForeground }]}>
                Nearby active volunteers notified
              </Text>
              <View style={styles.locationRowUi}>
                <MaterialIcons name="location-on" size={13} color={colors.mutedForeground} />
                <Text
                  style={[styles.locationText, { color: colors.mutedForeground }]}
                  numberOfLines={1}
                >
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
            <CommunityNotifSection
              communities={myCommunities}
              selectedIds={selectedCommunityIds}
              onToggle={handleToggleCommunity}
              onSend={handleSendCommunityAlerts}
              sending={communityAlertSending}
              colors={colors}
            />
          )}

          {sosState === "triggered" && cancelTimeLeft <= 0 && communityAlertSent && (
            <View
              style={[
                styles.communityAlertSentBadge,
                { backgroundColor: "#052e16", borderColor: "#22C55E" },
              ]}
            >
              <MaterialIcons name="check-circle" size={14} color="#22C55E" />
              <Text style={styles.communityAlertSentText}>Community members notified</Text>
            </View>
          )}

          {sosState === "blocked" && blockMessage && (
            <View
              style={[
                styles.infoChip,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <MaterialIcons name="block" size={14} color={colors.mutedForeground} />
              <Text style={[styles.infoChipText, { color: colors.mutedForeground }]}>
                {blockMessage}
              </Text>
            </View>
          )}

          {gpsError && (
            <View
              style={[
                styles.infoChip,
                { backgroundColor: "#1A0A00", borderColor: "#F59E0B" },
              ]}
            >
              <MaterialIcons name="location-off" size={14} color="#F59E0B" />
              <Text style={[styles.infoChipText, { color: "#F59E0B" }]}>{gpsError}</Text>
            </View>
          )}

          {networkWarning && (
            <View
              style={[
                styles.infoChip,
                { backgroundColor: "#0A1020", borderColor: "#3B82F6" },
              ]}
            >
              <MaterialIcons name="wifi-off" size={14} color="#3B82F6" />
              <Text style={[styles.infoChipText, { color: "#3B82F6" }]}>
                No internet. Alert saved locally — will sync when online.
              </Text>
            </View>
          )}
        </ScrollView>
      )}

      <View style={styles.centerArea}>
        <View style={[styles.sosWrapper, { width: svgSize, height: svgSize }]}>
          <Animated.View
            style={[
              styles.glowCircle,
              {
                width: svgSize,
                height: svgSize,
                borderRadius: svgSize / 2,
                backgroundColor: colors.primary,
              },
              glowStyle,
            ]}
          />
          <Svg
            width={svgSize}
            height={svgSize}
            style={[StyleSheet.absoluteFill as object, { zIndex: 0 }]}
          >
            <Circle
              cx={svgSize / 2}
              cy={svgSize / 2}
              r={circleR}
              stroke={colors.border}
              strokeWidth={strokeW}
              fill="none"
              strokeLinecap="round"
            />
            <AnimatedCircle
              cx={svgSize / 2}
              cy={svgSize / 2}
              r={circleR}
              stroke={colors.primary}
              strokeWidth={strokeW}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={circumference}
              animatedProps={animatedCircleProps}
              rotation="-90"
              origin={`${svgSize / 2}, ${svgSize / 2}`}
            />
          </Svg>

          <Animated.View
            style={[
              styles.sosInner,
              {
                width: innerSize,
                height: innerSize,
                borderRadius: innerSize / 2,
                backgroundColor:
                  isDisabled
                    ? colors.card
                    : sosState === "holding"
                    ? "#7C0000"
                    : "#3D0000",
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
              style={[
                styles.sosText,
                {
                  fontSize: sosTextSize,
                  color: isDisabled ? colors.mutedForeground : "#FFFFFF",
                },
              ]}
              maxFontSizeMultiplier={1}
            >
              {sosState === "triggered" ? "SENT" : sosState === "holding" ? "HOLD" : "SOS"}
            </Text>
            {sosState === "idle" && !isCooldown && (
              <Text
                style={[styles.holdHint, { color: colors.mutedForeground, fontSize: Math.round(svgSize * 0.052) }]}
                maxFontSizeMultiplier={1}
              >
                Hold to trigger
              </Text>
            )}
            {isCooldown && cooldownRemaining > 0 && (
              <Text
                style={[styles.holdHint, { color: colors.mutedForeground, fontSize: Math.round(svgSize * 0.052) }]}
                maxFontSizeMultiplier={1}
              >
                {Math.floor(cooldownRemaining / 60)}:{String(cooldownRemaining % 60).padStart(2, "0")}
              </Text>
            )}
          </Animated.View>
        </View>

        {sosState === "triggered" && cancelTimeLeft > 0 && (
          <TouchableOpacity
            style={[styles.cancelBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
            onPress={handleCancel}
          >
            <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>
              Cancel ({cancelTimeLeft}s)
            </Text>
          </TouchableOpacity>
        )}

        {sosState === "triggered" && cancelTimeLeft <= 0 && (
          <TouchableOpacity
            style={[styles.cancelBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
            onPress={handleReset}
          >
            <Text style={[styles.cancelBtnText, { color: colors.mutedForeground }]}>
              Done
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <View
        style={[
          styles.bottomHints,
          { paddingBottom: Math.max(bottomPad + 12, 24) },
        ]}
      >
        {sosState === "idle" && !isCooldown && !blockMessage && (
          <Text
            style={[styles.hintText, { color: colors.mutedForeground }]}
            maxFontSizeMultiplier={1.2}
          >
            Press and hold the SOS button for {HOLD_DURATION / 1000}s to trigger an emergency alert
          </Text>
        )}
        {isCooldown && (
          <Text
            style={[styles.hintText, { color: colors.mutedForeground }]}
            maxFontSizeMultiplier={1.2}
          >
            Please wait before triggering another alert
          </Text>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  menuBtn: { padding: 8, marginRight: 8 },
  topScroll: { flex: 0, maxHeight: "48%" },
  topArea: { paddingTop: 10, paddingBottom: 8, gap: 10 },
  statusCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  statusTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  statusSub: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },
  locationRowUi: { flexDirection: "row", alignItems: "center", gap: 4 },
  locationText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1 },
  communityAlertSentBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  communityAlertSentText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "#22C55E",
  },
  infoChip: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  infoChipText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 18 },
  centerArea: { flex: 1, alignItems: "center", justifyContent: "center", gap: 20 },
  sosWrapper: { alignItems: "center", justifyContent: "center", position: "relative" },
  glowCircle: { position: "absolute", zIndex: 0 },
  sosInner: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2.5,
    zIndex: 2,
    gap: 4,
    shadowColor: "#FF2D2D",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 8,
  },
  sosText: { fontFamily: "Inter_700Bold", letterSpacing: 4, color: "#FFFFFF" },
  holdHint: { fontFamily: "Inter_400Regular", color: "#999" },
  cancelBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 28,
    paddingVertical: 12,
  },
  cancelBtnText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  bottomHints: { alignItems: "center", paddingHorizontal: 32 },
  hintText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
  },
});
