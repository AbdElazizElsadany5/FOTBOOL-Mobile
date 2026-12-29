import React from "react";
import { View, Text } from "react-native";
import { colors, fonts } from "@/theme/tokens";
import { getTeam } from "@/data/football";

/** شعار نادي مبسّط: دائرة بلون النادي + الاختصار. هيتبدل بصور الشعارات الحقيقية من الـ API. */
export default function TeamCrest({ teamId, size = 40 }: { teamId: string; size?: number }) {
  const t = getTeam(teamId);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.pitchSoft,
        borderWidth: 2,
        borderColor: t.color,
      }}
    >
      <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: size * 0.38, letterSpacing: 0.5 }}>{t.short}</Text>
    </View>
  );
}
