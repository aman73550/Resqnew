import { router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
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
import { getDeviceId } from "@/services/deviceService";
import { requestJoinCommunity, type Community } from "@/services/communityService";

const WEB_HEADER_OFFSET = 67;

export default function JoinCommunityScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const topPad = Platform.OS === "web" ? WEB_HEADER_OFFSET + insets.top : insets.top;
  const hPad = Math.max(16, Math.round(screenW * 0.05));

  const [code, setCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState<Community | null>(null);

  const handleJoin = async () => {
    setError("");
    const trimmed = code.trim().toUpperCase();
    if (trimmed.length !== 6) {
      setError("Invite code must be 6 characters.");
      return;
    }
    setLoading(true);
    const deviceId = await getDeviceId();
    const result = await requestJoinCommunity(trimmed, deviceId, displayName.trim() || "Member");
    setLoading(false);
    if (!result.success) {
      setError(result.error ?? "Something went wrong.");
    } else {
      setJoined(result.community ?? null);
    }
  };

  if (joined) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.header,
            {
              paddingTop: topPad + 14,
              paddingHorizontal: hPad,
              borderBottomColor: colors.border,
            },
          ]}
        >
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <MaterialIcons name="arrow-back" size={24} color={colors.foreground} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>Join Community</Text>
        </View>

        <View style={styles.successWrap}>
          <View style={[styles.successCard, { backgroundColor: "#052e16", borderColor: "#22C55E" }]}>
            <MaterialIcons name="check-circle" size={44} color="#22C55E" />
            <Text style={[styles.successTitle, { color: "#22C55E" }]} maxFontSizeMultiplier={1.2}>
              Request Sent!
            </Text>
            <Text style={[styles.successComm, { color: colors.foreground }]} maxFontSizeMultiplier={1.2}>
              {joined.name}
            </Text>
            <Text style={[styles.successDesc, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.2}>
              Your join request has been sent to the admin. You'll be added once they approve your request.
            </Text>
          </View>

          <View style={[styles.noteCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <MaterialIcons name="info-outline" size={16} color={colors.mutedForeground} />
            <Text style={[styles.noteText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
              You will not receive emergency alerts from this community until the admin approves your request.
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.doneBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.replace("/communities")}
          >
            <Text style={styles.doneBtnText} maxFontSizeMultiplier={1.2}>
              Back to My Communities
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: topPad + 14,
            paddingHorizontal: hPad,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <MaterialIcons name="arrow-back" size={24} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Join Community</Text>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={topPad + 60}
      >
        <ScrollView
          contentContainerStyle={[
            styles.formContent,
            { padding: hPad, paddingBottom: Math.max(insets.bottom + 40, 56) },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <MaterialIcons name="info-outline" size={16} color={colors.mutedForeground} />
            <Text style={[styles.infoText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
              Enter the 6-character invite code shared by the community admin. Your request will be sent to them for approval.
            </Text>
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
              YOUR DISPLAY NAME
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.foreground,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                },
              ]}
              placeholder="e.g. Priya Sharma"
              placeholderTextColor={colors.mutedForeground}
              value={displayName}
              onChangeText={setDisplayName}
              returnKeyType="next"
              maxLength={40}
            />
            <Text style={[styles.fieldHint, { color: colors.mutedForeground }]}>
              Optional — shown to the admin when reviewing your request.
            </Text>
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
              INVITE CODE
            </Text>
            <TextInput
              style={[
                styles.codeInput,
                {
                  color: colors.foreground,
                  borderColor: error ? "#EF4444" : code.length === 6 ? colors.primary : colors.border,
                  backgroundColor: colors.card,
                },
              ]}
              placeholder="XXXXXX"
              placeholderTextColor={colors.mutedForeground}
              value={code}
              onChangeText={(t) => {
                setError("");
                setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6));
              }}
              autoCapitalize="characters"
              returnKeyType="done"
              onSubmitEditing={handleJoin}
              maxLength={6}
              keyboardType="default"
            />
            {error ? (
              <Text style={styles.errorText} maxFontSizeMultiplier={1.0}>
                {error}
              </Text>
            ) : (
              <Text style={[styles.fieldHint, { color: colors.mutedForeground }]}>
                6 characters · case-insensitive
              </Text>
            )}
          </View>

          <TouchableOpacity
            style={[
              styles.joinBtn,
              {
                backgroundColor: code.trim().length === 6 ? colors.primary : colors.card,
                borderColor: code.trim().length === 6 ? colors.primary : colors.border,
              },
            ]}
            onPress={handleJoin}
            disabled={loading || code.trim().length !== 6}
          >
            <Text
              style={[
                styles.joinBtnText,
                { color: code.trim().length === 6 ? "#fff" : colors.mutedForeground },
              ]}
              maxFontSizeMultiplier={1.2}
            >
              {loading ? "Sending Request..." : "Send Join Request"}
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 17, fontFamily: "Inter_600SemiBold" },
  formContent: { gap: 20 },
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  infoText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 20 },
  field: { gap: 8 },
  fieldLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 1.4 },
  fieldHint: { fontSize: 12, fontFamily: "Inter_400Regular" },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    minHeight: 50,
  },
  codeInput: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    letterSpacing: 10,
    textAlign: "center",
    minHeight: 70,
  },
  errorText: { fontSize: 12, fontFamily: "Inter_400Regular", color: "#EF4444" },
  joinBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 54,
    marginTop: 4,
  },
  joinBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  successWrap: { flex: 1, padding: 20, gap: 14, justifyContent: "center" },
  successCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 10,
  },
  successTitle: { fontSize: 22, fontFamily: "Inter_700Bold" },
  successComm: { fontSize: 17, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  successDesc: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  noteCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  noteText: { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },
  doneBtn: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 54,
  },
  doneBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#fff" },
});
