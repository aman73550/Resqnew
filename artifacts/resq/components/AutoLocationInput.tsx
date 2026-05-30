import * as Location from "expo-location";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { getCityArea } from "@/services/locationService";

interface Props {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  placeholder?: string;
}

export default function AutoLocationInput({
  value,
  onChange,
  label = "YOUR AREA",
  placeholder = "e.g. Sector 18, Noida, UP",
}: Props) {
  const colors = useColors();
  const [autoOn, setAutoOn] = useState(true);
  const [fetching, setFetching] = useState(false);
  const hasFetched = useRef(false);

  const detect = useCallback(async () => {
    setFetching(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const area = await getCityArea(loc.coords.latitude, loc.coords.longitude);
        if (area) onChange(area);
      }
    } catch {}
    setFetching(false);
  }, [onChange]);

  useEffect(() => {
    if (autoOn && !hasFetched.current) {
      hasFetched.current = true;
      void detect();
    }
  }, [autoOn, detect]);

  const handleToggle = useCallback(() => {
    const next = !autoOn;
    setAutoOn(next);
    if (next) {
      hasFetched.current = false;
      void detect().then(() => { hasFetched.current = true; });
    }
  }, [autoOn, detect]);

  const isLocked = autoOn;

  return (
    <View style={styles.wrapper}>
      {/* Label row */}
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
          {label}
        </Text>

        <TouchableOpacity
          style={[
            styles.toggle,
            {
              backgroundColor: autoOn ? "#052e16" : colors.card,
              borderColor: autoOn ? "#16A34A" : colors.border,
            },
          ]}
          onPress={handleToggle}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.checkbox,
              {
                backgroundColor: autoOn ? "#22C55E" : "transparent",
                borderColor: autoOn ? "#22C55E" : colors.mutedForeground,
              },
            ]}
          >
            {autoOn && (
              <MaterialIcons name="check" size={10} color="#fff" />
            )}
          </View>
          <MaterialIcons
            name="my-location"
            size={12}
            color={autoOn ? "#22C55E" : colors.mutedForeground}
          />
          <Text
            style={[styles.toggleText, { color: autoOn ? "#22C55E" : colors.mutedForeground }]}
            maxFontSizeMultiplier={1.0}
          >
            {autoOn ? "Auto GPS" : "Manually likhein"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Input box */}
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: isLocked ? colors.card + "88" : colors.card,
            borderColor: isLocked ? "#16A34A" : colors.border,
            opacity: isLocked ? 0.75 : 1,
          },
        ]}
      >
        {fetching ? (
          <ActivityIndicator size="small" color={colors.primary} style={styles.icon} />
        ) : (
          <MaterialIcons
            name={isLocked ? "location-on" : "edit-location"}
            size={16}
            color={isLocked ? "#22C55E" : colors.mutedForeground}
            style={styles.icon}
          />
        )}

        <TextInput
          style={[styles.input, { color: isLocked ? colors.mutedForeground : colors.foreground }]}
          placeholder={fetching ? "GPS se detect ho raha hai…" : placeholder}
          placeholderTextColor={colors.mutedForeground}
          value={value}
          onChangeText={isLocked ? undefined : onChange}
          editable={!isLocked}
          maxLength={80}
          returnKeyType="done"
          maxFontSizeMultiplier={1.1}
        />

        {isLocked && !fetching && value.length > 0 && (
          <View style={[styles.detectedBadge, { backgroundColor: "#052e16", borderColor: "#16A34A" }]}>
            <Text style={styles.detectedText} maxFontSizeMultiplier={1.0}>Detected</Text>
          </View>
        )}
      </View>

      {/* Hint */}
      <Text style={[styles.hint, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
        {isLocked
          ? "GPS se apki location automatically fill ho gayi. Untick karein manually likhne ke liye."
          : "Auto-detect hata diya. Neeche apna area likhein."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 8 },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1.4,
  },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  checkbox: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 13,
    gap: 8,
    minHeight: 50,
  },
  icon: { flexShrink: 0 },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    padding: 0,
  },
  detectedBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  detectedText: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    color: "#22C55E",
  },
  hint: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    lineHeight: 17,
  },
});
