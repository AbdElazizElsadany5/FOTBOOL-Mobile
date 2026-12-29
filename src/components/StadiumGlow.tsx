import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useFrame } from "@/theme/useFrame";
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { colors, gradients } from "@/theme/tokens";

type Props = { variant?: "neon" | "gold" };

/** بقعة ضوء "كاشف استاد" بتتنفس ببطء فوق خلفية سوداء ثابتة. الأنيميشن على الضوء بس. */
export default function StadiumGlow({ variant = "neon" }: Props) {
  const { width, height } = useFrame();
  const pulse = useSharedValue(0.9);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1.05, { duration: 4200, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [pulse]);

  const beam = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const stops = variant === "gold" ? gradients.goldGlow : gradients.stadiumGlow;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.pitch, overflow: "hidden" }]}>
      <Animated.View
        style={[{ position: "absolute", top: -height * 0.25, left: -width * 0.3, width: width * 1.6, height: height * 1.1 }, beam]}
      >
        <LinearGradient colors={[...stops]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 0.65 }} style={{ flex: 1, borderRadius: width }} />
      </Animated.View>
    </View>
  );
}
