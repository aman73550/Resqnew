import { router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

const PRESET_AMOUNTS = [10, 50, 100, 500];

const IMPACT_ITEMS = [
  { icon: "notifications-active", label: "Sends 500 emergency alerts" },
  { icon: "location-on", label: "Tracks 1 month of GPS pings" },
  { icon: "groups", label: "Supports 10 community networks" },
];

export default function DonateScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const [selected, setSelected] = useState<number | null>(null);
  const [custom, setCustom] = useState("");

  const hPad = Math.max(16, Math.round(screenW * 0.05));

  const effectiveAmount = custom.length > 0 ? parseFloat(custom) : selected;
  const isValidAmount = !!(effectiveAmount && !isNaN(effectiveAmount) && effectiveAmount > 0);

  const handleProceed = () => {
    if (!isValidAmount) {
      Alert.alert("Select Amount", "Please select or enter a donation amount.");
      return;
    }
    Alert.alert(
      "Thank You 🙏",
      `Payment integration coming soon.\nYour intended donation of ₹${effectiveAmount} will help keep this service running.`,
      [{ text: "OK" }],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 14, paddingHorizontal: hPad, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <MaterialIcons name="arrow-back" size={24} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.foreground }]} maxFontSizeMultiplier={1.2}>
          Support ResQ
        </Text>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          contentContainerStyle={[styles.body, { paddingHorizontal: hPad, paddingBottom: Math.max(insets.bottom + 40, 56) }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Hero card */}
          <View style={[styles.heroCard, { backgroundColor: "#1A0000", borderColor: colors.primary }]}>
            <View style={styles.heroIconRow}>
              <MaterialIcons name="favorite" size={28} color={colors.primary} />
            </View>
            <Text style={[styles.heroTitle, { color: colors.foreground }]} maxFontSizeMultiplier={1.2}>
              Har rupaya madad karta hai
            </Text>
            <Text style={[styles.heroDesc, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.2}>
              Yeh app emergency mein logon ki madad karta hai. Koi fee nahi, koi ads nahi — hamesha free rahega.
            </Text>
          </View>

          {/* Impact row */}
          <View style={[styles.impactRow, { borderColor: colors.border }]}>
            {IMPACT_ITEMS.map((item, idx) => (
              <View key={idx} style={[styles.impactItem, idx < IMPACT_ITEMS.length - 1 && { borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: colors.border }]}>
                <MaterialIcons name={item.icon as React.ComponentProps<typeof MaterialIcons>["name"]} size={20} color={colors.primary} />
                <Text style={[styles.impactLabel, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0} textBreakStrategy="simple">
                  {item.label}
                </Text>
              </View>
            ))}
          </View>

          {/* Amount section */}
          <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
            AMOUNT CHOOSE KAREIN
          </Text>

          <View style={styles.grid}>
            {PRESET_AMOUNTS.map((amt) => {
              const isActive = selected === amt && custom.length === 0;
              return (
                <TouchableOpacity
                  key={amt}
                  style={[
                    styles.amountBtn,
                    { backgroundColor: isActive ? colors.primary : colors.card, borderColor: isActive ? colors.primary : colors.border },
                  ]}
                  onPress={() => { setSelected(amt); setCustom(""); }}
                  accessibilityLabel={`Donate ₹${amt}`}
                >
                  <Text style={[styles.amountText, { color: isActive ? "#fff" : colors.foreground }]} maxFontSizeMultiplier={1.2}>
                    ₹{amt}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Custom amount */}
          <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
            CUSTOM AMOUNT
          </Text>

          <View style={[styles.inputWrap, { backgroundColor: colors.card, borderColor: custom.length > 0 ? colors.primary : colors.border }]}>
            <Text style={[styles.rupee, { color: colors.foreground }]}>₹</Text>
            <TextInput
              style={[styles.input, { color: colors.foreground }]}
              placeholder="Koi bhi amount"
              placeholderTextColor={colors.mutedForeground}
              keyboardType="numeric"
              returnKeyType="done"
              value={custom}
              onChangeText={(v) => { setCustom(v); if (v.length > 0) setSelected(null); }}
            />
          </View>

          {/* Proceed button */}
          <TouchableOpacity
            style={[
              styles.proceedBtn,
              { backgroundColor: isValidAmount ? colors.primary : colors.card, borderColor: isValidAmount ? colors.primary : colors.border },
            ]}
            onPress={handleProceed}
          >
            <MaterialIcons name="volunteer-activism" size={18} color={isValidAmount ? "#fff" : colors.mutedForeground} />
            <Text style={[styles.proceedText, { color: isValidAmount ? "#fff" : colors.mutedForeground }]} maxFontSizeMultiplier={1.2}>
              {isValidAmount ? `₹${effectiveAmount} Donate Karein` : "Amount select karein"}
            </Text>
          </TouchableOpacity>

          <Text style={[styles.note, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.2}>
            Donation bilkul optional hai. Yeh app hamesha free rahega. 💛
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  backBtn: { padding: 4 },
  title: { fontSize: 18, fontFamily: "Inter_600SemiBold", flex: 1 },
  body: { gap: 18, paddingTop: 20 },
  heroCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 22,
    alignItems: "center",
    gap: 12,
  },
  heroIconRow: {
    width: 56, height: 56,
    borderRadius: 28,
    backgroundColor: "#3D0000",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  heroDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  impactRow: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: 14,
    overflow: "hidden",
  },
  impactItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 8,
    gap: 8,
  },
  impactLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 16,
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1.4,
    marginBottom: -6,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  amountBtn: {
    width: "47%",
    paddingVertical: 18,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  amountText: { fontSize: 20, fontFamily: "Inter_700Bold" },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
    minHeight: 56,
  },
  rupee: { fontSize: 20, fontFamily: "Inter_700Bold" },
  input: { flex: 1, fontSize: 20, fontFamily: "Inter_400Regular" },
  proceedBtn: {
    borderRadius: 14,
    borderWidth: 1.5,
    paddingVertical: 17,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  proceedText: { fontSize: 16, fontFamily: "Inter_700Bold" },
  note: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
  },
});
