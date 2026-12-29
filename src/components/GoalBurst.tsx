import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withDelay,
  withSpring,
  Easing,
} from "react-native-reanimated";
import { colors, fonts } from "@/theme/tokens";

type Props = { trigger: number; scorer?: string; team?: string };

/** أنيميشن الهدف: حلقة نيون بتتوسع + كلمة GOAL بتنط + اسم المسجّل. بيشتغل كل ما `trigger` يزيد. */
export default function GoalBurst({ trigger, scorer, team }: Props) {
  const ring = useSharedValue(0);
  const text = useSharedValue(0);
  const fade = useSharedValue(0);

  useEffect(() => {
    if (trigger === 0) return;
    ring.value = 0;
    text.value = 0;
    fade.value = withSequence(withTiming(1, { duration: 150 }), withDelay(1900, withTiming(0, { duration: 450 })));
    ring.value = withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) });
    text.value = withSpring(1, { damping: 7, stiffness: 140 });
  }, [trigger, ring, text, fade]);

  const overlay = useAnimatedStyle(() => ({ opacity: fade.value }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 1 - ring.value,
    transform: [{ scale: 0.4 + ring.value * 2.2 }],
  }));
  const textStyle = useAnimatedStyle(() => ({ transform: [{ scale: 0.3 + text.value * 0.7 }] }));

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", zIndex: 50 }, overlay]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(5,7,10,0.72)" }]} />
      <Animated.View
        style={[{ position: "absolute", width: 220, height: 220, borderRadius: 110, borderWidth: 3, borderColor: colors.neon }, ringStyle]}
      />
      <Animated.View style={[{ alignItems: "center" }, textStyle]}>
        <Text style={{ color: colors.neon, fontFamily: fonts.display, fontSize: 96, letterSpacing: 4 }}>GOAL!</Text>
        {scorer ? <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 22, lineHeight: 36 }}>{scorer}</Text> : null}
        {team ? <Text style={{ color: colors.goldSoft, fontFamily: fonts.medium, fontSize: 14, lineHeight: 24 }}>{team}</Text> : null}
      </Animated.View>
    </Animated.View>
  );
}
