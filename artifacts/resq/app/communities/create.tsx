import { router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import QRCode from "react-native-qrcode-svg";

import { useColors } from "@/hooks/useColors";
import { useApp } from "@/context/AppContext";
import { getDeviceId } from "@/services/deviceService";
import { createCommunity, COMMUNITY_TYPES, type CommunityType } from "@/services/communityService";

const WEB_HEADER_OFFSET = 67;

export default function CreateCommunityScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const { refreshCommunityIds } = useApp();

  const [name, setName] = useState("");
  const [type, setType] = useState<CommunityType>("Family");
  const [cityArea, setCityArea] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [createdCommunity, setCreatedCommunity] = useState<{ name: string; inviteCode: string } | null>(null);

  const topPad = Platform.OS === "web" ? WEB_HEADER_OFFSET + insets.top : insets.top;
  const hPad = Math.max(16, Math.round(screenW * 0.05));

  const handleCreate = async () => {
    if (!name.trim()) {
      Alert.alert("Name required", "Please enter a community name.");
      return;
    }
    setLoading(true);
    const deviceId = await getDeviceId();
    const { community, error } = await createCommunity(
      name,
      type,
      cityArea,
      deviceId,
      displayName.trim() || "Admin",
    );
    setLoading(false);
    if (error) {
      Alert.alert("Error", error);
      return;
    }
    await refreshCommunityIds();
    setCreatedCommunity({ name: community.name, inviteCode: community.inviteCode });
  };

  const handleShare = async () => {
    if (!createdCommunity) return;
    try {
      await Share.share({
        message: `Join my ResQ community "${createdCommunity.name}" using invite code: ${createdCommunity.inviteCode}`,
      });
    } catch {}
  };

  if (createdCommunity) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.header,
            {
              paddingTop: topPad + 14,
              paddingHorizontal: hPad,
              backgroundColor: colors.background,
              borderBottomColor: colors.border,
            },
          ]}
        >
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <MaterialIcons name="arrow-back" size={24} color={colors.foreground} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>Community Created</Text>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.successContent,
            {
              padding: hPad,
              paddingBottom: Math.max(insets.bottom + 40, 56),
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.successCard, { backgroundColor: "#052e16", borderColor: "#22C55E" }]}>
            <MaterialIcons name="check-circle" size={36} color="#22C55E" />
            <Text style={[styles.successTitle, { color: "#22C55E" }]} maxFontSizeMultiplier={1.2}>
              "{createdCommunity.name}" is ready
            </Text>
            <Text style={[styles.successSub, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.2}>
              Share the invite code below. Members must be approved by you before joining.
            </Text>
          </View>

          <View style={[styles.inviteCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.inviteLabel, { color: colors.mutedForeground }]}>INVITE CODE</Text>
            <Text style={[styles.inviteCode, { color: colors.foreground }]} selectable>
              {createdCommunity.inviteCode}
            </Text>
            <Text style={[styles.inviteHint, { color: colors.mutedForeground }]}>
              Share this 6-character code with people you trust.
            </Text>
          </View>

          <View style={[styles.qrCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.inviteLabel, { color: colors.mutedForeground }]}>QR CODE</Text>
            <View style={styles.qrWrap}>
              {Platform.OS !== "web" ? (
                <QRCode
                  value={createdCommunity.inviteCode}
                  size={180}
                  color="#FFFFFF"
                  backgroundColor="#000000"
                />
              ) : (
                <View style={[styles.qrWebFallback, { borderColor: colors.border }]}>
                  <Text style={[styles.qrWebCode, { color: colors.foreground }]}>
                    {createdCommunity.inviteCode}
                  </Text>
                  <Text style={[styles.qrWebLabel, { color: colors.mutedForeground }]}>
                    Scan not available on web — share the code above
                  </Text>
                </View>
              )}
            </View>
          </View>

          <TouchableOpacity
            style={[styles.shareBtn, { backgroundColor: colors.primary }]}
            onPress={handleShare}
          >
            <MaterialIcons name="share" size={20} color="#fff" />
            <Text style={styles.shareBtnText} maxFontSizeMultiplier={1.2}>
              Share Invite
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.doneBtn, { borderColor: colors.border }]}
            onPress={() => router.replace("/communities")}
          >
            <Text style={[styles.doneBtnText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.2}>
              Done
            </Text>
          </TouchableOpacity>
        </ScrollView>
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
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialIcons name="arrow-back" size={24} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Create Community</Text>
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
          <FormField label="YOUR DISPLAY NAME" hint="How members will see you" colors={colors}>
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
              placeholder="e.g. Ravi Kumar"
              placeholderTextColor={colors.mutedForeground}
              value={displayName}
              onChangeText={setDisplayName}
              returnKeyType="next"
              maxLength={40}
            />
          </FormField>

          <FormField label="COMMUNITY NAME" hint="Required" colors={colors}>
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: name.trim() ? colors.primary : colors.border, backgroundColor: colors.card }]}
              placeholder="e.g. Sharma Family Circle"
              placeholderTextColor={colors.mutedForeground}
              value={name}
              onChangeText={setName}
              returnKeyType="next"
              maxLength={60}
            />
          </FormField>

          <FormField label="COMMUNITY TYPE" colors={colors}>
            <View style={styles.typeGrid}>
              {COMMUNITY_TYPES.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[
                    styles.typeChip,
                    {
                      backgroundColor: type === t ? colors.primary : colors.card,
                      borderColor: type === t ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setType(t)}
                >
                  <Text
                    style={[
                      styles.typeChipText,
                      { color: type === t ? "#fff" : colors.foreground },
                    ]}
                    maxFontSizeMultiplier={1.1}
                  >
                    {t}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </FormField>

          <FormField label="CITY / AREA" hint="Optional" colors={colors}>
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
              placeholder="e.g. Pune, Maharashtra"
              placeholderTextColor={colors.mutedForeground}
              value={cityArea}
              onChangeText={setCityArea}
              returnKeyType="done"
              maxLength={60}
            />
          </FormField>

          <View style={[styles.privacyNote, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <MaterialIcons name="lock" size={15} color={colors.mutedForeground} />
            <Text style={[styles.privacyText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
              Invite-only · All join requests require admin approval · No public listing
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.createSubmitBtn,
              {
                backgroundColor: name.trim() ? colors.primary : colors.card,
                borderColor: name.trim() ? colors.primary : colors.border,
              },
            ]}
            onPress={handleCreate}
            disabled={loading || !name.trim()}
          >
            <Text
              style={[
                styles.createSubmitText,
                { color: name.trim() ? "#fff" : colors.mutedForeground },
              ]}
              maxFontSizeMultiplier={1.2}
            >
              {loading ? "Creating..." : "Create Community"}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function FormField({
  label,
  hint,
  children,
  colors,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={styles.field}>
      <View style={styles.fieldLabel}>
        <Text style={[styles.fieldLabelText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
          {label}
        </Text>
        {hint && (
          <Text style={[styles.fieldHint, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
            {hint}
          </Text>
        )}
      </View>
      {children}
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
  field: { gap: 8 },
  fieldLabel: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  fieldLabelText: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 1.4 },
  fieldHint: { fontSize: 11, fontFamily: "Inter_400Regular" },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    minHeight: 50,
  },
  typeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  typeChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
  },
  typeChipText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  privacyNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  privacyText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 18 },
  createSubmitBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 16,
    alignItems: "center",
    minHeight: 54,
    justifyContent: "center",
    marginTop: 4,
  },
  createSubmitText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  successContent: { alignItems: "center", gap: 16 },
  successCard: {
    width: "100%",
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 10,
  },
  successTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  successSub: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  inviteCard: {
    width: "100%",
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  inviteLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 1.4 },
  inviteCode: {
    fontSize: 36,
    fontFamily: "Inter_700Bold",
    letterSpacing: 6,
    textAlign: "center",
  },
  inviteHint: { fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center" },
  qrCard: {
    width: "100%",
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 16,
  },
  qrWrap: { padding: 12, borderRadius: 8, backgroundColor: "#000" },
  qrWebFallback: {
    width: 180,
    height: 180,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 16,
  },
  qrWebCode: { fontSize: 28, fontFamily: "Inter_700Bold", letterSpacing: 4 },
  qrWebLabel: { fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "center" },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    width: "100%",
    paddingVertical: 16,
    borderRadius: 12,
    minHeight: 54,
  },
  shareBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#fff" },
  doneBtn: {
    width: "100%",
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  doneBtnText: { fontSize: 15, fontFamily: "Inter_500Medium" },
});
