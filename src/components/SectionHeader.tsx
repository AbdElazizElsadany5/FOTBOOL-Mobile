import React from "react";
import { View, Text, Pressable } from "react-native";
import { colors, fonts } from "@/theme/tokens";

type Props = { title: string; onSeeAll?: () => void };

export default function SectionHeader({ title, onSeeAll }: Props) {
  return (
    <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
      <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 18, lineHeight: 28 }}>{title}</Text>
      {onSeeAll && (
        <Pressable onPress={onSeeAll} hitSlop={8}>
          <Text style={{ color: colors.neon, fontFamily: fonts.semi, fontSize: 12, lineHeight: 20 }}>عرض الكل</Text>
        </Pressable>
      )}
    </View>
  );
}
