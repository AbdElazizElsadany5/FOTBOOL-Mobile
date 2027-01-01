import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, Image, ActivityIndicator, RefreshControl, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import { useMainNav } from "@/navigation/hooks";
import { colors, fonts, radius } from "@/theme/tokens";
import { cairoDateOffset, mobileLeaguesApi, type LiveLeagueResponse } from "@/services/api";
import type { MainStackParamList } from "@/navigation/types";

type Props = NativeStackScreenProps<MainStackParamList, "LeagueDetail">;

export default function LeagueDetailScreen({ route }: Props) {
  const navigation = useMainNav();
  const { id, name } = route.params;
  const [tab, setTab] = useState<"table" | "scorers" | "matches" | "clubs">("table");
  const [stageKey, setStageKey] = useState("");
  const [roundFilter, setRoundFilter] = useState<string>("today_live");
  const [roundPickerOpen, setRoundPickerOpen] = useState(false);
  const [data, setData] = useState<LiveLeagueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (force = false) => {
      if (force) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await mobileLeaguesApi.getLiveLeague(id, force);
        setData(res);
        if (res.stages?.length) {
          const def = res.stages.find((s) => s.key === "Current") || res.stages[0];
          setStageKey((prev) => prev || def.key);
        }
      } catch {}
      setLoading(false);
      setRefreshing(false);
    },
    [id]
  );

  useEffect(() => {
    setRoundFilter("today_live");
    setStageKey("");
  }, [id]);

  useEffect(() => {
    void load(false);
    const timer = setInterval(() => {
      void load(false);
    }, 5 * 60_000);
    return () => clearInterval(timer);
  }, [load]);

  const title = data?.nameAr || name || id;
  const tableRows =
    (stageKey && data?.stages?.find((s) => s.key === stageKey)?.rows) || data?.table || [];

  const getMatchRoundNum = (m: any): number | null => {
    if (typeof m?.roundNumber === "number" && m.roundNumber > 0) return m.roundNumber;
    if (m?.round) {
      const n = parseInt(String(m.round).replace(/\D+/g, ""), 10);
      if (Number.isFinite(n) && n > 0) return n;
    }
    return null;
  };

  const availableRounds: number[] = useMemo(() => {
    const set = new Set<number>();
    const fromApi: number[] = Array.isArray((data as any)?.availableRounds) ? (data as any).availableRounds : [];
    fromApi.forEach((r) => { if (typeof r === "number" && r > 0) set.add(r); });
    if (data?.matches) {
      [...(data.matches.live || []), ...(data.matches.upcoming || []), ...(data.matches.finished || [])].forEach((m) => {
        const rn = getMatchRoundNum(m);
        if (rn) set.add(rn);
      });
    }
    return [...set].sort((a, b) => a - b);
  }, [data]);

  const currentRound: number | null = useMemo(() => {
    if (typeof (data as any)?.currentRound === "number" && (data as any).currentRound > 0) {
      return (data as any).currentRound;
    }
    return availableRounds.length ? availableRounds[availableRounds.length - 1] : null;
  }, [data, availableRounds]);

  const matchesList = useMemo(() => {
    if (!data) return [];
    const combined = [...(data.matches?.live || []), ...(data.matches?.upcoming || []), ...(data.matches?.finished || [])];

    let base = combined;
    if (roundFilter === "today_live") {
      const today = cairoDateOffset(0);
      const todayOrLive = combined.filter(
        (m) => m.state === "live" || (m.kickoff && String(m.kickoff).slice(0, 10) === today)
      );
      if (todayOrLive.length > 0) {
        base = todayOrLive;
      } else if (currentRound) {
        base = combined.filter((m) => getMatchRoundNum(m) === currentRound);
      } else {
        base = [...(data.matches?.live || []), ...(data.matches?.upcoming || []).slice(0, 12), ...(data.matches?.finished || []).slice(0, 12)];
      }
    } else if (roundFilter !== "all") {
      const target = Number(roundFilter);
      base = combined.filter((m) => getMatchRoundNum(m) === target);
    }

    return base.sort((a, b) => {
      if (a.state === "live" && b.state !== "live") return -1;
      if (b.state === "live" && a.state !== "live") return 1;
      return String(a.kickoff || "").localeCompare(String(b.kickoff || ""));
    });
  }, [data, roundFilter, currentRound]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title={title} />

        {/* Live status note */}
        {data && (
          <View style={{ paddingHorizontal: 16, paddingBottom: 8, flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11 }}>
              ● مباشر · {data.sources.join(" + ")}
            </Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>
              {new Date(data.updatedAt).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" })}
            </Text>
          </View>
        )}

        {/* 4 Live Tabs: Standings, Scorers, Matches, Clubs */}
        <View style={{ flexDirection: "row-reverse", gap: 6, paddingHorizontal: 16, marginBottom: 12 }}>
          {(
            [
              ["table", "الترتيب"],
              ["scorers", "الهدافون"],
              ["matches", "المباريات"],
              ["clubs", "الأندية"],
            ] as const
          ).map(([k, lbl]) => {
            const active = tab === k;
            return (
              <Pressable
                key={k}
                onPress={() => setTab(k)}
                style={{
                  flex: 1,
                  paddingVertical: 9,
                  borderRadius: radius.pill,
                  backgroundColor: active ? colors.neon : colors.card,
                  borderWidth: 1,
                  borderColor: active ? colors.neon : colors.cardBorder,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>{lbl}</Text>
              </Pressable>
            );
          })}
        </View>

        {loading && !data ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10 }}>
            <ActivityIndicator size="large" color={colors.neon} />
            <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 13 }}>جاري تحميل {title} مباشرة...</Text>
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 44, gap: 10 }}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.neon} />}
          >
            {/* TAB 1: STANDINGS */}
            {tab === "table" && (
              <>
                {data && data.stages.length > 1 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, flexDirection: "row-reverse", marginBottom: 6 }}>
                    {data.stages.map((st) => (
                      <Pressable
                        key={st.key}
                        onPress={() => setStageKey(st.key)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: radius.pill,
                          backgroundColor: stageKey === st.key ? "rgba(57,255,136,0.18)" : colors.card,
                          borderWidth: 1,
                          borderColor: stageKey === st.key ? colors.neon : colors.cardBorder,
                        }}
                      >
                        <Text style={{ color: stageKey === st.key ? colors.neon : colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>
                          {st.label} ({st.rows.length})
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}

                {tableRows.length ? (
                  <View style={{ borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" }}>
                    <View style={{ flexDirection: "row-reverse", paddingVertical: 10, paddingHorizontal: 12, backgroundColor: "rgba(57,255,136,0.08)" }}>
                      <Text style={{ width: 26, color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "center" }}>#</Text>
                      <Text style={{ flex: 1, color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>الفريق</Text>
                      <Text style={{ width: 30, color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "center" }}>لعب</Text>
                      <Text style={{ width: 34, color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "center" }}>+/-</Text>
                      <Text style={{ width: 38, color: colors.neon, fontFamily: fonts.extra, fontSize: 11, textAlign: "center" }}>نقاط</Text>
                    </View>
                    {tableRows.map((r) => (
                      <Pressable
                        key={r.id}
                        onPress={() =>
                          navigation.navigate("TeamDetail", {
                            id: r.name,
                            name: r.name,
                            logo: r.logo || null,
                            leagueName: title,
                          })
                        }
                        style={{
                          flexDirection: "row-reverse",
                          alignItems: "center",
                          paddingVertical: 10,
                          paddingHorizontal: 12,
                          borderTopWidth: 1,
                          borderTopColor: "rgba(255,255,255,0.05)",
                        }}
                      >
                        <Text style={{ width: 26, color: r.rank <= 4 ? colors.neon : colors.muted, fontFamily: fonts.extra, fontSize: 12, textAlign: "center" }}>
                          {r.rank}
                        </Text>
                        <View style={{ flex: 1, flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
                          {r.logo?.startsWith("http") ? (
                            <Image source={{ uri: r.logo }} style={{ width: 22, height: 22, resizeMode: "contain" }} />
                          ) : null}
                          <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "right" }} numberOfLines={1}>
                            {r.name}
                          </Text>
                        </View>
                        <Text style={{ width: 30, color: colors.muted, fontFamily: fonts.medium, fontSize: 12, textAlign: "center" }}>{r.played}</Text>
                        <Text style={{ width: 34, color: r.diff > 0 ? colors.neon : r.diff < 0 ? "#ff8585" : colors.muted, fontFamily: fonts.bold, fontSize: 12, textAlign: "center" }}>
                          {r.diff > 0 ? `+${r.diff}` : r.diff}
                        </Text>
                        <Text style={{ width: 38, color: colors.gold, fontFamily: fonts.extra, fontSize: 13, textAlign: "center" }}>{r.points}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", marginTop: 32 }}>
                    جدول الترتيب غير متاح حالياً لهذا الدوري.
                  </Text>
                )}
              </>
            )}

            {/* TAB 2: LIVE TOP SCORERS */}
            {tab === "scorers" && (
              <>
                {data?.scorers?.length ? (
                  data.scorers.map((s) => (
                    <View
                      key={s.playerId}
                      style={{
                        padding: 13,
                        borderRadius: 14,
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: s.rank === 1 ? colors.gold : colors.cardBorder,
                        flexDirection: "row-reverse",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                      }}
                    >
                      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10, flex: 1 }}>
                        <Text style={{ width: 24, color: s.rank <= 3 ? colors.gold : colors.muted, fontFamily: fonts.extra, fontSize: 13, textAlign: "center" }}>
                          #{s.rank}
                        </Text>
                        {s.teamLogo?.startsWith("http") && <Image source={{ uri: s.teamLogo }} style={{ width: 24, height: 24, resizeMode: "contain" }} />}
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }} numberOfLines={1}>
                            {s.name}
                          </Text>
                          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                            {s.team}
                            {s.assists !== null ? ` · أسيست ${s.assists}` : ""}
                            {s.penalties !== null ? ` · جزاء ${s.penalties}` : ""}
                          </Text>
                        </View>
                      </View>
                      <View style={{ paddingHorizontal: 11, paddingVertical: 5, borderRadius: 9, backgroundColor: "rgba(57,255,136,0.16)" }}>
                        <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 14 }}>{s.goals}</Text>
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", marginTop: 32 }}>
                    قائمة الهدافين غير متاحة حالياً لهذا الدوري.
                  </Text>
                )}
              </>
            )}

            {/* TAB 3: LIVE / UPCOMING / FINISHED MATCHES + ROUND DROPDOWN */}
            {tab === "matches" && (
              <>
                <Pressable
                  onPress={() => setRoundPickerOpen(true)}
                  style={{
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingHorizontal: 14,
                    paddingVertical: 11,
                    borderRadius: 13,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: "rgba(57,255,136,0.35)",
                    marginBottom: 4,
                  }}
                >
                  <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
                    <Ionicons name="calendar-outline" size={16} color={colors.neon} />
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13 }}>
                      {roundFilter === "today_live"
                        ? `اليوم والمباشر${currentRound ? ` (الجولة ${currentRound})` : ""}`
                        : roundFilter === "all"
                          ? "كل الجولات المتاحة"
                          : `الجولة ${roundFilter}`}
                    </Text>
                  </View>
                  <Ionicons name="chevron-down" size={17} color={colors.neon} />
                </Pressable>

                {matchesList.length ? (
                  matchesList.map((f) => {
                    const isLive = f.state === "live";
                    const isFinished = f.state === "finished";
                    return (
                      <Pressable
                        key={f.id}
                        onPress={() =>
                          navigation.navigate("MatchDetail", {
                            id: f.id,
                            homeName: f.homeName,
                            awayName: f.awayName,
                            leagueName: title,
                            homeLogo: f.homeLogo,
                            awayLogo: f.awayLogo,
                            homeGoals: f.homeScore,
                            awayGoals: f.awayScore,
                            state: f.state,
                            clockLabel: f.clockLabel,
                            kickoff: f.kickoff,
                            venue: (f as any).venue ?? null,
                          })
                        }
                        style={{
                          padding: 13,
                          borderRadius: 15,
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: isLive ? "rgba(239,68,68,0.45)" : colors.cardBorder,
                          gap: 8,
                        }}
                      >
                        <View style={{ flexDirection: "row-reverse", justifyContent: "space-between" }}>
                          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>
                            {f.round ? `${f.round} · ` : ""}
                            {f.kickoff ? new Date(f.kickoff).toLocaleDateString("ar-EG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""}
                          </Text>
                          <Text style={{ color: isLive ? "#ff7b7b" : isFinished ? colors.neon : colors.gold, fontFamily: fonts.bold, fontSize: 11 }}>
                            {isLive ? `${f.clockLabel || ""} مباشر` : isFinished ? "انتهت" : "قادمة"}
                          </Text>
                        </View>
                        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <View style={{ flex: 1, alignItems: "center", gap: 4 }}>
                            {f.homeLogo?.startsWith("http") && <Image source={{ uri: f.homeLogo }} style={{ width: 30, height: 30, resizeMode: "contain" }} />}
                            <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "center" }} numberOfLines={2}>
                              {f.homeName}
                            </Text>
                          </View>
                          <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.4)" }}>
                            <Text style={{ color: isLive ? colors.neon : colors.ink, fontFamily: fonts.display, fontSize: 20 }}>
                              {isLive || isFinished ? `${f.homeScore ?? 0} - ${f.awayScore ?? 0}` : "VS"}
                            </Text>
                          </View>
                          <View style={{ flex: 1, alignItems: "center", gap: 4 }}>
                            {f.awayLogo?.startsWith("http") && <Image source={{ uri: f.awayLogo }} style={{ width: 30, height: 30, resizeMode: "contain" }} />}
                            <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "center" }} numberOfLines={2}>
                              {f.awayName}
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })
                ) : (
                  <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", marginTop: 32 }}>
                    لا توجد مباريات متاحة حالياً في هذا الدوري.
                  </Text>
                )}

                <Modal visible={roundPickerOpen} transparent animationType="slide" onRequestClose={() => setRoundPickerOpen(false)}>
                  <Pressable onPress={() => setRoundPickerOpen(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" }}>
                    <Pressable onPress={(e) => e.stopPropagation()} style={{ backgroundColor: colors.pitchSoft, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: "70%", gap: 10 }}>
                      <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                        <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16 }}>
                          اختر الجولة ({availableRounds.length} جولة)
                        </Text>
                        <Pressable onPress={() => setRoundPickerOpen(false)}>
                          <Ionicons name="close" size={24} color={colors.muted} />
                        </Pressable>
                      </View>
                      <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 24 }}>
                        {[
                          { val: "today_live", label: `اليوم والمباشر${currentRound ? ` (الجولة ${currentRound})` : ""}` },
                          { val: "all", label: "كل الجولات المتاحة" },
                          ...[...availableRounds].reverse().map((r) => ({
                            val: String(r),
                            label: `الجولة ${r}${currentRound === r ? " · الحالية" : ""}`,
                          })),
                        ].map((opt) => (
                          <Pressable
                            key={opt.val}
                            onPress={() => {
                              setRoundFilter(opt.val);
                              setRoundPickerOpen(false);
                            }}
                            style={{
                              padding: 13,
                              borderRadius: 12,
                              backgroundColor: roundFilter === opt.val ? "rgba(57,255,136,0.16)" : colors.card,
                              borderWidth: 1,
                              borderColor: roundFilter === opt.val ? colors.neon : colors.cardBorder,
                            }}
                          >
                            <Text style={{ color: roundFilter === opt.val ? colors.neon : colors.ink, fontFamily: fonts.bold, fontSize: 14, textAlign: "right" }}>
                              {opt.label}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    </Pressable>
                  </Pressable>
                </Modal>
              </>
            )}

            {/* TAB 4: CLUBS */}
            {tab === "clubs" && (
              <View style={{ gap: 8 }}>
                {(data?.clubs || []).map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() =>
                      navigation.navigate("TeamDetail", {
                        id: c.name,
                        name: c.name,
                        logo: c.logo || null,
                        leagueName: title,
                      })
                    }
                    style={{
                      padding: 13,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10 }}>
                      {c.logo?.startsWith("http") && <Image source={{ uri: c.logo }} style={{ width: 30, height: 30, resizeMode: "contain" }} />}
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13 }}>{c.name}</Text>
                    </View>
                    <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 12 }}>
                      #{c.rank ?? "—"} · {c.points ?? 0} ن
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
}
