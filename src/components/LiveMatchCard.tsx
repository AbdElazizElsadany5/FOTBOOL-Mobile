import React, { useEffect } from "react";
import { View, Text, Pressable } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming } from "react-native-reanimated";
import GlassCard from "@/components/GlassCard";
import { colors, fonts } from "@/theme/tokens";
import { Match, getTeam, getLeague } from "@/data/football";

export function LiveDot() {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.3, { duration: 650 }), -1, true);
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.neon }, style]} />;
}

function TeamRow({ name, score }: { name: string; score: number }) {
  return (
    <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 15, lineHeight: 24 }}>{name}</Text>
      <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 24 }}>{score}</Text>
    </View>
  );
}

export default function LiveMatchCard({ match, onPress }: { match: Match; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ marginRight: 12 }}>
      <GlassCard accent="neon" style={{ width: 220 }}>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6, marginBottom: 10 }}>
          <LiveDot />
          <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, lineHeight: 18 }}>{match.minute}' مباشر</Text>
          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, lineHeight: 18, marginRight: "auto" }}>
            {getLeague(match.leagueId).name}
          </Text>
        </View>
        <View style={{ gap: 4 }}>
          <TeamRow name={getTeam(match.homeId).name} score={match.homeScore} />
          <TeamRow name={getTeam(match.awayId).name} score={match.awayScore} />
        </View>
      </GlassCard>
    </Pressable>
  );
}
