import React from "react";
import { View, Text } from "react-native";
import { colors, fonts } from "@/theme/tokens";

/** سطر مقارنة إحصائية بين الفريقين (قيمة + شريط نسبي). */
export default function StatBar({ label, home, away, isPercent }: { label: string; home: number; away: number; isPercent?: boolean }) {
  const total = home + away || 1;
  const homeShare = (home / total) * 100;
  const homeLeads = home >= away;
  const fmt = (n: number) => (isPercent ? `${n}%` : `${n}`);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: homeLeads ? colors.neon : colors.ink, fontFamily: fonts.display, fontSize: 22 }}>{fmt(home)}</Text>
        <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 12, lineHeight: 20 }}>{label}</Text>
        <Text style={{ color: !homeLeads ? colors.neon : colors.ink, fontFamily: fonts.display, fontSize: 22 }}>{fmt(away)}</Text>
      </View>
      <View style={{ flexDirection: "row", height: 5, borderRadius: 3, overflow: "hidden", gap: 3 }}>
        <View style={{ flex: homeShare, backgroundColor: homeLeads ? colors.neon : "rgba(243,246,243,0.25)", borderRadius: 3 }} />
        <View style={{ flex: 100 - homeShare, backgroundColor: !homeLeads ? colors.neon : "rgba(243,246,243,0.25)", borderRadius: 3 }} />
      </View>
    </View>
  );
}
