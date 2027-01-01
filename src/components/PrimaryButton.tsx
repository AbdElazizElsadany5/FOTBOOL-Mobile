import React from "react";
import { Pressable, Text, ActivityIndicator, GestureResponderEvent } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { colors, fonts, radius } from "@/theme/tokens";

type Props = { label: string; onPress?: (e: GestureResponderEvent) => void; loading?: boolean; disabled?: boolean };

export default function PrimaryButton({ label, onPress, loading, disabled }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : disabled ? 0.5 : 1, borderRadius: radius.pill, overflow: "hidden" })}
    >
      <LinearGradient
        colors={[colors.neon, colors.neonDim]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ paddingVertical: 12, alignItems: "center", borderRadius: radius.pill }}
      >
        {loading ? (
          <ActivityIndicator color={colors.onAccent} />
        ) : (
          <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 16, lineHeight: 26 }}>{label}</Text>
        )}
      </LinearGradient>
    </Pressable>
  );
}
