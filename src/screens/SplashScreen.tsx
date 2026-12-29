import React, { useEffect } from "react";
import { View, Text } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withSequence, Easing } from "react-native-reanimated";
import StadiumGlow from "@/components/StadiumGlow";
import PitchBackdrop from "@/components/PitchBackdrop";
import LottieLoader from "@/components/LottieLoader";
import { colors, fonts } from "@/theme/tokens";

type Props = { onFinish: () => void };

export default function SplashScreen({ onFinish }: Props) {
  const scale = useSharedValue(0.8);
  const opacity = useSharedValue(0);
  const lineWidth = useSharedValue(0);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.exp) });
    scale.value = withSequence(withTiming(1.06, { duration: 700, easing: Easing.out(Easing.exp) }), withTiming(1, { duration: 250 }));
    lineWidth.value = withTiming(120, { duration: 900, easing: Easing.out(Easing.exp) });
    const t = setTimeout(onFinish, 2600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logoStyle = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  const lineStyle = useAnimatedStyle(() => ({ width: lineWidth.value }));

  return (
    <View style={{ flex: 1 }}>
      <StadiumGlow variant="neon" />
      <PitchBackdrop />
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={[{ alignItems: "center" }, logoStyle]}>
          <Text style={{ fontFamily: fonts.display, color: colors.ink, fontSize: 56, letterSpacing: 3 }}>
            FOOTBALL<Text style={{ color: colors.neon }}>VERSE</Text>
          </Text>
          <Animated.View style={[{ height: 2, backgroundColor: colors.neon, marginTop: 10, borderRadius: 2 }, lineStyle]} />
          <Text style={{ fontFamily: fonts.medium, color: colors.muted, fontSize: 14, lineHeight: 24, marginTop: 14 }}>كل الكورة، في مكان واحد</Text>
        </Animated.View>
      </View>
      <View style={{ position: "absolute", bottom: 64, left: 0, right: 0, alignItems: "center" }}>
        <LottieLoader size={64} />
      </View>
    </View>
  );
}
