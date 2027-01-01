import React, { useEffect, useState } from "react";
import { View, DimensionValue, StyleProp, ViewStyle, LayoutChangeEvent } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { colors } from "@/theme/tokens";

type Props = { width?: DimensionValue; height: number; radius?: number; style?: StyleProp<ViewStyle> };

/** مكان فاضي بيلمع (Shimmer Loading) أثناء تحميل البيانات. */
export default function Shimmer({ width = "100%", height, radius = 12, style }: Props) {
  const [w, setW] = useState(0);
  const x = useSharedValue(-1);

  useEffect(() => {
    x.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1, false);
  }, [x]);

  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * w }] }));
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  return (
    <View
      onLayout={onLayout}
      style={[{ width, height, borderRadius: radius, overflow: "hidden", backgroundColor: colors.surface }, style]}
    >
      <Animated.View style={[{ ...StyleSheetFill, width: "100%" }, sweep]}>
        <LinearGradient
          colors={
            colors.isLight
              ? ["rgba(11,26,18,0)", "rgba(10,126,67,0.12)", "rgba(11,26,18,0)"]
              : ["rgba(243,246,243,0)", "rgba(57,255,136,0.10)", "rgba(243,246,243,0)"]
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
    </View>
  );
}

const StyleSheetFill = { position: "absolute" as const, top: 0, bottom: 0, left: 0, right: 0 };

/** يرجّع true أثناء "التحميل" الوهمي. في مرحلة الـ API هيتبدل بـ isLoading من React Query. */
export function useFakeLoading(ms = 800, deps: unknown[] = []) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return loading;
}

export const shimmerBg = colors.card;
