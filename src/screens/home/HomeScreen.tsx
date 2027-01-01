import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Image,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import StadiumGlow from "@/components/StadiumGlow";
import GlassCard from "@/components/GlassCard";
import SectionHeader from "@/components/SectionHeader";
import SmartCrest from "@/components/SmartCrest";
import { useMainNav } from "@/navigation/hooks";
import { useAppStore } from "@/store/useAppStore";
import { loadLocalFavoriteTeams } from "@/services/backgroundAlerts";
import { useFrame } from "@/theme/useFrame";
import { colors, fonts, radius } from "@/theme/tokens";
import {
  WORLD_COMPETITIONS,
  cairoDateOffset,
  mobileContentApi,
  mobileMatchesApi,
  type LiveNewsItem,
  type UnifiedMatch,
} from "@/services/api";

const PAD = 18;

const FAV_SYNONYMS: Record<string, string[]> = {
  "الأهلي": ["al ahly", "الأهلي", "ahly"],
  "الزمالك": ["zamalek", "الزمالك"],
  "بيراميدز": ["pyramids", "بيراميدز"],
  "الهلال": ["al hilal", "الهلال"],
  "النصر": ["al nassr", "النصر"],
  "الاتحاد": ["al ittihad", "الاتحاد"],
  "ريال مدريد": ["real madrid", "ريال مدريد"],
  "برشلونة": ["barcelona", "برشلونة"],
  "ليفربول": ["liverpool", "ليفربول"],
  "مانشستر سيتي": ["manchester city", "man city", "مانشستر سيتي"],
  "أرسنال": ["arsenal", "أرسنال"],
};

function textMatchesFav(text: string, favs: string[]): boolean {
  const t = String(text || "").toLowerCase();
  if (!t || !favs.length) return false;
  return favs.some((f) => {
    const fl = f.toLowerCase().trim();
    if (!fl) return false;
    if (t.includes(fl)) return true;
    for (const syns of Object.values(FAV_SYNONYMS)) {
      if (syns.some((s) => fl.includes(s) || s.includes(fl))) {
        if (syns.some((s) => t.includes(s))) return true;
      }
    }
    return false;
  });
}

export default function HomeScreen() {
  const navigation = useMainNav();
  const tabsNav = useNavigation<any>();
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const themeMode = useAppStore((s) => s.themeMode);
  const toggleThemeMode = useAppStore((s) => s.toggleThemeMode);
  const { width } = useFrame();
  const cardWidth = Math.min(Math.max(width - 68, 210), 255);

  const [allTodayMatches, setAllTodayMatches] = useState<UnifiedMatch[]>([]);
  const [liveMatches, setLiveMatches] = useState<UnifiedMatch[]>([]);
  const [news, setNews] = useState<LiveNewsItem[]>([]);
  const [favClubs, setFavClubs] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const displayName = user?.name || "زائر FOTBOOL";
  const isAdmin = user?.role === "admin";
  const userKey = token ? user?.email || user?.name || "member" : "guest";

  const loadFavorites = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(`@fotbool_profile_prefs_v2:${userKey}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.favoriteClubs) && parsed.favoriteClubs.length > 0) {
          setFavClubs(parsed.favoriteClubs.map((c: any) => String(c?.name || "")).filter(Boolean));
          return;
        }
      }
      const local = await loadLocalFavoriteTeams();
      setFavClubs(local);
    } catch {}
  }, [userKey]);

  useFocusEffect(
    useCallback(() => {
      void loadFavorites();
    }, [loadFavorites])
  );

  const loadHome = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [mRes, nRes] = await Promise.all([
        mobileMatchesApi.getUnified({ date: cairoDateOffset(0), league: "all", status: "all" }).catch(() => null),
        mobileContentApi.getLiveNews(24).catch(() => []),
      ]);
      const allM = Array.isArray(mRes?.matches) ? mRes.matches : [];
      setAllTodayMatches(allM);
      const liveFirst = [
        ...allM.filter((m) => m.state === "live"),
        ...allM.filter((m) => m.state !== "live"),
      ].slice(0, 8);
      setLiveMatches(liveFirst);
      setNews(Array.isArray(nRes) ? nRes : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadHome(false);
    void loadFavorites();
  }, [loadHome, loadFavorites]);

  const favMatches = useMemo(() => {
    if (!favClubs.length) return [];
    return allTodayMatches
      .filter((m) => textMatchesFav(m.home.name, favClubs) || textMatchesFav(m.away.name, favClubs))
      .slice(0, 5);
  }, [allTodayMatches, favClubs]);

  const favNews = useMemo(() => {
    if (!favClubs.length) return [];
    return news
      .filter((n) => textMatchesFav(`${n.title} ${n.summary || ""}`, favClubs))
      .slice(0, 4);
  }, [news, favClubs]);

  const breaking = news[0];
  const latest = news.slice(1, 6);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: 130 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadHome(true)} tintColor={colors.neon} />}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: "row-reverse",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: PAD,
              paddingTop: 10,
              paddingBottom: 16,
            }}
          >
            <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12 }}>
              <LinearGradient colors={[colors.neon, colors.gold]} style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 18 }}>{displayName.charAt(0)}</Text>
              </LinearGradient>
              <View>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>أهلاً بك،</Text>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 17, textAlign: "right" }}>{displayName}</Text>
              </View>
            </View>
            <View style={{ flexDirection: "row-reverse", gap: 8 }}>
              <Pressable
                onPress={toggleThemeMode}
                style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card }}
              >
                <Ionicons name={themeMode === "light" ? "moon" : "sunny"} size={19} color={themeMode === "light" ? colors.ink : colors.gold} />
              </Pressable>
              <Pressable
                onPress={() => navigation.navigate("Notifications")}
                style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card }}
              >
                <Ionicons name="notifications-outline" size={19} color={colors.ink} />
              </Pressable>
              <Pressable
                onPress={() => navigation.navigate("Search")}
                style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card }}
              >
                <Ionicons name="search" size={19} color={colors.ink} />
              </Pressable>
            </View>
          </View>

          {/* FIRST SECTION: User's Favorite Clubs, Their Matches & Their News */}
          <View style={{ paddingHorizontal: PAD, marginBottom: 18 }}>
            <GlassCard accent="neon">
              <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 7 }}>
                  <Ionicons name="star" size={16} color={colors.neon} />
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14.5 }}>
                    أنديتي المفضلة · مبارياتها وأخبارها
                  </Text>
                </View>
                <Pressable onPress={() => tabsNav.navigate("Profile")}>
                  <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12 }}>
                    {favClubs.length ? "تعديل ←" : "+ اختر الآن"}
                  </Text>
                </Pressable>
              </View>

              {favClubs.length === 0 ? (
                <Pressable
                  onPress={() => tabsNav.navigate("Profile")}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    backgroundColor: "rgba(57,255,136,0.08)",
                    borderWidth: 1,
                    borderColor: "rgba(57,255,136,0.25)",
                  }}
                >
                  <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 12.5, textAlign: "right", lineHeight: 20 }}>
                    اختر أنديتك المفضلة من البروفايل لتظهر مبارياتها المباشرة وأخبارها هنا أولاً وتصلك إشعارات فورية بها.
                  </Text>
                </Pressable>
              ) : (
                <View style={{ gap: 10 }}>
                  {/* Chosen Favorite Club Pills */}
                  <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 6 }}>
                    {favClubs.slice(0, 8).map((c) => (
                      <View
                        key={c}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: radius.pill,
                          backgroundColor: "rgba(57,255,136,0.12)",
                          borderWidth: 1,
                          borderColor: "rgba(57,255,136,0.3)",
                        }}
                      >
                        <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11.5 }}>{c}</Text>
                      </View>
                    ))}
                  </View>

                  {/* Favorite Clubs Today's Matches */}
                  {favMatches.length > 0 ? (
                    <View style={{ gap: 7 }}>
                      <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11.5, textAlign: "right" }}>
                        مباريات أنديتك اليوم ({favMatches.length})
                      </Text>
                      {favMatches.map((m) => (
                        <Pressable
                          key={`fav-${m.id}`}
                          onPress={() =>
                            navigation.navigate("MatchDetail", {
                              id: m.id,
                              homeName: m.home.name,
                              awayName: m.away.name,
                              leagueName: m.league.name,
                              homeLogo: m.home.photo,
                              awayLogo: m.away.photo,
                              homeGoals: m.goals.home,
                              awayGoals: m.goals.away,
                              state: m.state,
                              clockLabel: m.clockLabel,
                              kickoff: m.kickoff,
                              venue: m.venue,
                            })
                          }
                          style={{
                            padding: 10,
                            borderRadius: 12,
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: m.state === "live" ? "rgba(220,38,38,0.45)" : colors.cardBorder,
                            flexDirection: "row-reverse",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 12.5, textAlign: "right" }} numberOfLines={1}>
                              {m.home.name} × {m.away.name}
                            </Text>
                            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10.5, textAlign: "right" }}>
                              {m.league.name}
                            </Text>
                          </View>
                          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: m.state === "live" ? colors.dangerSoft : colors.scoreBox }}>
                            <Text style={{ color: m.state === "live" ? colors.danger : colors.neon, fontFamily: fonts.extra, fontSize: 12.5 }}>
                              {m.state === "live" || m.state === "finished"
                                ? `${m.goals.home ?? 0} - ${m.goals.away ?? 0}`
                                : m.kickoff
                                  ? new Date(m.kickoff).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit", hour12: true })
                                  : "اليوم"}
                            </Text>
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>
                      لا توجد مباريات اليوم لأنديتك المفضلة حالياً.
                    </Text>
                  )}

                  {/* Favorite Clubs Latest News */}
                  {favNews.length > 0 && (
                    <View style={{ gap: 6, marginTop: 2 }}>
                      <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11.5, textAlign: "right" }}>
                        أخبار أنديتك ({favNews.length})
                      </Text>
                      {favNews.map((n) => (
                        <Pressable
                          key={`fnews-${n.id}`}
                          onPress={() =>
                            navigation.navigate("NewsDetail", {
                              id: n.id,
                              title: n.title,
                              summary: n.summary,
                              source: n.source,
                              time: n.time,
                              category: n.category,
                              url: n.url,
                            })
                          }
                          style={{
                            paddingVertical: 8,
                            paddingHorizontal: 10,
                            borderRadius: 10,
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: colors.cardBorder,
                          }}
                        >
                          <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "right", lineHeight: 19 }} numberOfLines={2}>
                            {n.title}
                          </Text>
                          <Text style={{ color: colors.goldSoft, fontFamily: fonts.regular, fontSize: 10, textAlign: "right", marginTop: 2 }}>
                            {n.source} · {n.time}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </GlassCard>
          </View>

          {/* Quick Hub Grid (Full Web Parity!) */}
          <View style={{ paddingHorizontal: PAD, marginBottom: 20, flexDirection: "row-reverse", flexWrap: "wrap", gap: 10 }}>
            {[
              { title: "المحلل الذكي AI", icon: "sparkles" as const, color: colors.neon, onPress: () => navigation.navigate("AiAnalyst") },
              { title: "مركز التوقعات", icon: "locate" as const, color: colors.gold, onPress: () => navigation.navigate("Predictions") },
              { title: "ألعاب وتحديات", icon: "game-controller" as const, color: "#38BDF8", onPress: () => navigation.navigate("Games") },
              { title: "مجتمع الجماهير", icon: "chatbubbles" as const, color: "#A78BFA", onPress: () => navigation.navigate("Community") },
              { title: "الدوريات (30+)", icon: "trophy" as const, color: colors.gold, onPress: () => navigation.navigate("Leagues") },
              { title: "باقات بريميوم", icon: "diamond" as const, color: "#F472B6", onPress: () => navigation.navigate("Premium") },
              { title: "نجوم العالم", icon: "people" as const, color: colors.neon, onPress: () => tabsNav.navigate("Players") },
              ...(isAdmin
                ? [{ title: "الإدارة والـ SOC", icon: "shield-checkmark" as const, color: "#F1C766", onPress: () => navigation.navigate("Admin") }]
                : [{ title: "فانتازي FPL", icon: "shirt" as const, color: "#38BDF8", onPress: () => tabsNav.navigate("Fantasy") }]),
            ].map((item) => (
              <Pressable
                key={item.title}
                onPress={item.onPress}
                style={{
                  width: "48%",
                  padding: 12,
                  borderRadius: 15,
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  gap: 9,
                }}
              >
                <Ionicons name={item.icon} size={19} color={item.color} />
                <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 12.5, flex: 1, textAlign: "right" }}>
                  {item.title}
                </Text>
              </Pressable>
            ))}
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={colors.neon} style={{ marginVertical: 40 }} />
          ) : (
            <>
              {/* Breaking News */}
              {breaking ? (
                <Pressable
                  onPress={() =>
                    navigation.navigate("NewsDetail", {
                      id: breaking.id,
                      title: breaking.title,
                      summary: breaking.summary,
                      source: breaking.source,
                      time: breaking.time,
                      category: breaking.category,
                      url: breaking.url,
                    })
                  }
                  style={{ paddingHorizontal: PAD, marginBottom: 22 }}
                >
                  <GlassCard accent="gold" intensity={34}>
                    <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <View style={{ backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 }}>
                        <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 11 }}>عاجل مباشر</Text>
                      </View>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>{breaking.time}</Text>
                    </View>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 17, lineHeight: 28, textAlign: "right" }}>
                      {breaking.title}
                    </Text>
                    <Text style={{ color: colors.goldSoft, fontFamily: fonts.medium, fontSize: 11, textAlign: "right", marginTop: 6 }}>
                      {breaking.source}
                    </Text>
                  </GlassCard>
                </Pressable>
              ) : null}

              {/* Live & Featured Matches — Vertical Stacked Cards with Club Logos */}
              <View style={{ marginBottom: 22, paddingHorizontal: PAD }}>
                <SectionHeader title="مباريات اليوم والمباشر" onSeeAll={() => tabsNav.navigate("Matches")} />
                {liveMatches.length === 0 ? (
                  <GlassCard>
                    <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 13, textAlign: "center" }}>
                      لا توجد مباريات متاحة اليوم حالياً.
                    </Text>
                  </GlassCard>
                ) : (
                  <View style={{ gap: 11 }}>
                    {liveMatches.map((m) => {
                      const isLive = m.state === "live";
                      const isFinished = m.state === "finished";
                      const kickoffTime = m.kickoff
                        ? new Date(m.kickoff).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit", hour12: true })
                        : "";
                      return (
                        <Pressable
                          key={m.id}
                          onPress={() =>
                            navigation.navigate("MatchDetail", {
                              id: m.id,
                              homeName: m.home.name,
                              awayName: m.away.name,
                              leagueName: m.league.name,
                              homeLogo: m.home.photo,
                              awayLogo: m.away.photo,
                              homeGoals: m.goals.home,
                              awayGoals: m.goals.away,
                              state: m.state,
                              clockLabel: m.clockLabel,
                              kickoff: m.kickoff,
                              venue: m.venue,
                            })
                          }
                          style={{
                            padding: 14,
                            borderRadius: 18,
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: isLive ? "rgba(239,68,68,0.5)" : colors.cardBorder,
                            gap: 11,
                          }}
                        >
                          {/* League & Status Row */}
                          <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                            <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6, flex: 1 }}>
                              <SmartCrest uri={m.league.logo} name={m.league.name} size={18} accentColor={colors.gold} isLeague />
                              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11, flex: 1, textAlign: "right" }} numberOfLines={1}>
                                {m.league.name}
                              </Text>
                            </View>
                            <View
                              style={{
                                paddingHorizontal: 9,
                                paddingVertical: 3,
                                borderRadius: radius.pill,
                                backgroundColor: isLive ? colors.dangerSoft : isFinished ? colors.surface : colors.scoreBox,
                              }}
                            >
                              <Text style={{ color: isLive ? colors.danger : isFinished ? colors.muted : colors.neon, fontFamily: fonts.extra, fontSize: 10.5 }}>
                                {isLive ? `● ${m.clockLabel ? `${m.clockLabel}' ` : ""}مباشر` : isFinished ? "انتهت" : kickoffTime || "قادمة"}
                              </Text>
                            </View>
                          </View>

                          {/* Teams with Logos + Score (LTR to prevent reversed score) */}
                          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                navigation.navigate("TeamDetail", { id: m.home.name, name: m.home.name, logo: m.home.photo, leagueName: m.league.name });
                              }}
                              style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}
                            >
                              <SmartCrest uri={m.home.photo} name={m.home.name} size={30} circle />
                              <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.extra, fontSize: 12.5, textAlign: "left" }} numberOfLines={2}>
                                {m.home.name}
                              </Text>
                            </Pressable>

                            <View
                              style={{
                                minWidth: 64,
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: 12,
                                backgroundColor: colors.scoreBox,
                                borderWidth: 1,
                                borderColor: isLive ? "rgba(220,38,38,0.4)" : colors.glassBorder,
                                alignItems: "center",
                              }}
                            >
                              <Text style={{ color: isLive ? colors.danger : colors.neon, fontFamily: fonts.display, fontSize: 18 }}>
                                {m.state === "upcoming" ? "VS" : `${m.goals.home ?? 0} - ${m.goals.away ?? 0}`}
                              </Text>
                            </View>

                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                navigation.navigate("TeamDetail", { id: m.away.name, name: m.away.name, logo: m.away.photo, leagueName: m.league.name });
                              }}
                              style={{ flex: 1, flexDirection: "row-reverse", alignItems: "center", gap: 8 }}
                            >
                              <SmartCrest uri={m.away.photo} name={m.away.name} size={30} accentColor={colors.gold} circle />
                              <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.extra, fontSize: 12.5, textAlign: "right" }} numberOfLines={2}>
                                {m.away.name}
                              </Text>
                            </Pressable>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* World Leagues Strip */}
              <View style={{ marginBottom: 22 }}>
                <View style={{ paddingHorizontal: PAD }}>
                  <SectionHeader title="أبرز الدوريات العالمية" onSeeAll={() => navigation.navigate("Leagues")} />
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAD, gap: 8, flexDirection: "row-reverse" }}>
                  {WORLD_COMPETITIONS.slice(0, 14).map((c) => (
                    <Pressable
                      key={c.id}
                      onPress={() => navigation.navigate("LeagueDetail", { id: c.id, name: c.name })}
                      style={{
                        flexDirection: "row-reverse",
                        alignItems: "center",
                        gap: 7,
                        paddingHorizontal: 13,
                        paddingVertical: 8,
                        borderRadius: radius.pill,
                        borderWidth: 1,
                        borderColor: colors.cardBorder,
                        backgroundColor: colors.card,
                      }}
                    >
                      <Text style={{ fontSize: 15 }}>{c.icon}</Text>
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>{c.name}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>

              {/* Latest News */}
              {latest.length > 0 && (
                <View style={{ paddingHorizontal: PAD, gap: 10 }}>
                  <SectionHeader title="آخر الأخبار العالمية" />
                  {latest.map((a) => (
                    <Pressable
                      key={a.id}
                      onPress={() =>
                        navigation.navigate("NewsDetail", {
                          id: a.id,
                          title: a.title,
                          summary: a.summary,
                          source: a.source,
                          time: a.time,
                          category: a.category,
                          url: a.url,
                        })
                      }
                      style={{
                        padding: 13,
                        borderRadius: 15,
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.cardBorder,
                        flexDirection: "row-reverse",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      {a.image?.startsWith("http") ? (
                        <Image source={{ uri: a.image }} style={{ width: 64, height: 64, borderRadius: 10 }} />
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13, textAlign: "right", lineHeight: 22 }} numberOfLines={2}>
                          {a.title}
                        </Text>
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right", marginTop: 4 }}>
                          {a.source} · {a.time}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
