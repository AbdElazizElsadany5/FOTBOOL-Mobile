import React from "react";
import { View, ViewProps } from "react-native";
import { BlurView } from "expo-blur";
import { colors, radius } from "@/theme/tokens";

type Props = ViewProps & {
  intensity?: number;
  accent?: "none" | "neon" | "gold";
  children: React.ReactNode;
};

/** البطاقة الزجاجية الموحّدة: بلور + خلفية معتمة + حافة رفيعة. الـ accent بيغيّر لون الحافة بس. */
export default function GlassCard({ intensity = 28, accent = "none", style, children, ...rest }: Props) {
  const borderColor =
    accent === "neon" ? "rgba(57,255,136,0.35)" : accent === "gold" ? "rgba(216,178,92,0.35)" : colors.cardBorder;

  return (
    <View style={[{ borderRadius: radius.lg, overflow: "hidden" }, style]} {...rest}>
      <BlurView intensity={intensity} tint="dark">
        <View style={{ backgroundColor: colors.glass, borderWidth: 1, borderColor, borderRadius: radius.lg, padding: 16 }}>
          {children}
        </View>
      </BlurView>
    </View>
  );
}
