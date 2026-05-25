import { router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

const PRESET_AMOUNTS = [10, 50, 100, 500];

export default function DonateScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<number | null>(null);
  const [custom, setCustom] = useState("");

  const topPad = Platform.OS === "web" ? 67 + insets.top : insets.top;

  const effectiveAmount = custom.length > 0 ? parseFloat(custom) : selected;

  const handleProceed = () => {
    if (!effectiveAmount || isNaN(effectiveAmount) || effectiveAmount <= 0) {
      Alert.alert("Select Amount", "Please select or enter a donation amount.");
      return;
    }
    Alert.alert(
      "Thank You",
      `Payment integration coming soon.\nYour intended donation of ₹${effectiveAmount} will help keep this service running.`,
      [{ text: "OK" }],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: topPad + 16,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <MaterialIcons name="arrow-back" size={24} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.foreground }]}>Support the Mission</Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.body,
          { paddingBottom: Math.max(insets.bottom + 32, 48) },
        ]}
      >
        <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <MaterialIcons name="favorite" size={32} color={colors.primary} />
          <Text style={[styles.heroTitle, { color: colors.foreground }]}>
            Every rupee matters
          </Text>
          <Text style={[styles.heroDesc, { color: colors.mutedForeground }]}>
            This app runs to help people in emergency situations. You can donate any amount to keep
            this service running. No forced payment. No ads.
          </Text>
        </View>

        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
          CHOOSE AMOUNT
        </Text>

        <View style={styles.grid}>
          {PRESET_AMOUNTS.map((amt) => {
            const isActive = selected === amt && custom.length === 0;
            return (
              <TouchableOpacity
                key={amt}
                style={[
                  styles.amountBtn,
                  {
                    backgroundColor: isActive ? colors.primary : colors.card,
                    borderColor: isActive ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => {
                  setSelected(amt);
                  setCustom("");
                }}
              >
                <Text
                  style={[
                    styles.amountText,
                    { color: isActive ? colors.primaryForeground : colors.foreground },
                  ]}
                >
                  ₹{amt}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.sectionLabel, { color: colors.mutedForeground, marginTop: 8 }]}>
          CUSTOM AMOUNT
        </Text>

        <View
          style={[
            styles.inputWrap,
            {
              backgroundColor: colors.card,
              borderColor: custom.length > 0 ? colors.primary : colors.border,
            },
          ]}
        >
          <Text style={[styles.rupee, { color: colors.foreground }]}>₹</Text>
          <TextInput
            style={[styles.input, { color: colors.foreground }]}
            placeholder="Enter amount"
            placeholderTextColor={colors.mutedForeground}
            keyboardType="numeric"
            value={custom}
            onChangeText={(v) => {
              setCustom(v);
              if (v.length > 0) setSelected(null);
            }}
          />
        </View>

        <TouchableOpacity
          style={[
            styles.proceedBtn,
            {
              backgroundColor:
                effectiveAmount && !isNaN(effectiveAmount) && effectiveAmount > 0
                  ? colors.primary
                  : colors.card,
              borderColor:
                effectiveAmount && !isNaN(effectiveAmount) && effectiveAmount > 0
                  ? colors.primary
                  : colors.border,
            },
          ]}
          onPress={handleProceed}
        >
          <Text
            style={[
              styles.proceedText,
              {
                color:
                  effectiveAmount && !isNaN(effectiveAmount) && effectiveAmount > 0
                    ? colors.primaryForeground
                    : colors.mutedForeground,
              },
            ]}
          >
            {effectiveAmount && !isNaN(effectiveAmount) && effectiveAmount > 0
              ? `Donate ₹${effectiveAmount}`
              : "Select an amount"}
          </Text>
        </TouchableOpacity>

        <Text style={[styles.note, { color: colors.mutedForeground }]}>
          Donation is completely optional. This app will remain free forever.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  title: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
  },
  body: {
    padding: 20,
    gap: 16,
  },
  heroCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  heroTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  heroDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1.5,
    marginBottom: -4,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  amountBtn: {
    flex: 1,
    minWidth: "40%",
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  amountText: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
  },
  rupee: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
  },
  input: {
    flex: 1,
    fontSize: 18,
    fontFamily: "Inter_400Regular",
  },
  proceedBtn: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 18,
    alignItems: "center",
    marginTop: 4,
  },
  proceedText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  note: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 18,
  },
});
