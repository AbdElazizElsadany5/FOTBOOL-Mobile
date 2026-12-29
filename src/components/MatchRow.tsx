import React from "react";
import { View, Text, Pressable } from "react-native";
import TeamCrest from "@/components/TeamCrest";
import { LiveDot } from "@/components/LiveMatchCard";
import { colors, fonts, radius } from "@/theme/tokens";
import { Match, getTeam } from "@/data/football";

/** صف مباراة: الفريقين على الجانبين والنتيجة/الموعد في النص. */
export default function MatchRow({ match, onPress }: { match: Match; onPress?: () => void }) {
  const live = match.status === "live";
  const upcoming = match.status === "upcoming";
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row-reverse",
        alignItems: "center",
        paddingVertical: 14,
        paddingHorizontal: 14,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: live ? "rgba(57,255,136,0.35)" : colors.cardBorder,
        backgroundColor: pressed ? "rgba(255,255,255,0.05)" : colors.card,
      })}
    >
      <View style={{ flex: 1, alignItems: "center", gap: 6 }}>
        <TeamCrest teamId={match.homeId} />
        <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, lineHeight: 20, textAlign: "center" }}>{getTeam(match.homeId).name}</Text>
      </View>

      <View style={{ width: 96, alignItems: "center", gap: 4 }}>
        {upcoming ? (
          <>
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 30 }}>{match.kickoff}</Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 11, lineHeight: 18 }}>
              {match.day === "today" ? "اليوم" : "بكرة"}
            </Text>
          </>
        ) : (
          <>
            <Text style={{ color: live ? colors.neon : colors.ink, fontFamily: fonts.display, fontSize: 34, letterSpacing: 1 }}>
              {match.homeScore} - {match.awayScore}
            </Text>
            {live ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <LiveDot />
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, lineHeight: 18 }}>{match.minute}'</Text>
              </View>
            ) : (
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 11, lineHeight: 18 }}>انتهت</Text>
            )}
          </>
        )}
      </View>

      <View style={{ flex: 1, alignItems: "center", gap: 6 }}>
        <TeamCrest teamId={match.awayId} />
        <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, lineHeight: 20, textAlign: "center" }}>{getTeam(match.awayId).name}</Text>
      </View>
    </Pressable>
  );
}
