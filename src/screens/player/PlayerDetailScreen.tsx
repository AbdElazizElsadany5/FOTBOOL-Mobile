import React from "react";
import { View, Text, ScrollView, Pressable } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import StadiumGlow from "@/components/StadiumGlow";
import ParallaxHero from "@/components/ParallaxHero";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import SectionHeader from "@/components/SectionHeader";
import TeamCrest from "@/components/TeamCrest";
import { useMainNav } from "@/navigation/hooks";
import { colors, fonts, radius } from "@/theme/tokens";
import { getPlayer, getTeam } from "@/data/football";
import type { MainStackParamList } from "@/navigation/types";

type Props = NativeStackScreenProps<MainStackParamList, "PlayerDetail">;
const HERO = 330;

function Stat({ value, label, accent }: { value: string | number; label: string; accent?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text style={{ color: accent ? colors.gold : colors.ink, fontFamily: fonts.display, fontSize: 34 }}>{value}</Text>
      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, lineHeight: 18 }}>{label}</Text>
    </View>
  );
}

export default function PlayerDetailScreen({ route }: Props) {
  const navigation = useMainNav();
  const player = getPlayer(route.params.id);
  const team = getTeam(player.teamId);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  return (
    <View style={{ flex: 1 }}>
      <StadiumGlow variant="gold" />
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        {/* Start Hero Section */}
        <ParallaxHero scrollY={scrollY} height={HERO} tint={team.color}>
          <Text
            style={{ position: "absolute", top: 70, left: 0, right: 0, textAlign: "center", color: "rgba(243,246,243,0.07)", fontFamily: fonts.display, fontSize: 230, lineHeight: 240 }}
          >
            {player.number}
          </Text>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", paddingBottom: 22 }}>
            <View style={{ width: 120, height: 120, borderRadius: 60, alignItems: "center", justifyContent: "center", backgroundColor: colors.pitchSoft, borderWidth: 3, borderColor: team.color }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 52, lineHeight: 84 }}>{player.name.charAt(0)}</Text>
            </View>
          </View>
        </ParallaxHero>
        {/* End Hero Section */}

        <View style={{ paddingHorizontal: 20, gap: 22, marginTop: -6 }}>
          <View style={{ alignItems: "center", gap: 4 }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 28, lineHeight: 46 }}>{player.name}</Text>
            <Pressable onPress={() => navigation.navigate("TeamDetail", { id: team.id })} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
              <TeamCrest teamId={team.id} size={26} />
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 14, lineHeight: 24 }}>
                {team.name} · {player.position}
              </Text>
            </Pressable>
          </View>

          {/* Start Rating & Stats Section */}
          <GlassCard accent="gold">
            <View style={{ flexDirection: "row-reverse" }}>
              <Stat value={player.rating.toFixed(1)} label="التقييم" accent />
              <Stat value={player.apps} label="مباريات" />
              <Stat value={player.goals} label="أهداف" />
              <Stat value={player.assists} label="صناعة" />
            </View>
          </GlassCard>
          {/* End Rating & Stats Section */}

          {/* Start Bio Section */}
          <View style={{ flexDirection: "row-reverse", gap: 10 }}>
            {[
              { icon: "calendar-outline", label: "العمر", value: `${player.age} سنة` },
              { icon: "flag-outline", label: "الجنسية", value: player.nationality },
              { icon: "cash-outline", label: "القيمة", value: player.value },
            ].map((b) => (
              <View key={b.label} style={{ flex: 1, alignItems: "center", gap: 3, padding: 12, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder }}>
                <Ionicons name={b.icon as keyof typeof Ionicons.glyphMap} size={18} color={colors.gold} />
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, lineHeight: 18 }}>{b.label}</Text>
                <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13, lineHeight: 22 }}>{b.value}</Text>
              </View>
            ))}
          </View>
          {/* End Bio Section */}

          {/* Start Career Section */}
          <View>
            <SectionHeader title="المسيرة" />
            <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, overflow: "hidden" }}>
              <View style={{ flexDirection: "row-reverse", padding: 12, backgroundColor: "rgba(243,246,243,0.04)" }}>
                {["الموسم", "النادي", "مباريات", "أهداف"].map((h, i) => (
                  <Text key={h} style={{ flex: i === 1 ? 2 : 1, color: colors.muted, fontFamily: fonts.semi, fontSize: 11, lineHeight: 18, textAlign: i === 0 || i === 1 ? "right" : "center" }}>{h}</Text>
                ))}
              </View>
              {player.career.map((c, i) => (
                <View key={i} style={{ flexDirection: "row-reverse", padding: 12, borderTopWidth: 1, borderTopColor: colors.cardBorder, alignItems: "center" }}>
                  <Text style={{ flex: 1, color: colors.goldSoft, fontFamily: fonts.display, fontSize: 16, textAlign: "right" }}>{c.season}</Text>
                  <Text style={{ flex: 2, color: colors.ink, fontFamily: fonts.medium, fontSize: 13, lineHeight: 22, textAlign: "right" }}>{c.club}</Text>
                  <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.display, fontSize: 18, textAlign: "center" }}>{c.apps}</Text>
                  <Text style={{ flex: 1, color: colors.neon, fontFamily: fonts.display, fontSize: 18, textAlign: "center" }}>{c.goals}</Text>
                </View>
              ))}
            </View>
          </View>
          {/* End Career Section */}
        </View>

        {/* Start Videos Section */}
        <View style={{ marginTop: 22 }}>
          <View style={{ paddingHorizontal: 20 }}>
            <SectionHeader title="فيديوهات" />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
            {player.videos.map((v) => (
              <View key={v.id} style={{ width: 200, gap: 8 }}>
                <View style={{ height: 112, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(57,255,136,0.16)", alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name="play" size={20} color={colors.neon} />
                  </View>
                  <View style={{ position: "absolute", bottom: 8, left: 8, backgroundColor: "rgba(5,7,10,0.8)", borderRadius: 6, paddingHorizontal: 6 }}>
                    <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 13 }}>{v.duration}</Text>
                  </View>
                </View>
                <Text numberOfLines={2} style={{ color: colors.ink, fontFamily: fonts.semi, fontSize: 13, lineHeight: 22, textAlign: "right" }}>{v.title}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
        {/* End Videos Section */}
      </Animated.ScrollView>

      <ScreenTopBar floating actions={[{ icon: "star-outline" }]} />
    </View>
  );
}
