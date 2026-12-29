import React, { useState } from "react";
import { View, Text, Pressable } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import StadiumGlow from "@/components/StadiumGlow";
import ParallaxHero from "@/components/ParallaxHero";
import ScreenTopBar from "@/components/ScreenTopBar";
import SegmentedTabs from "@/components/SegmentedTabs";
import GlassCard from "@/components/GlassCard";
import TeamCrest from "@/components/TeamCrest";
import MatchRow from "@/components/MatchRow";
import { useMainNav } from "@/navigation/hooks";
import { colors, fonts, radius } from "@/theme/tokens";
import { articles, getTeam, matches, players, squadFor, transfersFor } from "@/data/football";
import type { MainStackParamList } from "@/navigation/types";

type Props = NativeStackScreenProps<MainStackParamList, "TeamDetail">;
type Tab = "squad" | "matches" | "transfers" | "news";

const TABS: { key: Tab; label: string }[] = [
  { key: "squad", label: "التشكيلة" },
  { key: "matches", label: "المباريات" },
  { key: "transfers", label: "الانتقالات" },
  { key: "news", label: "الأخبار" },
];

const POS = ["حارس", "مدافع", "مدافع", "مدافع", "مدافع", "وسط", "وسط", "وسط", "جناح", "مهاجم", "جناح"];
const HERO = 300;

export default function TeamDetailScreen({ route }: Props) {
  const navigation = useMainNav();
  const team = getTeam(route.params.id);
  const [tab, setTab] = useState<Tab>("squad");
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  const squad = squadFor(team.id);
  const teamMatches = matches.filter((m) => m.homeId === team.id || m.awayId === team.id);
  const teamNews = articles.filter((a) => a.teamId === team.id);
  const newsList = teamNews.length > 0 ? teamNews : articles.slice(0, 2);

  return (
    <View style={{ flex: 1 }}>
      <StadiumGlow variant="neon" />
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        {/* Start Hero Section */}
        <ParallaxHero scrollY={scrollY} height={HERO} tint={team.color}>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", paddingBottom: 22, gap: 10 }}>
            <TeamCrest teamId={team.id} size={104} />
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 28, lineHeight: 46 }}>{team.name}</Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 13, lineHeight: 22 }}>
              {team.league} · تأسس {team.founded}
            </Text>
          </View>
        </ParallaxHero>
        {/* End Hero Section */}

        <View style={{ paddingHorizontal: 20, gap: 18 }}>
          {/* Start Stadium Section */}
          <GlassCard accent="gold">
            <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 14 }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(216,178,92,0.14)" }}>
                <Ionicons name="business" size={22} color={colors.gold} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 15, lineHeight: 26, textAlign: "right" }}>{team.stadium}</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, lineHeight: 20, textAlign: "right" }}>
                  {team.city} · سعة {team.capacity}
                </Text>
              </View>
            </View>
          </GlassCard>
          {/* End Stadium Section */}

          <SegmentedTabs tabs={TABS} value={tab} onChange={setTab} />

          {/* Start Squad Section */}
          {tab === "squad" && (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 12, lineHeight: 20, textAlign: "right" }}>
                التشكيل الأساسي ({team.formation})
              </Text>
              {squad.map((name, i) => {
                const known = players.find((p) => p.name.includes(name) || name.includes(p.name.split(" ").slice(-1)[0]));
                return (
                  <Pressable
                    key={i}
                    disabled={!known}
                    onPress={() => known && navigation.navigate("PlayerDetail", { id: known.id })}
                    style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder }}
                  >
                    <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: team.color }}>
                      <Text style={{ color: colors.pitch, fontFamily: fonts.display, fontSize: 18 }}>{i + 1}</Text>
                    </View>
                    <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.bold, fontSize: 14, lineHeight: 24, textAlign: "right" }}>{name}</Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, lineHeight: 20 }}>{POS[i]}</Text>
                    {known && <Ionicons name="chevron-back" size={16} color={colors.neon} />}
                  </Pressable>
                );
              })}
            </View>
          )}
          {/* End Squad Section */}

          {/* Start Matches Section */}
          {tab === "matches" && (
            <View style={{ gap: 10 }}>
              {teamMatches.length === 0 ? (
                <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 14, lineHeight: 24, textAlign: "center", marginTop: 20 }}>مفيش مباريات متاحة</Text>
              ) : (
                teamMatches.map((m) => <MatchRow key={m.id} match={m} onPress={() => navigation.navigate("MatchDetail", { id: m.id })} />)
              )}
            </View>
          )}
          {/* End Matches Section */}

          {/* Start Transfers Section */}
          {tab === "transfers" && (
            <View style={{ gap: 10 }}>
              {transfersFor(team.id).map((t) => (
                <View key={t.id} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder }}>
                  <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: t.type === "in" ? "rgba(57,255,136,0.12)" : "rgba(255,90,90,0.12)" }}>
                    <Ionicons name={t.type === "in" ? "arrow-down" : "arrow-up"} size={18} color={t.type === "in" ? colors.neon : colors.danger} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14, lineHeight: 24, textAlign: "right" }}>{t.player}</Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, lineHeight: 20, textAlign: "right" }}>
                      {t.type === "in" ? "من" : "إلى"} {t.from}
                    </Text>
                  </View>
                  <Text style={{ color: colors.gold, fontFamily: fonts.display, fontSize: 20 }}>{t.fee}</Text>
                </View>
              ))}
            </View>
          )}
          {/* End Transfers Section */}

          {/* Start News Section */}
          {tab === "news" && (
            <View style={{ gap: 10 }}>
              {newsList.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => navigation.navigate("NewsDetail", { id: a.id })}
                  style={{ padding: 14, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, gap: 6 }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14, lineHeight: 24, textAlign: "right" }}>{a.title}</Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, lineHeight: 18, textAlign: "right" }}>{a.category} · {a.time}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {/* End News Section */}
        </View>
      </Animated.ScrollView>

      <ScreenTopBar floating actions={[{ icon: "notifications-outline" }]} />
    </View>
  );
}
