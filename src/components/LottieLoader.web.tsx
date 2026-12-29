import React, { useEffect } from "react";
import { View } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

/** نسخة الويب من اللودر: نفس الحلقة النيون بـ SVG (من غير تحميل مشغّل Lottie). */
export default function LottieLoader({ size = 72 }: { size?: number }) {
  const rot = useSharedValue(0);
  useEffect(() => {
    rot.value = withRepeat(withTiming(360, { duration: 1500, easing: Easing.linear }), -1, false);
  }, [rot]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: "absolute" }}>
        <Circle cx={50} cy={50} r={r} stroke="rgba(243,246,243,0.1)" strokeWidth={3} fill="none" />
      </Svg>
      <Animated.View style={[{ width: size, height: size }, spin]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Circle cx={50} cy={50} r={r} stroke="#39FF88" strokeWidth={3} strokeLinecap="round" fill="none" strokeDasharray={`${c * 0.32} ${c}`} />
        </Svg>
      </Animated.View>
    </View>
  );
}
