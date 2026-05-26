import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { Tabs, router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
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

function buildDescription(real: string, type: string, injured: string) {
  if (real === "mistake") return { desc: "Alert triggered by mistake. Please disregard.", typeName: "Unknown" };
  const names: Record<string, string> = {
    road_accident: "Road Accident",
    medical: "Medical Emergency",
    fire: "Fire",
    other: "Emergency",
  };
  const typeName = names[type] ?? "Emergency";
  const injuredText =
    injured === "unsure" ? "" :
    injured === "1-2" ? " Reporter says 1–2 people may be injured." :
    " Reporter says 3 or more people may be injured.";
  return {
    desc: `${typeName} reported near your location.${injuredText} Please help only if safe.`,
    typeName,
  };
}

// ── Community Notify Section ──────────────────────────────────────────────────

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
        <Text style={commStyles.headerText}>Notify your communities?</Text>
        <Text style={[commStyles.optionalBadge, { color: colors.mutedForeground }]}>optional</Text>
      </View>
      <Text style={[commStyles.sub, { color: colors.mutedForeground }]}>
        Send alert to approved members of selected communities.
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
            <View style={[commStyles.checkbox, { borderColor: selected ? "#3B82F6" : colors.border, backgroundColor: selected ? "#3B82F6" : "transparent" }]}>
              {selected && <MaterialIcons name="check" size={12} color="#fff" />}
            </View>
            <Text style={[commStyles.communityName, { color: colors.foreground }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {uc.community.name}
            </Text>
            <Text style={[commStyles.communityType, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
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
        <MaterialIcons name="send" size={15} color={selectedIds.size > 0 ? "#fff" : colors.mutedForeground} />
        <Text style={[commStyles.sendBtnText, { color: selectedIds.size > 0 ? "#fff" : colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
          {sending ? "Sending..." : `Send to ${selectedIds.size > 0 ? selectedIds.size : ""} Communit${selectedIds.size !== 1 ? "ies" : "y"}`}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const commStyles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#3B82F6", flex: 1 },
  optionalBadge: { fontSize: 11, fontFamily: "Inter_400Regular" },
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

// ── Main Screen ───────────────────────────────────────────────────────────────

export default function EmergencyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { refreshHistory } = useApp();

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

  // ── Community notification state ───────────────────────────────────────────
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
      withSequence(withTiming(0.4, { duration: 900 }), withTiming(0.1, { duration: 900 })),
      -1,
      true,
    );
  }, [glowOpacity]);

  const glowOff = useCallback(() => {
    cancelAnimation(glowOpacity);
    glowOpacity.value = withTiming(0, { duration: 300 });
  }, [glowOpacity]);

  const animatedCircleProps = useAnimatedProps(
    () => ({ strokeDashoffset: circumShared.value * (1 - progress.value) }),
  );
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

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        lat = loc.coords.latitude;
        lng = loc.coords.longitude;
        locationText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      } else {
        setGpsError("Location permission denied. Alert sent without GPS coordinates.");
      }
    } catch {
      setGpsError("GPS unavailable. Please enable Location in Settings and try again.");
    }

    const event: EmergencyEvent = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 9),
      timestamp: Date.now(),
      latitude: lat,
      longitude: lng,
      locationText,
      status: "sent",
      type: "Unknown",
      description:
        "Emergency alert reported near your location. Someone may need urgent help. Please check only if it is safe.",
    };

    const { savedToCloud } = await createEmergencyEvent(event, deviceId);
    if (!savedToCloud && process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID) {
      setNetworkWarning(true);
    }

    await recordSOSTrigger();
    void refreshHistory();

    setCurrentEvent(event);
    setSosState("triggered");
    setCooldownUntil(Date.now() + COOLDOWN_DURATION_MS);
    glowPulse();

    // Load user's approved communities for optional community alert
    void getUserCommunities(deviceId).then((all) => {
      setMyCommunities(all.filter((uc) => uc.membership.status === "approved"));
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
  }, [deviceId, buttonScale, glowPulse, refreshHistory, resetCommunityState]);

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
    progress.value = withTiming(0, { duration: 300 });
  }, [currentEvent, glowOff, progress, refreshHistory, resetCommunityState]);

  const handleReset = useCallback(() => {
    glowOff();
    setSosState("idle");
    setCurrentEvent(null);
    setGpsError(null);
    setNetworkWarning(false);
    resetCommunityState();
    progress.value = withTiming(0, { duration: 300 });
    startCooldownTick(cooldownUntil);
  }, [glowOff, progress, cooldownUntil, startCooldownTick, resetCommunityState]);

  const handleVoiceComplete = useCallback(
    async (answers: Record<string, string>) => {
      setShowVoiceVerify(false);
      if (currentEvent) {
        const { desc, typeName } = buildDescription(
          answers.real ?? "yes", answers.type ?? "other", answers.injured ?? "unsure",
        );
        await updateEmergencyDescription(currentEvent.id, desc, typeName);
        void refreshHistory();
      }
    },
    [currentEvent, refreshHistory],
  );

  const handleSendCommunityAlerts = useCallback(async () => {
    if (!currentEvent || selectedCommunityIds.size === 0) return;
    setCommunityAlertSending(true);
    const result = await sendCommunityAlerts(
      currentEvent.id,
      Array.from(selectedCommunityIds),
      deviceId,
      currentEvent.latitude ?? 0,
      currentEvent.longitude ?? 0,
      currentEvent.description,
      currentEvent.type,
      currentEvent.timestamp,
    );
    setCommunityAlertSending(false);
    if (result.sent) {
      setCommunityAlertSent(true);
    }
  }, [currentEvent, selectedCommunityIds, deviceId]);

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
    sosState === "triggered" || sosState === "blocked" || !!gpsError || networkWarning;

  const showCommunitySection =
    sosState === "triggered" &&
    cancelTimeLeft <= 0 &&
    myCommunities.length > 0 &&
    !communityAlertSent;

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
            <TouchableOpacity style={styles.menuBtn} onPress={() => router.push("/emergency-history")}>
              <MaterialIcons name="more-vert" size={24} color={colors.mutedForeground} />
            </TouchableOpacity>
          ),
        }}
      />

      {(hasTopContent || showCommunitySection || communityAlertSent) && (
        <ScrollView
          style={styles.topScroll}
          contentContainerStyle={[styles.topArea, { paddingHorizontal: Math.max(16, screenW * 0.04) }]}
          showsVerticalScrollIndicator={false}
        >
          {sosState === "triggered" && currentEvent && (
            <View style={[styles.statusCard, { backgroundColor: "#0D0000", borderColor: colors.primary }]}>
              <View style={styles.statusRow}>
                <MaterialIcons name="send" size={16} color={colors.primary} />
                <Text style={[styles.statusTitle, { color: colors.primary }]}>Emergency alert sent</Text>
              </View>
              <Text style={[styles.statusSub, { color: colors.mutedForeground }]}>
                Nearby active volunteers notified
              </Text>
              <View style={styles.locationRow}>
                <MaterialIcons name="location-on" size={13} color={colors.mutedForeground} />
                <Text style={[styles.locationText, { color: colors.mutedForeground }]} numberOfLines={1}>
                  {currentEvent.locationText}
                </Text>
              </View>
            </View>
          )}

          {showCommunitySection && (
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
            <View style={[styles.communityAlertSentBadge, { backgroundColor: "#052e16", borderColor: "#22C55E" }]}>
              <MaterialIcons name="check-circle" size={14} color="#22C55E" />
              <Text style={styles.communityAlertSentText}>Community members notified</Text>
            </View>
          )}

          {sosState === "blocked" && blockMessage && (
            <View style={[styles.infoChip, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <MaterialIcons name="block" size={14} color={colors.mutedForeground} />
              <Text style={[styles.infoChipText, { color: colors.mutedForeground }]}>{blockMessage}</Text>
            </View>
          )}
          {gpsError && (
            <View style={[styles.infoChip, { backgroundColor: "#1A0A00", borderColor: "#F59E0B" }]}>
              <MaterialIcons name="location-off" size={14} color="#F59E0B" />
              <Text style={[styles.infoChipText, { color: "#F59E0B" }]}>{gpsError}</Text>
            </View>
          )}
          {networkWarning && (
            <View style={[styles.infoChip, { backgroundColor: "#0A1020", borderColor: "#3B82F6" }]}>
              <MaterialIcons name="wifi-off" size={14} color="#3B82F6" />
              <Text style={[styles.infoChipText, { color: "#3B82F6" }]}>
                No internet connection. Alert saved locally — sync will retry when online.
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
              { width: svgSize, height: svgSize, borderRadius: svgSize / 2, backgroundColor: colors.primary },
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
              transform={`rotate(-90, ${svgSize / 2}, ${svgSize / 2})`}
            />
          </Svg>
          <View style={[styles.buttonLayer, { width: svgSize, height: svgSize }]}>
            <Pressable onPressIn={handlePressIn} onPressOut={handlePressOut} disabled={isDisabled}>
              <Animated.View
                style={[
                  styles.sosButton,
                  {
                    width: innerSize,
                    height: innerSize,
                    borderRadius: innerSize / 2,
                    backgroundColor:
                      isDisabled
                        ? sosState === "triggered" ? "#7F1D1D" : colors.card
                        : "#991B1B",
                    borderColor: isDisabled ? colors.border : "#EF4444",
                  },
                  buttonAnimStyle,
                ]}
              >
                {sosState === "triggered" ? (
                  <MaterialIcons name="check" size={Math.round(innerSize * 0.32)} color="#FFFFFF" />
                ) : sosState === "blocked" || isCooldown ? (
                  <>
                    <Text style={[styles.cooldownNum, { fontSize: Math.round(innerSize * 0.24) }]}>
                      {cooldownRemaining}s
                    </Text>
                    <Text style={[styles.cooldownLabel, { color: colors.mutedForeground }]}>
                      {sosState === "blocked" ? "blocked" : "cooldown"}
                    </Text>
                  </>
                ) : sosState === "loading" ? (
                  <MaterialIcons name="hourglass-empty" size={Math.round(innerSize * 0.25)} color={colors.mutedForeground} />
                ) : (
                  <Text style={[styles.sosText, { fontSize: sosTextSize }]}>SOS</Text>
                )}
              </Animated.View>
            </Pressable>
          </View>
        </View>

        <View style={styles.hintArea}>
          {sosState === "idle" && !isCooldown && (
            <>
              <Text style={[styles.holdHint, { color: colors.mutedForeground }]}>
                Hold for 3 seconds to send emergency alert
              </Text>
              <Text style={[styles.warningHint, { color: colors.mutedForeground }]}>
                Use only for real emergencies.
              </Text>
            </>
          )}
          {sosState === "holding" && (
            <Text style={[styles.holdHint, { color: colors.foreground }]}>Keep holding...</Text>
          )}

          {sosState === "triggered" && cancelTimeLeft > 0 && (
            <TouchableOpacity
              style={[styles.cancelBtn, { borderColor: colors.primary }]}
              onPress={handleCancel}
            >
              <Text style={[styles.cancelText, { color: colors.primary }]}>
                Cancel accidental alert ({cancelTimeLeft}s)
              </Text>
            </TouchableOpacity>
          )}

          {sosState === "triggered" && cancelTimeLeft <= 0 && (
            <TouchableOpacity
              style={[styles.resetBtn, { borderColor: colors.border }]}
              onPress={handleReset}
            >
              <Text style={[styles.resetText, { color: colors.mutedForeground }]}>
                Back to Standby
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <Text
        style={[
          styles.disclaimer,
          { color: colors.mutedForeground, paddingBottom: bottomPad + 14, paddingHorizontal: screenW * 0.06 },
        ]}
        maxFontSizeMultiplier={1.2}
      >
        Fake or spam emergency alerts may stop real help from reaching people.
      </Text>

      <VoiceVerifyModal
        visible={showVoiceVerify}
        onComplete={handleVoiceComplete}
        onSkip={() => setShowVoiceVerify(false)}
        step={voiceStep}
        setStep={setVoiceStep}
        answers={voiceAnswers}
        setAnswers={setVoiceAnswers}
      />
    </KeyboardAvoidingView>
  );
}

function VoiceVerifyModal({
  visible,
  onComplete,
  onSkip,
  step,
  setStep,
  answers,
  setAnswers,
}: {
  visible: boolean;
  onComplete: (answers: Record<string, string>) => void;
  onSkip: () => void;
  step: number;
  setStep: (s: number) => void;
  answers: Record<string, string>;
  setAnswers: (a: Record<string, string>) => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const q = VOICE_QUESTIONS[step];

  const handleAnswer = (value: string) => {
    const updated = { ...answers, [q.id]: value };
    setAnswers(updated);
    if (value === "mistake") {
      onComplete(updated);
      setStep(0);
      setAnswers({});
      return;
    }
    if (step < VOICE_QUESTIONS.length - 1) {
      setStep(step + 1);
    } else {
      onComplete(updated);
      setStep(0);
      setAnswers({});
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent>
      <View style={voiceStyles.overlay}>
        <View
          style={[
            voiceStyles.sheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom + 24, 32),
            },
          ]}
        >
          <View style={voiceStyles.topRow}>
            <View style={voiceStyles.dots}>
              {VOICE_QUESTIONS.map((_, i) => (
                <View
                  key={i}
                  style={[
                    voiceStyles.dot,
                    { backgroundColor: i <= step ? colors.primary : colors.border },
                  ]}
                />
              ))}
            </View>
            <TouchableOpacity onPress={onSkip} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <Text style={[voiceStyles.skipText, { color: colors.mutedForeground }]}>Skip</Text>
            </TouchableOpacity>
          </View>
          <Text style={[voiceStyles.subTitle, { color: colors.mutedForeground }]}>
            Alert is sent. Help us understand better.
          </Text>
          <Text style={[voiceStyles.questionHindi, { color: colors.foreground }]}>{q.text}</Text>
          <Text style={[voiceStyles.questionEn, { color: colors.mutedForeground }]}>{q.sub}</Text>
          <View style={voiceStyles.options}>
            {q.options.map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={[
                  voiceStyles.optionBtn,
                  { borderColor: colors.border, backgroundColor: colors.background },
                ]}
                onPress={() => handleAnswer(opt.value)}
              >
                <Text style={[voiceStyles.optionText, { color: colors.foreground }]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const voiceStyles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.6)" },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 24,
    gap: 14,
  },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dots: { flexDirection: "row", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  skipText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  subTitle: { fontSize: 12, fontFamily: "Inter_400Regular" },
  questionHindi: { fontSize: 18, fontFamily: "Inter_600SemiBold", lineHeight: 26 },
  questionEn: { fontSize: 13, fontFamily: "Inter_400Regular" },
  options: { gap: 10, marginTop: 6 },
  optionBtn: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  optionText: { fontSize: 15, fontFamily: "Inter_500Medium" },
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  menuBtn: { padding: 8, marginRight: 8 },
  topScroll: { maxHeight: 300, flexShrink: 0 },
  topArea: { gap: 10, paddingTop: 10, paddingBottom: 6 },
  statusCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  statusTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  statusSub: { fontSize: 12, fontFamily: "Inter_400Regular" },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  locationText: { fontSize: 11, fontFamily: "Inter_400Regular", flex: 1 },
  communityAlertSentBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  communityAlertSentText: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#22C55E" },
  infoChip: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  infoChipText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 18 },
  centerArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
  },
  sosWrapper: { alignItems: "center", justifyContent: "center" },
  glowCircle: {
    position: "absolute",
    opacity: 0,
  },
  buttonLayer: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  sosButton: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    gap: 4,
  },
  sosText: { color: "#FFFFFF", fontFamily: "Inter_700Bold", letterSpacing: 4 },
  cooldownNum: { color: "#FFFFFF", fontFamily: "Inter_700Bold" },
  cooldownLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  hintArea: { alignItems: "center", gap: 8 },
  holdHint: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center" },
  warningHint: { fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center" },
  cancelBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
  },
  cancelText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  resetBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
  },
  resetText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  disclaimer: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 18,
  },
});
