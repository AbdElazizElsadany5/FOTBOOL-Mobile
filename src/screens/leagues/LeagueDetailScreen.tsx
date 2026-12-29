import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, Image, ActivityIndicator, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import { colors, fonts, radius } from "@/theme/tokens";
import { mobileLeaguesApi, type LiveLeagueResponse } from "@/services/api";
import type { MainStackParamList } from "@/navigation/types";

type Props = NativeStackScreenProps<MainStackParamList, "LeagueDetail">;

export default function LeagueDetailScreen({ route }: Props) {
  const { id, name } = route.params;
  const [tab, setTab] = useState<"table" | "scorers" | "matches" | "clubs">("table");
  const [stageKey, setStageKey] = useState("");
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
    void load(false);
    const timer = setInterval(() => {
      void load(true);
    }, 90_000);
    return () => clearInterval(timer);
  }, [load]);

  const title = data?.nameAr || name || id;
  const tableRows =
    (stageKey && data?.stages?.find((s) => s.key === stageKey)?.rows) || data?.table || [];
  const matchesList = data
    ? [...data.matches.live, ...data.matches.upcoming.slice(0, 12), ...data.matches.finished.slice(0, 15)]
    : [];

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
                      <View
                        key={r.id}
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
                      </View>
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

            {/* TAB 3: LIVE / UPCOMING / FINISHED MATCHES */}
            {tab === "matches" && (
              <>
                {matchesList.length ? (
                  matchesList.map((f) => {
                    const isLive = f.state === "live";
                    const isFinished = f.state === "finished";
                    return (
                      <View
                        key={f.id}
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
                        <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <View style={{ flex: 1, alignItems: "center", gap: 4 }}>
                            {f.homeLogo?.startsWith("http") && <Image source={{ uri: f.homeLogo }} style={{ width: 30, height: 30, resizeMode: "contain" }} />}
                            <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "center" }} numberOfLines={2}>
                              {f.homeName}
                            </Text>
                          </View>
                          <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.4)" }}>
                            <Text style={{ color: isLive ? colors.neon : colors.ink, fontFamily: fonts.display, fontSize: 20 }}>
                              {isLive || isFinished ? `${f.homeScore ?? 0} : ${f.awayScore ?? 0}` : "VS"}
                            </Text>
                          </View>
                          <View style={{ flex: 1, alignItems: "center", gap: 4 }}>
                            {f.awayLogo?.startsWith("http") && <Image source={{ uri: f.awayLogo }} style={{ width: 30, height: 30, resizeMode: "contain" }} />}
                            <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "center" }} numberOfLines={2}>
                              {f.awayName}
                            </Text>
                          </View>
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", marginTop: 32 }}>
                    لا توجد مباريات متاحة حالياً في هذا الدوري.
                  </Text>
                )}
              </>
            )}

            {/* TAB 4: CLUBS */}
            {tab === "clubs" && (
              <View style={{ gap: 8 }}>
                {(data?.clubs || []).map((c) => (
                  <View
                    key={c.id}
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
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </View>
  );
}
