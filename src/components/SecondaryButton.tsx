import React from "react";
import { Pressable, Text, GestureResponderEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius } from "@/theme/tokens";

type Props = { label: string; icon?: keyof typeof Ionicons.glyphMap; onPress?: (e: GestureResponderEvent) => void };

export default function SecondaryButton({ label, icon, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: pressed ? 0.7 : 1,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        paddingVertical: 11,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: "rgba(255,255,255,0.03)",
      })}
    >
      {icon && <Ionicons name={icon} size={18} color={colors.ink} />}
      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 15, lineHeight: 24 }}>{label}</Text>
    </Pressable>
  );
}
