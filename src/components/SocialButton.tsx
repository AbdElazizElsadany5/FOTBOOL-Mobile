import React from "react";
import { Pressable, Text, GestureResponderEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius } from "@/theme/tokens";

type Props = { label: string; icon: keyof typeof Ionicons.glyphMap; onPress?: (e: GestureResponderEvent) => void };

export default function SocialButton({ label, icon, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: pressed ? 0.75 : 1,
        flex: 1,
        flexDirection: "row",
        gap: 8,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: colors.cardBorder,
        borderRadius: radius.md,
        paddingVertical: 10,
        backgroundColor: colors.card,
      })}
    >
      <Ionicons name={icon} size={18} color={colors.ink} />
      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14, lineHeight: 24 }}>{label}</Text>
    </Pressable>
  );
}
