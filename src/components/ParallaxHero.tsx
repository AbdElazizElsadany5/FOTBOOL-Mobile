import React from "react";
import { View } from "react-native";
import Animated, { interpolate, Extrapolation, useAnimatedStyle, SharedValue } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { colors } from "@/theme/tokens";

type Props = { scrollY: SharedValue<number>; height: number; tint?: string; children?: React.ReactNode };

/** هيرو بيتحرك أبطأ من السكرول (Parallax) وبيكبر لما تسحب لتحت وبيبهت لما تنزل. */
export default function ParallaxHero({ scrollY, height, tint = colors.neon, children }: Props) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(scrollY.value, [-height, 0, height], [-height / 2, 0, height * 0.4], Extrapolation.CLAMP) },
      { scale: interpolate(scrollY.value, [-height, 0], [2, 1], Extrapolation.CLAMP) },
    ],
    opacity: interpolate(scrollY.value, [0, height * 0.85], [1, 0.15], Extrapolation.CLAMP),
  }));

  return (
    <Animated.View style={[{ height, overflow: "hidden" }, style]}>
      <LinearGradient
        colors={[tint + "44", colors.isLight ? "rgba(243,247,244,0.25)" : "rgba(5,7,10,0.2)", colors.pitch]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <View style={{ flex: 1 }}>{children}</View>
    </Animated.View>
  );
}
