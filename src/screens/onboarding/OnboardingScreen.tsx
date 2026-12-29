import React, { useEffect, useRef, useState } from "react";
import { View, Text, FlatList, NativeSyntheticEvent, NativeScrollEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing } from "react-native-reanimated";
import StadiumGlow from "@/components/StadiumGlow";
import GlassCard from "@/components/GlassCard";
import PrimaryButton from "@/components/PrimaryButton";
import { colors, fonts } from "@/theme/tokens";
import { useFrame } from "@/theme/useFrame";
import { onboardingSlides, OnboardingSlide } from "@/data/onboarding";

type Props = { onDone: () => void };

/** الأيقونة بتطفو لفوق ولتحت ببطء وحواليها حلقة بتنبض. */
function FloatingIcon({ item }: { item: OnboardingSlide }) {
  const y = useSharedValue(0);
  const pulse = useSharedValue(0);
  useEffect(() => {
    y.value = withRepeat(withTiming(-8, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true);
    pulse.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1, false);
  }, [y, pulse]);
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const ring = useAnimatedStyle(() => ({ opacity: 0.5 * (1 - pulse.value), transform: [{ scale: 1 + pulse.value * 0.7 }] }));
  const tint = item.accent === "gold" ? colors.gold : colors.neon;
  return (
    <Animated.View style={[{ width: 96, height: 96, alignItems: "center", justifyContent: "center", marginBottom: 24 }, float]}>
      <Animated.View style={[{ position: "absolute", width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: tint }, ring]} />
      <View
        style={{
          width: 84,
          height: 84,
          borderRadius: 42,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: item.accent === "gold" ? "rgba(216,178,92,0.12)" : "rgba(57,255,136,0.12)",
        }}
      >
        <Ionicons name={item.icon} size={38} color={tint} />
      </View>
    </Animated.View>
  );
}

export default function OnboardingScreen({ onDone }: Props) {
  const { width } = useFrame();
  const [index, setIndex] = useState(0);
  const [listH, setListH] = useState(0);
  const listRef = useRef<FlatList<OnboardingSlide>>(null);
  const target = useRef(0); // الشريحة المستهدفة: بتخلّي الضغط السريع المتتالي يتقدّم صح
  const isLast = index === onboardingSlides.length - 1;

  // السحب باليد: نحدّث الشريحة الحالية لما الحركة تخلص
  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    target.current = i;
    setIndex(i);
  };

  const next = () => {
    if (target.current >= onboardingSlides.length - 1) return onDone();
    target.current += 1;
    setIndex(target.current);
    listRef.current?.scrollToIndex({ index: target.current, animated: true });
  };

  return (
    <View style={{ flex: 1 }}>
      <StadiumGlow variant={onboardingSlides[index].accent} />
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ alignItems: "flex-end", paddingHorizontal: 24, paddingTop: 8, minHeight: 32 }}>
          {!isLast && (
            <Text onPress={onDone} style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 14, lineHeight: 24 }}>
              تخطي
            </Text>
          )}
        </View>

        <View style={{ flex: 1 }} onLayout={(e) => setListH(e.nativeEvent.layout.height)}>
        <FlatList
          ref={listRef}
          data={onboardingSlides}
          keyExtractor={(item) => item.key}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScrollEnd}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          renderItem={({ item }) => (
            <View style={{ width, height: listH, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 }}>
              <GlassCard accent={item.accent} style={{ width: "100%" }}>
                <View style={{ alignItems: "center", paddingVertical: 28 }}>
                  <FloatingIcon item={item} />
                  <Text style={{ fontFamily: fonts.extra, color: colors.ink, fontSize: 30, textAlign: "center", lineHeight: 46 }}>{item.title}</Text>
                  <Text style={{ fontFamily: fonts.regular, color: colors.muted, fontSize: 15, textAlign: "center", marginTop: 12, lineHeight: 26 }}>
                    {item.subtitle}
                  </Text>
                </View>
              </GlassCard>
            </View>
          )}
        />
        </View>

        <View style={{ flexDirection: "row", justifyContent: "center", gap: 8, marginBottom: 24 }}>
          {onboardingSlides.map((s, i) => (
            <View key={s.key} style={{ width: i === index ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i === index ? colors.neon : colors.cardBorder }} />
          ))}
        </View>

        <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
          <PrimaryButton label={isLast ? "يلا نبدأ" : "التالي"} onPress={next} />
        </View>
      </SafeAreaView>
    </View>
  );
}
