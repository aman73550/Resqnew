import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { Tabs, router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useRef, useState } from "react";
import {
  Platform,
  Pressable,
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

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SVG_SIZE = 240;
const STROKE_WIDTH = 12;
const RADIUS = SVG_SIZE / 2 - STROKE_WIDTH - 4;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const INNER_SIZE = 164;
const HOLD_DURATION = 3000;
const COOLDOWN_MS = 60000;
const CANCEL_WINDOW_MS = 5000;

type SOSState = "idle" | "holding" | "triggered";

export default function EmergencyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { addEmergencyEvent, cancelEmergencyEvent } = useApp();

  const [sosState, setSosState] = useState<SOSState>("idle");
  const [currentEvent, setCurrentEvent] = useState<EmergencyEvent | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cancelTimeLeft, setCancelTimeLeft] = useState(CANCEL_WINDOW_MS / 1000);

  const progress = useSharedValue(0);
  const buttonScale = useSharedValue(1);
  const glowOpacity = useSharedValue(0);
  const cancelTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cooldownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const animatedCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRCUMFERENCE * (1 - progress.value),
  }));

  const buttonAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value }],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  const startGlowPulse = useCallback(() => {
    glowOpacity.value = withRepeat(
      withSequence(
        withTiming(0.45, { duration: 900 }),
        withTiming(0.1, { duration: 900 }),
      ),
      -1,
      true,
    );
  }, [glowOpacity]);

  const stopGlow = useCallback(() => {
    cancelAnimation(glowOpacity);
    glowOpacity.value = withTiming(0, { duration: 300 });
  }, [glowOpacity]);

  const triggerEmergency = useCallback(async () => {
    buttonScale.value = withSpring(1);
    if (Platform.OS !== "web") {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }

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
      }
    } catch {}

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

    await addEmergencyEvent(event);
    setCurrentEvent(event);
    setSosState("triggered");

    const until = Date.now() + COOLDOWN_MS;
    setCooldownUntil(until);

    startGlowPulse();

    let timeLeft = CANCEL_WINDOW_MS / 1000;
    setCancelTimeLeft(timeLeft);
    if (cancelTimerRef.current) clearInterval(cancelTimerRef.current);
    cancelTimerRef.current = setInterval(() => {
      timeLeft -= 1;
      setCancelTimeLeft(timeLeft);
      if (timeLeft <= 0 && cancelTimerRef.current) {
        clearInterval(cancelTimerRef.current);
      }
    }, 1000);
  }, [addEmergencyEvent, buttonScale, startGlowPulse]);

  const handlePressIn = useCallback(() => {
    if (sosState !== "idle" || Date.now() < cooldownUntil) return;
    setSosState("holding");
    if (Platform.OS !== "web") {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
    buttonScale.value = withSpring(0.94, { damping: 20 });
    glowOpacity.value = withTiming(0.2, { duration: 200 });
    progress.value = withTiming(
      1,
      { duration: HOLD_DURATION, easing: Easing.linear },
      (finished) => {
        if (finished) {
          runOnJS(triggerEmergency)();
        }
      },
    );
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
    if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current);
    stopGlow();
    if (currentEvent) {
      await cancelEmergencyEvent(currentEvent.id);
    }
    setSosState("idle");
    setCurrentEvent(null);
    setCooldownUntil(0);
    progress.value = withTiming(0, { duration: 300 });
  }, [cancelEmergencyEvent, currentEvent, progress, stopGlow]);

  const handleReset = useCallback(() => {
    if (cancelTimerRef.current) clearInterval(cancelTimerRef.current);
    stopGlow();
    setSosState("idle");
    setCurrentEvent(null);
    progress.value = withTiming(0, { duration: 300 });
  }, [progress, stopGlow]);

  const isCooldown = Date.now() < cooldownUntil;
  const isDisabled = sosState === "triggered" || isCooldown;
  const cooldownRemaining = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));

  const topPad = Platform.OS === "web" ? 67 + insets.top : insets.top;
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

      <View style={[styles.content, { paddingBottom: bottomPad }]}>
        {sosState === "triggered" && (
          <View style={styles.statusBlock}>
            <View style={styles.statusRow}>
              <MaterialIcons name="send" size={18} color={colors.primary} />
              <Text style={[styles.statusTitle, { color: colors.primary }]}>
                Emergency alert sent
              </Text>
            </View>
            <Text style={[styles.statusSub, { color: colors.mutedForeground }]}>
              Finding nearby active volunteers...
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

        <View style={styles.sosWrapper}>
          <Animated.View
            style={[
              styles.glowCircle,
              { backgroundColor: colors.primary },
              glowStyle,
            ]}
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
            <Pressable
              onPressIn={handlePressIn}
              onPressOut={handlePressOut}
              disabled={isDisabled}
            >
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
                ) : isCooldown ? (
                  <>
                    <Text style={styles.cooldownNum}>{cooldownRemaining}s</Text>
                    <Text style={[styles.cooldownLabel, { color: colors.mutedForeground }]}>
                      cooldown
                    </Text>
                  </>
                ) : (
                  <Text style={styles.sosText}>SOS</Text>
                )}
              </Animated.View>
            </Pressable>
          </View>
        </View>

        {sosState === "idle" && !isCooldown && (
          <Text style={[styles.holdHint, { color: colors.mutedForeground }]}>
            Hold for 3 seconds to send emergency alert
          </Text>
        )}
        {sosState === "holding" && (
          <Text style={[styles.holdHint, { color: colors.foreground }]}>
            Keep holding...
          </Text>
        )}
        {isCooldown && sosState !== "triggered" && (
          <Text style={[styles.holdHint, { color: colors.mutedForeground }]}>
            Alert sent. Cooldown active.
          </Text>
        )}

        {sosState === "triggered" && cancelTimeLeft > 0 && (
          <TouchableOpacity
            style={[styles.cancelBtn, { borderColor: colors.primary }]}
            onPress={handleCancel}
          >
            <Text style={[styles.cancelText, { color: colors.primary }]}>
              Cancel ({cancelTimeLeft}s)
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

      <Text
        style={[
          styles.disclaimer,
          { color: colors.mutedForeground, paddingBottom: Math.max(bottomPad + 12, 20) },
        ]}
      >
        Use SOS only for real emergencies.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  statusBlock: {
    alignItems: "center",
    marginBottom: 36,
    gap: 6,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  statusSub: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  locationText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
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
  sosText: {
    fontSize: 42,
    fontFamily: "Inter_700Bold",
    color: "#FFFFFF",
    letterSpacing: 5,
  },
  cooldownNum: {
    fontSize: 38,
    fontFamily: "Inter_700Bold",
    color: "#FFFFFF",
  },
  cooldownLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: -4,
  },
  holdHint: {
    marginTop: 28,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  cancelBtn: {
    marginTop: 28,
    paddingHorizontal: 28,
    paddingVertical: 11,
    borderRadius: 24,
    borderWidth: 1,
  },
  cancelText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  resetBtn: {
    marginTop: 28,
    paddingHorizontal: 28,
    paddingVertical: 11,
    borderRadius: 24,
    borderWidth: 1,
  },
  resetText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  menuBtn: {
    padding: 8,
    marginRight: 8,
  },
  disclaimer: {
    textAlign: "center",
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    paddingHorizontal: 24,
  },
});
