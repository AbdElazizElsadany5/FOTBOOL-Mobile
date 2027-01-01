import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  Image,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import { useMainNav } from "@/navigation/hooks";
import { colors, fonts, radius } from "@/theme/tokens";
import { cairoDateOffset, mobileMatchesApi, resolveLeagueIdFromName, type UnifiedMatch } from "@/services/api";

type DayKey = "yesterday" | "today" | "tomorrow";
type StatusKey = "all" | "live" | "upcoming" | "finished";

function monogram(name: string) {
  const words = String(name || "")
    .replace(/^(FC|SC|AC|CD|UD|SK|RC|US|SV|CF|AS|SS|FK)\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "FV";
  return words.length === 1 ? words[0].slice(0, 2).toUpperCase() : `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function ClubBadge({ uri, name }: { uri?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (uri && /^https?:\/\//.test(uri) && !failed) {
    return <Image source={{ uri }} onError={() => setFailed(true)} style={{ width: 34, height: 34, resizeMode: "contain" }} />;
  }
  return (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: "rgba(57,255,136,0.12)",
        borderWidth: 1,
        borderColor: "rgba(57,255,136,0.3)",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 11 }}>{monogram(name)}</Text>
    </View>
  );
}

export default function MatchesScreen() {
  const navigation = useMainNav();
  const [day, setDay] = useState<DayKey>("today");
  const [status, setStatus] = useState<StatusKey>("all");
  const [majorOnly, setMajorOnly] = useState(false);
  const [search, setSearch] = useState("");

  const [matches, setMatches] = useState<UnifiedMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const dateStr = useMemo(
    () => cairoDateOffset(day === "yesterday" ? -1 : day === "tomorrow" ? 1 : 0),
    [day]
  );

  const loadMatches = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const res = await mobileMatchesApi.getUnified({ date: dateStr, league: "all", status: "all" });
        setMatches(Array.isArray(res?.matches) ? res.matches : []);
      } catch (err: any) {
        setError(err?.message || "تعذر تحميل المباريات الحية");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [dateStr]
  );

  useEffect(() => {
    void loadMatches(false);
  }, [loadMatches]);

  const liveCount = useMemo(() => matches.filter((m) => m.state === "live").length, [matches]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return matches.filter((m) => {
      if (majorOnly && (m.league.tier ?? 4) > 2) return false;
      if (status !== "all" && m.state !== status) return false;
      if (q && !`${m.home.name} ${m.away.name} ${m.league.name} ${m.league.country || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [matches, majorOnly, status, search]);

  const groups = useMemo(() => {
    const map = new Map<
      string,
      { id: string; slug: string | null; name: string; country: string | null; logo: string | null; rows: UnifiedMatch[] }
    >();
    for (const m of filtered) {
      const k = m.league.slug ? `lg-${m.league.slug}` : m.league.id;
      let g = map.get(k);
      if (!g) {
        g = {
          id: k,
          slug: m.league.slug,
          name: m.league.name,
          country: m.league.country,
          logo: m.league.logo || null,
          rows: [],
        };
        map.set(k, g);
      }
      g.rows.push(m);
    }
    return [...map.values()];
  }, [filtered]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 12 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadMatches(true)} tintColor={colors.neon} />}
        >
          {/* Header */}
          <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
                مباشر وموحّد · {dateStr}
              </Text>
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 25, textAlign: "right" }}>المباريات والنتائج</Text>
            </View>
            <Pressable
              onPress={() => navigation.navigate("Leagues")}
              style={{
                flexDirection: "row-reverse",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: radius.pill,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.cardBorder,
              }}
            >
              <Ionicons name="trophy-outline" size={14} color={colors.gold} />
              <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>الدوريات</Text>
            </Pressable>
          </View>

          {/* Search */}
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="ابحث عن فريق أو دوري أو دولة..."
            placeholderTextColor={colors.muted}
            style={{
              height: 42,
              borderRadius: 12,
              paddingHorizontal: 14,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              color: colors.ink,
              fontFamily: fonts.regular,
              textAlign: "right",
            }}
          />

          {/* Day Tabs */}
          <View style={{ flexDirection: "row-reverse", gap: 6, padding: 4, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder }}>
            {(
              [
                ["yesterday", "أمس"],
                ["today", "اليوم"],
                ["tomorrow", "بكرة"],
              ] as const
            ).map(([k, lbl]) => (
              <Pressable
                key={k}
                onPress={() => setDay(k)}
                style={{ flex: 1, paddingVertical: 8, borderRadius: 9, backgroundColor: day === k ? colors.neon : "transparent", alignItems: "center" }}
              >
                <Text style={{ color: day === k ? colors.pitch : colors.muted, fontFamily: fonts.extra, fontSize: 12 }}>{lbl}</Text>
              </Pressable>
            ))}
          </View>

          {/* Status & Tier Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, flexDirection: "row-reverse" }}>
            {(
              [
                ["all", `الكل (${matches.length})`],
                ["live", `● مباشر (${liveCount})`],
                ["upcoming", "لم تبدأ"],
                ["finished", "انتهت"],
              ] as const
            ).map(([k, lbl]) => {
              const active = status === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setStatus(k)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: radius.pill,
                    backgroundColor: active ? (k === "live" ? "#ef4444" : colors.neon) : colors.card,
                    borderWidth: 1,
                    borderColor: active ? (k === "live" ? "#ef4444" : colors.neon) : colors.cardBorder,
                  }}
                >
                  <Text style={{ color: active ? (k === "live" ? "#fff" : colors.pitch) : colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>{lbl}</Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setMajorOnly((v) => !v)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: radius.pill,
                backgroundColor: majorOnly ? "rgba(241,199,102,0.18)" : colors.card,
                borderWidth: 1,
                borderColor: majorOnly ? colors.gold : colors.cardBorder,
              }}
            >
              <Text style={{ color: majorOnly ? colors.gold : colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>
                ★ الدوريات الكبرى فقط
              </Text>
            </Pressable>
          </ScrollView>

          {error ? (
            <View style={{ padding: 14, borderRadius: 14, backgroundColor: "rgba(239,68,68,0.14)", borderWidth: 1, borderColor: "rgba(239,68,68,0.4)", gap: 8 }}>
              <Text style={{ color: "#fca5a5", fontFamily: fonts.semi, fontSize: 12, textAlign: "right" }}>{error}</Text>
              <Pressable onPress={() => void loadMatches(true)} style={{ alignSelf: "flex-end" }}>
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12 }}>إعادة المحاولة</Text>
              </Pressable>
            </View>
          ) : null}

          {loading ? (
            <View style={{ paddingVertical: 50, alignItems: "center", gap: 10 }}>
              <ActivityIndicator size="large" color={colors.neon} />
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 13 }}>جاري تحميل المباريات العالمية...</Text>
            </View>
          ) : groups.length === 0 ? (
            <View style={{ paddingVertical: 46, alignItems: "center", gap: 8 }}>
              <Ionicons name="football-outline" size={38} color={colors.muted} />
              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 14 }}>لا توجد مباريات مطابقة حالياً</Text>
            </View>
          ) : (
            groups.map((g) => (
              <View
                key={g.id}
                style={{
                  borderRadius: 18,
                  backgroundColor: "rgba(11,18,14,0.85)",
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  overflow: "hidden",
                }}
              >
                {/* League Header */}
                {(() => {
                  const targetSlug = g.slug || resolveLeagueIdFromName(g.name);
                  return (
                    <Pressable
                      disabled={!targetSlug}
                      onPress={() => targetSlug && navigation.navigate("LeagueDetail", { id: targetSlug, name: g.name })}
                      style={{
                        flexDirection: "row-reverse",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 14,
                        paddingVertical: 11,
                        backgroundColor: "rgba(57,255,136,0.07)",
                        borderBottomWidth: 1,
                        borderBottomColor: "rgba(255,255,255,0.06)",
                      }}
                    >
                      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10, flex: 1 }}>
                        {g.logo?.startsWith("http") ? (
                          <Image source={{ uri: g.logo }} style={{ width: 24, height: 24, borderRadius: 6, backgroundColor: "#fff", resizeMode: "contain" }} />
                        ) : (
                          <Ionicons name="trophy" size={18} color={colors.neon} />
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }} numberOfLines={1}>
                            {g.name}
                          </Text>
                          {g.country ? (
                            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10, textAlign: "right" }}>{g.country}</Text>
                          ) : null}
                        </View>
                      </View>
                      {targetSlug ? (
                        <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11 }}>الجدول ←</Text>
                      ) : (
                        <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>{g.rows.length}</Text>
                      )}
                    </Pressable>
                  );
                })()}

                {/* Match Rows */}
                <View style={{ padding: 10, gap: 8 }}>
                  {g.rows.map((m) => {
                    const isLive = m.state === "live";
                    const isFinished = m.state === "finished";
                    const timeTxt = m.kickoff
                      ? new Date(m.kickoff).toLocaleTimeString("ar-EG", {
                          hour: "numeric",
                          minute: "2-digit",
                          hour12: true,
                          numberingSystem: "latn",
                        })
                      : "";
                    const statusLabel = isLive
                      ? m.status === "HT" || m.clockLabel === "HT"
                        ? "استراحة"
                        : m.clockLabel
                          ? `${m.clockLabel}′ مباشر`
                          : "مباشر"
                      : isFinished
                        ? "انتهت"
                        : timeTxt || "قادمة";

                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => {
                          navigation.navigate("MatchDetail", {
                            id: m.id,
                            homeName: m.home.name,
                            awayName: m.away.name,
                            leagueName: g.name,
                            homeLogo: m.home.photo,
                            awayLogo: m.away.photo,
                            homeGoals: m.goals.home,
                            awayGoals: m.goals.away,
                            state: m.state,
                            clockLabel: m.clockLabel,
                            kickoff: m.kickoff,
                            venue: m.venue,
                          });
                        }}
                        style={{
                          padding: 12,
                          borderRadius: 14,
                          backgroundColor: "#0D1511",
                          borderWidth: 1,
                          borderColor: isLive ? "rgba(239,68,68,0.45)" : "rgba(255,255,255,0.06)",
                          gap: 8,
                        }}
                      >
                        <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>{timeTxt}</Text>
                          <View
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 2,
                              borderRadius: radius.pill,
                              backgroundColor: isLive ? "rgba(239,68,68,0.18)" : isFinished ? "rgba(57,255,136,0.12)" : "rgba(255,255,255,0.06)",
                            }}
                          >
                            <Text style={{ color: isLive ? "#ff8585" : isFinished ? colors.neon : colors.muted, fontFamily: fonts.extra, fontSize: 10 }}>
                              {statusLabel}
                            </Text>
                          </View>
                        </View>

                        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              navigation.navigate("TeamDetail", {
                                id: m.home.name,
                                name: m.home.name,
                                logo: m.home.photo,
                                leagueName: g.name,
                              });
                            }}
                            style={{ flex: 1, alignItems: "center", gap: 5 }}
                          >
                            <ClubBadge uri={m.home.photo} name={m.home.name} />
                            <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "center" }} numberOfLines={2}>
                              {m.home.name}
                            </Text>
                          </Pressable>

                          <View
                            style={{
                              minWidth: 62,
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 11,
                              backgroundColor: "#060A08",
                              borderWidth: 1,
                              borderColor: isLive ? "rgba(57,255,136,0.45)" : "rgba(255,255,255,0.08)",
                              alignItems: "center",
                            }}
                          >
                            <Text style={{ color: isLive ? colors.neon : colors.ink, fontFamily: fonts.display, fontSize: 20 }}>
                              {isLive || isFinished ? `${m.goals.home ?? 0} : ${m.goals.away ?? 0}` : "VS"}
                            </Text>
                          </View>

                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              navigation.navigate("TeamDetail", {
                                id: m.away.name,
                                name: m.away.name,
                                logo: m.away.photo,
                                leagueName: g.name,
                              });
                            }}
                            style={{ flex: 1, alignItems: "center", gap: 5 }}
                          >
                            <ClubBadge uri={m.away.photo} name={m.away.name} />
                            <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "center" }} numberOfLines={2}>
                              {m.away.name}
                            </Text>
                          </Pressable>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
