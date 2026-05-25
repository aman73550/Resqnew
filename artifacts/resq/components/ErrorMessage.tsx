import { MaterialIcons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useColors } from "@/hooks/useColors";

interface ErrorMessageProps {
  icon?: React.ComponentProps<typeof MaterialIcons>["name"];
  title: string;
  subtitle?: string;
  action?: { label: string; onPress: () => void };
  variant?: "error" | "warning" | "info";
}

export function ErrorMessage({
  icon,
  title,
  subtitle,
  action,
  variant = "error",
}: ErrorMessageProps) {
  const colors = useColors();

  const colorMap = {
    error: colors.primary,
    warning: "#F59E0B",
    info: "#3B82F6",
  };

  const tint = colorMap[variant];
  const defaultIcon: React.ComponentProps<typeof MaterialIcons>["name"] =
    variant === "error" ? "error-outline" : variant === "warning" ? "warning" : "info-outline";

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={styles.row}>
        <MaterialIcons name={icon ?? defaultIcon} size={18} color={tint} />
        <Text style={[styles.title, { color: colors.foreground }]}>{title}</Text>
      </View>
      {subtitle ? (
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>{subtitle}</Text>
      ) : null}
      {action ? (
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: tint }]}
          onPress={action.onPress}
        >
          <Text style={styles.actionText}>{action.label}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
    width: "100%",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    flex: 1,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 19,
    paddingLeft: 26,
  },
  actionBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    marginTop: 2,
    marginLeft: 26,
  },
  actionText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
});
