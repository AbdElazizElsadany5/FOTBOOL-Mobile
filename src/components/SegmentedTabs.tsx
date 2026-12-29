import React, { useState } from "react";
import { View, Text, Pressable, LayoutChangeEvent } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from "react-native-reanimated";
import { colors, fonts, radius } from "@/theme/tokens";

type Props<K extends string> = {
  tabs: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
};

/** تابات بمؤشر نيون بينزلق من تاب لتاب. */
export default function SegmentedTabs<K extends string>({ tabs, value, onChange }: Props<K>) {
  const [w, setW] = useState(0);
  const index = tabs.findIndex((t) => t.key === value);
  const itemW = w / tabs.length;
  const x = useSharedValue(0);

  React.useEffect(() => {
    x.value = withTiming(index * itemW, { duration: 260, easing: Easing.out(Easing.cubic) });
  }, [index, itemW, x]);

  const indicator = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width - 8);

  return (
    <View
      onLayout={onLayout}
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: radius.pill,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.cardBorder,
      }}
    >
      {w > 0 && (
        <Animated.View
          style={[
            {
              position: "absolute",
              top: 4,
              left: 4,
              width: itemW,
              height: "100%",
              borderRadius: radius.pill,
              backgroundColor: "rgba(57,255,136,0.14)",
              borderWidth: 1,
              borderColor: "rgba(57,255,136,0.45)",
            },
            indicator,
          ]}
        />
      )}
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <Pressable key={t.key} onPress={() => onChange(t.key)} style={{ flex: 1, alignItems: "center", paddingVertical: 8 }}>
            <Text style={{ color: active ? colors.neon : colors.muted, fontFamily: active ? fonts.bold : fonts.medium, fontSize: 13, lineHeight: 22 }}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
