import { router } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";
import { T } from "@/i18n/translations";
import type { Language } from "@/i18n/translations";

const WEB_OFFSET = 67;

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { language, setLanguage } = useApp();

  const t = T[language];
  const topPad = Platform.OS === "web" ? WEB_OFFSET + insets.top : insets.top + 8;

  const langOptions: { code: Language; label: string; native: string }[] = [
    { code: "en", label: "English", native: "English" },
    { code: "hi", label: "Hindi", native: "हिंदी" },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad, borderBottomColor: colors.border, backgroundColor: colors.background }]}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} style={styles.backBtn}>
          <MaterialIcons name="arrow-back" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]} maxFontSizeMultiplier={1.1}>
          {t.settingsTitle}
        </Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>

        {/* Language Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
            {t.settingsLanguage}
          </Text>
          <Text style={[styles.sectionHint, { color: colors.mutedForeground }]}>
            {t.settingsLanguageHint}
          </Text>
          <View style={[styles.langCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {langOptions.map((opt, i) => {
              const selected = language === opt.code;
              return (
                <React.Fragment key={opt.code}>
                  {i > 0 && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
                  <TouchableOpacity
                    style={[styles.langRow, selected && { backgroundColor: "#052e16" }]}
                    onPress={() => setLanguage(opt.code)}
                    activeOpacity={0.75}
                  >
                    <View style={styles.langTextBlock}>
                      <Text style={[styles.langLabel, { color: selected ? "#22C55E" : colors.foreground }]} maxFontSizeMultiplier={1.1}>
                        {opt.native}
                      </Text>
                      {opt.code !== opt.label.toLowerCase() && (
                        <Text style={[styles.langSub, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
                          {opt.label}
                        </Text>
                      )}
                    </View>
                    <View
                      style={[
                        styles.radio,
                        {
                          borderColor: selected ? "#22C55E" : colors.border,
                          backgroundColor: selected ? "#22C55E" : "transparent",
                        },
                      ]}
                    >
                      {selected && <MaterialIcons name="check" size={13} color="#fff" />}
                    </View>
                  </TouchableOpacity>
                </React.Fragment>
              );
            })}
          </View>
        </View>

        {/* Notifications Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
            {t.settingsNotifications}
          </Text>
          <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <MaterialIcons name="notifications-active" size={20} color={colors.mutedForeground} />
            <View style={styles.infoText}>
              <Text style={[styles.infoTitle, { color: colors.foreground }]} maxFontSizeMultiplier={1.1}>
                {t.settingsNotifications}
              </Text>
              <Text style={[styles.infoSub, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
                {t.settingsNotificationsHint}
              </Text>
            </View>
          </View>
        </View>

        {/* About Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
            {t.settingsAbout}
          </Text>
          <View style={[styles.aboutCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.aboutHeader}>
              <View style={[styles.aboutIcon, { backgroundColor: colors.primary + "22", borderColor: colors.primary }]}>
                <MaterialIcons name="warning" size={22} color={colors.primary} />
              </View>
              <View>
                <Text style={[styles.aboutName, { color: colors.foreground }]} maxFontSizeMultiplier={1.1}>ResQ</Text>
                <Text style={[styles.aboutVersion, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
                  {t.settingsVersion}
                </Text>
              </View>
            </View>
            <Text style={[styles.aboutDesc, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.1}>
              {t.settingsAboutDesc}
            </Text>
            <View style={[styles.privacyBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <MaterialIcons name="lock" size={14} color={colors.mutedForeground} />
              <Text style={[styles.privacyText, { color: colors.mutedForeground }]} maxFontSizeMultiplier={1.0}>
                {t.settingsPrivacy}
              </Text>
            </View>
          </View>
        </View>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { width: 36, alignItems: "flex-start" },
  headerTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold", flex: 1, textAlign: "center" },
  content: { padding: 20, gap: 28 },
  section: { gap: 10 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  sectionHint: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18, marginTop: -4 },
  langCard: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  langRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 12,
  },
  langTextBlock: { flex: 1, gap: 2 },
  langLabel: { fontSize: 16, fontFamily: "Inter_500Medium" },
  langSub: { fontSize: 12, fontFamily: "Inter_400Regular" },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: { height: StyleSheet.hairlineWidth },
  infoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  infoText: { flex: 1, gap: 3 },
  infoTitle: { fontSize: 15, fontFamily: "Inter_500Medium" },
  infoSub: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },
  aboutCard: { borderRadius: 14, borderWidth: 1, padding: 18, gap: 14 },
  aboutHeader: { flexDirection: "row", alignItems: "center", gap: 14 },
  aboutIcon: { width: 46, height: 46, borderRadius: 13, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  aboutName: { fontSize: 18, fontFamily: "Inter_700Bold" },
  aboutVersion: { fontSize: 12, fontFamily: "Inter_400Regular" },
  aboutDesc: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 20 },
  privacyBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  privacyText: { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },
});
