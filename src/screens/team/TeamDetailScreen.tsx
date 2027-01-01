import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, Image, ActivityIndicator, RefreshControl } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import SmartCrest from "@/components/SmartCrest";
import { useMainNav } from "@/navigation/hooks";
import { useAppStore } from "@/store/useAppStore";
import { loadLocalFavoriteTeams, saveLocalFavoriteTeams } from "@/services/backgroundAlerts";
import { registerForPushNotifications, syncFavoriteTeamsToPushServer } from "@/services/pushNotifications";
import { syncPinnedLiveNotifications } from "@/services/liveScoreNotification";
import {
  cairoDateOffset,
  mobileContentApi,
  mobileMatchesApi,
  resolveLeagueIdFromName,
  type LiveNewsItem,
  type UnifiedMatch,
} from "@/services/api";
import { colors, fonts, radius } from "@/theme/tokens";
import type { MainStackParamList } from "@/navigation/types";

type Props = NativeStackScreenProps<MainStackParamList, "TeamDetail">;
type Tab = "squad" | "matches" | "news";

type SquadPlayer = {
  id: string;
  name: string;
  arabicName?: string | null;
  position?: string | null;
  photo?: string | null;
  goals?: number | null;
  assists?: number | null;
  clubName?: string | null;
};

const POS_AR: Record<string, string> = {
  GK: "حارس",
  DEF: "مدافع",
  MID: "وسط",
  FWD: "مهاجم",
};

const CLUB_SYNONYMS: string[][] = [
  ["al ahly", "الأهلي", "الاهلي", "ahly"],
  ["zamalek", "الزمالك"],
  ["pyramids", "بيراميدز"],
  ["al hilal", "الهلال"],
  ["al nassr", "النصر"],
  ["al ittihad", "الاتحاد"],
  ["real madrid", "ريال مدريد"],
  ["barcelona", "برشلونة", "برشلونه"],
  ["liverpool", "ليفربول"],
  ["manchester city", "man city", "مانشستر سيتي"],
  ["manchester united", "man utd", "مانشستر يونايتد"],
  ["arsenal", "أرسنال", "ارسنال"],
  ["chelsea", "تشيلسي"],
  ["psg", "paris saint-germain", "باريس سان جيرمان", "باريس"],
  ["bayern", "bayern munich", "بايرن ميونخ", "بايرن"],
];

function normClub(s: string): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(fc|sc|cf|ac|afc|club|al)\b/g, "")
    .replace(/[^a-z0-9\u0600-\u06ff]/g, "")
    .trim();
}

function isSameClubName(a: string, b: string): boolean {
  const na = normClub(a);
  const nb = normClub(b);
  if (!na || !nb) return false;
  if (na === nb || (na.length >= 4 && (na.includes(nb) || nb.includes(na)))) return true;
  const al = String(a || "").toLowerCase();
  const bl = String(b || "").toLowerCase();
  for (const grp of CLUB_SYNONYMS) {
    if (grp.some((g) => al.includes(g)) && grp.some((g) => bl.includes(g))) return true;
  }
  return false;
}

export default function TeamDetailScreen({ route }: Props) {
  const navigation = useMainNav();
  const serverOrigin = useAppStore((s) => s.serverOrigin);
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const userKey = token ? user?.email || user?.name || "member" : "guest";
  const localPrefsKey = `@fotbool_profile_prefs_v2:${userKey}`;

  const rawId = route.params.id || "";
  const teamName = (route.params.name || rawId).trim();
  const initialLogo = route.params.logo || null;
  const leagueName = route.params.leagueName || null;
  const leagueSlug = resolveLeagueIdFromName(leagueName);

  const [tab, setTab] = useState<Tab>("squad");
  const [logo, setLogo] = useState<string | null>(initialLogo);
  const [squad, setSquad] = useState<SquadPlayer[]>([]);
  const [teamMatches, setTeamMatches] = useState<UnifiedMatch[]>([]);
  const [teamNews, setTeamNews] = useState<LiveNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
  const [favToast, setFavToast] = useState<string | null>(null);

  // Load favorite status for this club (local AsyncStorage + legacy list + MongoDB Atlas sync)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [rawPrefs, legacyFavs] = await Promise.all([
          AsyncStorage.getItem(localPrefsKey).catch(() => null),
          loadLocalFavoriteTeams().catch(() => []),
        ]);
        const parsed = rawPrefs ? JSON.parse(rawPrefs) : null;
        const clubs: Array<{ name: string }> = Array.isArray(parsed?.favoriteClubs) ? parsed.favoriteClubs : [];
        const matched =
          clubs.some((c) => isSameClubName(c?.name || "", teamName)) ||
          legacyFavs.some((n) => isSameClubName(n, teamName));
        if (active) setIsFavorite(matched);
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, [localPrefsKey, teamName]);

  const handleToggleFavorite = useCallback(async () => {
    if (!teamName || favBusy) return;
    setFavBusy(true);
    try {
      const raw = await AsyncStorage.getItem(localPrefsKey).catch(() => null);
      const parsed = raw ? JSON.parse(raw) : {};
      const existingClubs: Array<{ name: string; league?: string | null; logo?: string | null }> =
        Array.isArray(parsed?.favoriteClubs) ? parsed.favoriteClubs : [];

      const exists = existingClubs.some((c) => isSameClubName(c?.name || "", teamName));
      const nextClubs = exists
        ? existingClubs.filter((c) => !isSameClubName(c?.name || "", teamName))
        : [...existingClubs, { name: teamName, league: leagueName || null, logo: logo || null }];

      const nextPrefs = {
        favoriteClubs: nextClubs,
        favoriteNationalTeams: Array.isArray(parsed?.favoriteNationalTeams) ? parsed.favoriteNationalTeams : [],
        favoritePlayers: Array.isArray(parsed?.favoritePlayers) ? parsed.favoritePlayers : [],
        xp: Number(parsed?.xp) || user?.xp || 0,
        streak: Number(parsed?.streak) || 0,
      };

      await AsyncStorage.setItem(localPrefsKey, JSON.stringify(nextPrefs)).catch(() => {});
      const names = nextClubs.map((c) => c.name);
      await saveLocalFavoriteTeams(names);

      setIsFavorite(!exists);

      // Enable push notifications & sync favorite teams to MongoDB PushDevice + permanent live scoreboard!
      if (!exists) {
        void registerForPushNotifications(token);
      }
      await syncFavoriteTeamsToPushServer(names, token);
      void syncPinnedLiveNotifications();

      if (token && userKey) {
        fetch(`${serverOrigin}/api/user-preferences`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            user: userKey,
            favoriteClubs: nextClubs,
            alertsEnabled: true,
          }),
        }).catch(() => {});
      }

      setFavToast(
        exists
          ? `تمت إزالة ${teamName} من المفضلة`
          : `تمت إضافة ${teamName} للمفضلة وتفعيل إشعاراته ✓`
      );
      setTimeout(() => setFavToast(null), 2800);
    } finally {
      setFavBusy(false);
    }
  }, [teamName, favBusy, localPrefsKey, leagueName, logo, user?.xp, token, userKey, serverOrigin]);

  const loadClub = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const cleanNorm = normClub(teamName);
        const searchTerm = teamName.replace(/^(club-|team-|espn-|fd-|goal-)/i, "").trim();

        const [playersRes, m0, m1, newsRes] = await Promise.all([
          fetch(`${serverOrigin}/api/players/catalog?mode=leagues&q=${encodeURIComponent(searchTerm)}&limit=40`)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          mobileMatchesApi.getUnified({ date: cairoDateOffset(0), league: "all", status: "all" }).catch(() => null),
          mobileMatchesApi.getUnified({ date: cairoDateOffset(1), league: "all", status: "all" }).catch(() => null),
          mobileContentApi.getLiveNews(30).catch(() => []),
        ]);

        const rawPlayers: any[] = Array.isArray(playersRes?.items) ? playersRes.items : [];
        const matchedPlayers = rawPlayers.filter((p) => {
          const cn = normClub(p?.clubName || "");
          return !cleanNorm || !cn || cn.includes(cleanNorm) || cleanNorm.includes(cn);
        });
        const finalPlayers = (matchedPlayers.length ? matchedPlayers : rawPlayers).map((p: any, idx: number) => ({
          id: String(p.id || `${searchTerm}-${idx}`),
          name: String(p.name || ""),
          arabicName: p.arabicName || null,
          position: p.position || null,
          photo: p.photo || null,
          goals: typeof p.goals === "number" ? p.goals : null,
          assists: typeof p.assists === "number" ? p.assists : null,
          clubName: p.clubName || teamName,
        }));
        setSquad(finalPlayers);

        const allM = [...(m0?.matches || []), ...(m1?.matches || [])];
        const filteredM = allM.filter((m) => {
          const hn = normClub(m.home.name);
          const an = normClub(m.away.name);
          return (
            (hn && cleanNorm && (hn.includes(cleanNorm) || cleanNorm.includes(hn))) ||
            (an && cleanNorm && (an.includes(cleanNorm) || cleanNorm.includes(an)))
          );
        });
        setTeamMatches(filteredM);

        if (!initialLogo && filteredM.length > 0) {
          const first = filteredM[0];
          const isHome = normClub(first.home.name).includes(cleanNorm) || cleanNorm.includes(normClub(first.home.name));
          const foundLogo = isHome ? first.home.photo : first.away.photo;
          if (foundLogo) setLogo(foundLogo);
        }

        const qLower = searchTerm.toLowerCase();
        const filteredNews = (Array.isArray(newsRes) ? newsRes : []).filter((a) =>
          `${a.title} ${a.summary || ""}`.toLowerCase().includes(qLower)
        );
        setTeamNews(filteredNews);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [serverOrigin, teamName, initialLogo]
  );

  useEffect(() => {
    setLogo(initialLogo);
    void loadClub(false);
  }, [loadClub, initialLogo]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar
          title={teamName}
          actions={[
            {
              icon: isFavorite ? "heart" : "heart-outline",
              active: isFavorite,
              activeColor: "#EF4444",
              onPress: () => void handleToggleFavorite(),
            },
          ]}
        />

        <ScrollView
          contentContainerStyle={{ padding: 18, paddingBottom: 60, gap: 16 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadClub(true)} tintColor={colors.neon} />}
        >
          {/* Real Club Hero */}
          <LinearGradient
            colors={["rgba(18, 34, 24, 0.96)", "rgba(8, 14, 10, 0.98)"]}
            style={{
              borderRadius: 22,
              padding: 20,
              borderWidth: 1,
              borderColor: isFavorite ? "rgba(239,68,68,0.45)" : "rgba(57,255,136,0.28)",
              alignItems: "center",
              gap: 10,
            }}
          >
            <SmartCrest uri={logo} name={teamName} size={76} circle />
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 22, textAlign: "center" }}>{teamName}</Text>
            {leagueName ? (
              <Pressable
                disabled={!leagueSlug}
                onPress={() => leagueSlug && navigation.navigate("LeagueDetail", { id: leagueSlug, name: leagueName })}
                style={{
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 5,
                  borderRadius: radius.pill,
                  backgroundColor: "rgba(57,255,136,0.12)",
                  borderWidth: 1,
                  borderColor: "rgba(57,255,136,0.3)",
                }}
              >
                <Ionicons name="trophy-outline" size={13} color={colors.neon} />
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12 }}>{leagueName}</Text>
                {leagueSlug ? <Ionicons name="chevron-back" size={13} color={colors.neon} /> : null}
              </Pressable>
            ) : null}

            {/* Heart Favorite + Automatic Notifications Toggle */}
            <Pressable
              disabled={favBusy}
              onPress={() => void handleToggleFavorite()}
              style={{
                marginTop: 4,
                flexDirection: "row-reverse",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 16,
                paddingVertical: 9,
                borderRadius: radius.pill,
                backgroundColor: isFavorite ? "rgba(239,68,68,0.16)" : "rgba(255,255,255,0.06)",
                borderWidth: 1.2,
                borderColor: isFavorite ? "rgba(239,68,68,0.65)" : "rgba(57,255,136,0.35)",
              }}
            >
              <Ionicons
                name={isFavorite ? "heart" : "heart-outline"}
                size={18}
                color={isFavorite ? "#EF4444" : colors.neon}
              />
              <Text
                style={{
                  color: isFavorite ? "#FCA5A5" : colors.ink,
                  fontFamily: fonts.extra,
                  fontSize: 12.5,
                }}
              >
                {isFavorite ? "في المفضلة · الإشعارات مفعّلة" : "أضف للمفضلة وفعّل الإشعارات"}
              </Text>
              {isFavorite ? <Ionicons name="notifications" size={14} color={colors.neon} /> : null}
            </Pressable>

            {favToast ? (
              <Text
                style={{
                  color: colors.neon,
                  fontFamily: fonts.bold,
                  fontSize: 11.5,
                  textAlign: "center",
                  marginTop: 2,
                }}
              >
                {favToast}
              </Text>
            ) : null}
          </LinearGradient>

          {/* Tabs */}
          <View style={{ flexDirection: "row-reverse", gap: 8 }}>
            {(
              [
                ["squad", `التشكيلة (${squad.length})`],
                ["matches", `المباريات (${teamMatches.length})`],
                ["news", `الأخبار (${teamNews.length})`],
              ] as const
            ).map(([k, lbl]) => {
              const active = tab === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setTab(k)}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: radius.pill,
                    backgroundColor: active ? colors.neon : colors.card,
                    borderWidth: 1,
                    borderColor: active ? colors.neon : colors.cardBorder,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.extra, fontSize: 11.5 }}>{lbl}</Text>
                </Pressable>
              );
            })}
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={colors.neon} style={{ marginTop: 24 }} />
          ) : tab === "squad" ? (
            squad.length === 0 ? (
              <GlassCard>
                <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 13, textAlign: "center" }}>
                  لا توجد قائمة لاعبين مفصلة متاحة حالياً لنادي {teamName}.
                </Text>
              </GlassCard>
            ) : (
              <View style={{ gap: 8 }}>
                {squad.map((p) => {
                  const photoUri = p.photo
                    ? p.photo.startsWith("http")
                      ? `${serverOrigin}/api/img-proxy?url=${encodeURIComponent(p.photo)}`
                      : `${serverOrigin}${p.photo}`
                    : null;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() =>
                        navigation.navigate("PlayerDetail", {
                          id: p.id,
                          name: p.name,
                          club: p.clubName || teamName,
                          photo: p.photo || null,
                        })
                      }
                      style={{
                        flexDirection: "row-reverse",
                        alignItems: "center",
                        gap: 12,
                        padding: 12,
                        borderRadius: 14,
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.cardBorder,
                      }}
                    >
                      {photoUri ? (
                        <Image source={{ uri: photoUri }} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: "#0E1712" }} />
                      ) : (
                        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(57,255,136,0.14)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 15 }}>
                            {p.name.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5, textAlign: "right" }} numberOfLines={1}>
                          {p.arabicName || p.name}
                        </Text>
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                          {POS_AR[p.position || ""] || p.position || "لاعب"}
                          {typeof p.goals === "number" ? ` · ⚽ ${p.goals}` : ""}
                          {typeof p.assists === "number" ? ` · 🅰️ ${p.assists}` : ""}
                        </Text>
                      </View>
                      <Ionicons name="chevron-back" size={16} color={colors.neon} />
                    </Pressable>
                  );
                })}
              </View>
            )
          ) : tab === "matches" ? (
            teamMatches.length === 0 ? (
              <GlassCard>
                <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 13, textAlign: "center" }}>
                  لا توجد مباريات اليوم أو غداً لنادي {teamName}.
                </Text>
              </GlassCard>
            ) : (
              <View style={{ gap: 10 }}>
                {teamMatches.map((m) => (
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
                      padding: 13,
                      borderRadius: 15,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: m.state === "live" ? "rgba(239,68,68,0.5)" : colors.cardBorder,
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>
                        {m.home.name} × {m.away.name}
                      </Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                        {m.league.name}
                      </Text>
                    </View>
                    <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 9, backgroundColor: "rgba(57,255,136,0.14)" }}>
                      <Text style={{ color: m.state === "live" ? "#ff7b7b" : colors.neon, fontFamily: fonts.extra, fontSize: 13 }}>
                        {m.state === "live" || m.state === "finished" ? `${m.goals.home ?? 0} - ${m.goals.away ?? 0}` : "VS"}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )
          ) : teamNews.length === 0 ? (
            <GlassCard>
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 13, textAlign: "center" }}>
                لا توجد أخبار جديدة مرتبطة بنادي {teamName} حالياً.
              </Text>
            </GlassCard>
          ) : (
            <View style={{ gap: 10 }}>
              {teamNews.map((a) => (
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
                    padding: 14,
                    borderRadius: 14,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    gap: 5,
                  }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13.5, textAlign: "right", lineHeight: 22 }}>
                    {a.title}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                    {a.source} · {a.time}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
