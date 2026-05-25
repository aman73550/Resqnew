import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { Tabs, router } from "expo-router";
import { MaterialIcons, Feather } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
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

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SVG_SIZE = 240;
const STROKE_WIDTH = 12;
const RADIUS = SVG_SIZE / 2 - STROKE_WIDTH - 4;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const INNER_SIZE = 164;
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
): { desc: string; typeName: string } {
  if (real === "mistake") {
    return {
      desc: "Alert triggered by mistake. Please disregard.",
      typeName: "Unknown",
    };
  }
  const typeNames: Record<string, string> = {
    road_accident: "Road Accident",
    medical: "Medical Emergency",
    fire: "Fire",
    other: "Emergency",
  };
  const typeName = typeNames[type] ?? "Emergency";
  const injuredText =
    injured === "unsure"
      ? ""
      : injured === "1-2"
        ? " Reporter says 1–2 people may be injured."
        : " Reporter says 3 or more people may be injured.";
  return {
    desc: `${typeName} reported near your location.${injuredText} Please help only if safe. Location attached.`,
    typeName,
  };
}

export default function EmergencyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { refreshHistory } = useApp();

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

  const progress = useSharedValue(0);
  const buttonScale = useSharedValue(1);
  const glowOpacity = useSharedValue(0);
  const cancelTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cooldownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    void initTrustState();
  }, []);

  const initTrustState = async () => {
    const [result, id] = await Promise.all([canTriggerSOS(), getDeviceId()]);
    setDeviceId(id);
    const result2 = result;
    if (!result2.allowed) {
      if (result2.cooldownUntil) {
        setCooldownUntil(result2.cooldownUntil);
        startCooldownTick(result2.cooldownUntil);
      }
      setBlockMessage(result2.reason ?? null);
      setSosState(result2.cooldownUntil ? "idle" : "blocked");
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
      withSequence(withTiming(0.45, { duration: 900 }), withTiming(0.1, { duration: 900 })),
      -1,
      true,
    );
  }, [glowOpacity]);

  const glowOff = useCallback(() => {
    cancelAnimation(glowOpacity);
    glowOpacity.value = withTiming(0, { duration: 300 });
  }, [glowOpacity]);

  const animatedCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRCUMFERENCE * (1 - progress.value),
  }));

  const buttonAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value }],
  }));

  const glowStyle = useAnimatedStyle(() => ({ opacity: glowOpacity.value }));

  const triggerEmergency = useCallback(async () => {
    buttonScale.value = withSpring(1);
    if (Platform.OS !== "web") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }

    setGpsError(null);
    setNetworkWarning(false);

    let lat: number | null = null;
    let lng: number | null = null;
    let locationText = "Location unavailable";

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        lat = loc.coords.latitude;
        lng = loc.coords.longitude;
        locationText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      } else {
        setGpsError("Location permission denied. Alert sent without GPS.");
      }
    } catch {
      setGpsError("Could not get GPS. Turn on Location in Settings.");
    }

    const event: EmergencyEvent = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      latitude: lat,
      longitude: lng,
      locationText,
      status: "sent",
      type: "Unknown",
      description:
        "Emergency alert reported near your location. Someone may need urgent help. Please check only if it is safe. Location attached.",
    };

    const { savedToCloud } = await createEmergencyEvent(event, deviceId);
    if (!savedToCloud && !isFirebaseNotConfigured()) {
      setNetworkWarning(true);
    }

    await recordSOSTrigger();
    void refreshHistory();

    setCurrentEvent(event);
    setSosState("triggered");

    const until = Date.now() + COOLDOWN_DURATION_MS;
    setCooldownUntil(until);
    glowPulse();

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
  }, [buttonScale, glowPulse, refreshHistory]);

  function isFirebaseNotConfigured() {
    return !process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
  }

  const handlePressIn = useCallback(() => {
    if (sosState !== "idle" || Date.now() < cooldownUntil) return;
    setSosState("holding");
    if (Platform.OS !== "web") {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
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
    progress.value = withTiming(0, { duration: 300 });
  }, [cancelEmergencyEvent, currentEvent, glowOff, progress, refreshHistory]);

  const handleReset = useCallback(() => {
    glowOff();
    setSosState("idle");
    setCurrentEvent(null);
    setGpsError(null);
    setNetworkWarning(false);
    progress.value = withTiming(0, { duration: 300 });
    startCooldownTick(cooldownUntil);
  }, [glowOff, progress, cooldownUntil, startCooldownTick]);

  const handleVoiceComplete = useCallback(
    async (answers: Record<string, string>) => {
      setShowVoiceVerify(false);
      if (currentEvent) {
        const { desc, typeName } = buildDescription(
          answers.real ?? "yes",
          answers.type ?? "other",
          answers.injured ?? "unsure",
        );
        await updateEmergencyDescription(currentEvent.id, desc, typeName);
        void refreshHistory();
      }
    },
    [currentEvent, refreshHistory],
  );

  const isCooldown = Date.now() < cooldownUntil && sosState !== "triggered";
  const isDisabled = sosState === "triggered" || sosState === "blocked" || isCooldown;
  const bottomPad = Platform.OS === "web" ? 34 : 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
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

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPad + 16 }]}
        scrollEnabled={false}
      >
        {sosState === "triggered" && (
          <View style={styles.statusBlock}>
            <View style={styles.statusRow}>
              <MaterialIcons name="send" size={18} color={colors.primary} />
              <Text style={[styles.statusTitle, { color: colors.primary }]}>
                Emergency alert sent
              </Text>
            </View>
            <Text style={[styles.statusSub, { color: colors.mutedForeground }]}>
              Nearby active volunteers notified
            </Text>
            {currentEvent && (
              <View style={styles.locationRow}>
                <MaterialIcons name="location-on" size={14} color={colors.mutedForeground} />
                <Text style={[styles.locationText, { color: colors.mutedForeground }]}>
                  {currentEvent.locationText}
                </Text>
              </View>
            )}
          </View>
        )}

        {sosState === "blocked" && blockMessage && (
          <View
            style={[styles.blockedCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <MaterialIcons name="block" size={16} color={colors.mutedForeground} />
            <Text style={[styles.blockedText, { color: colors.mutedForeground }]}>
              {blockMessage}
            </Text>
          </View>
        )}

        {gpsError && (
          <View
            style={[styles.errorCard, { backgroundColor: "#1A0A00", borderColor: "#F59E0B" }]}
          >
            <MaterialIcons name="location-off" size={15} color="#F59E0B" />
            <Text style={[styles.errorCardText, { color: "#F59E0B" }]}>{gpsError}</Text>
          </View>
        )}

        {networkWarning && (
          <View
            style={[styles.errorCard, { backgroundColor: "#0A1A0A", borderColor: "#3B82F6" }]}
          >
            <MaterialIcons name="wifi-off" size={15} color="#3B82F6" />
            <Text style={[styles.errorCardText, { color: "#3B82F6" }]}>
              No internet connection. Alert saved locally. Sync will retry when online.
            </Text>
          </View>
        )}

        <View style={styles.sosWrapper}>
          <Animated.View
            style={[styles.glowCircle, { backgroundColor: colors.primary }, glowStyle]}
          />
          <Svg
            width={SVG_SIZE}
            height={SVG_SIZE}
            style={[StyleSheet.absoluteFill as object, { zIndex: 0 }]}
          >
            <Circle
              cx={SVG_SIZE / 2}
              cy={SVG_SIZE / 2}
              r={RADIUS}
              stroke={colors.border}
              strokeWidth={STROKE_WIDTH}
              fill="none"
              strokeLinecap="round"
            />
            <AnimatedCircle
              cx={SVG_SIZE / 2}
              cy={SVG_SIZE / 2}
              r={RADIUS}
              stroke={colors.primary}
              strokeWidth={STROKE_WIDTH}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              animatedProps={animatedCircleProps}
              transform={`rotate(-90, ${SVG_SIZE / 2}, ${SVG_SIZE / 2})`}
            />
          </Svg>
          <View style={styles.buttonLayer}>
            <Pressable onPressIn={handlePressIn} onPressOut={handlePressOut} disabled={isDisabled}>
              <Animated.View
                style={[
                  styles.sosButton,
                  {
                    backgroundColor: isDisabled
                      ? sosState === "triggered"
                        ? "#7F1D1D"
                        : colors.card
                      : "#991B1B",
                    borderColor: isDisabled ? colors.border : "#EF4444",
                  },
                  buttonAnimStyle,
                ]}
              >
                {sosState === "triggered" ? (
                  <MaterialIcons name="check" size={52} color="#FFFFFF" />
                ) : sosState === "blocked" || isCooldown ? (
                  <>
                    <Text style={styles.cooldownNum}>{cooldownRemaining}s</Text>
                    <Text style={[styles.cooldownLabel, { color: colors.mutedForeground }]}>
                      {sosState === "blocked" ? "blocked" : "cooldown"}
                    </Text>
                  </>
                ) : sosState === "loading" ? (
                  <MaterialIcons name="hourglass-empty" size={40} color={colors.mutedForeground} />
                ) : (
                  <Text style={styles.sosText}>SOS</Text>
                )}
              </Animated.View>
            </Pressable>
          </View>
        </View>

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
      </ScrollView>

      <Text
        style={[
          styles.disclaimer,
          { color: colors.mutedForeground, paddingBottom: Math.max(bottomPad + 12, 20) },
        ]}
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
    </View>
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
    <Modal visible={visible} transparent animationType="slide">
      <View style={voiceStyles.overlay}>
        <View style={[voiceStyles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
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
            <TouchableOpacity onPress={onSkip}>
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
                style={[voiceStyles.optionBtn, { borderColor: colors.border, backgroundColor: colors.background }]}
                onPress={() => handleAnswer(opt.value)}
              >
                <Text style={[voiceStyles.optionText, { color: colors.foreground }]}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const voiceStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 24,
    paddingBottom: 40,
    gap: 16,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dots: { flexDirection: "row", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  skipText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  subTitle: { fontSize: 13, fontFamily: "Inter_400Regular" },
  questionHindi: { fontSize: 17, fontFamily: "Inter_600SemiBold", lineHeight: 26 },
  questionEn: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: -8 },
  options: { gap: 10, marginTop: 4 },
  optionBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  optionText: { fontSize: 15, fontFamily: "Inter_500Medium" },
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    gap: 0,
  },
  statusBlock: { alignItems: "center", marginBottom: 28, gap: 6 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  statusTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  statusSub: { fontSize: 13, fontFamily: "Inter_400Regular" },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  locationText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  blockedCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 14,
    marginBottom: 20,
    maxWidth: 320,
  },
  blockedText: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 19 },
  errorCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    marginBottom: 16,
    maxWidth: 320,
    width: "100%",
  },
  errorCardText: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 19 },
  sosWrapper: {
    width: SVG_SIZE,
    height: SVG_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  glowCircle: {
    position: "absolute",
    width: SVG_SIZE,
    height: SVG_SIZE,
    borderRadius: SVG_SIZE / 2,
  },
  buttonLayer: {
    position: "absolute",
    width: SVG_SIZE,
    height: SVG_SIZE,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  sosButton: {
    width: INNER_SIZE,
    height: INNER_SIZE,
    borderRadius: INNER_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  sosText: { fontSize: 42, fontFamily: "Inter_700Bold", color: "#FFFFFF", letterSpacing: 5 },
  cooldownNum: { fontSize: 38, fontFamily: "Inter_700Bold", color: "#FFFFFF" },
  cooldownLabel: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: -4 },
  holdHint: { marginTop: 28, fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
  warningHint: { marginTop: 6, fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center", opacity: 0.6 },
  cancelBtn: {
    marginTop: 28,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
  },
  cancelText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  resetBtn: {
    marginTop: 28,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
  },
  resetText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  menuBtn: { padding: 8, marginRight: 8 },
  disclaimer: {
    textAlign: "center",
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    paddingHorizontal: 20,
  },
});
