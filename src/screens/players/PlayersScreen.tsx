import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  Image,
  Modal,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import { useMainNav } from "@/navigation/hooks";
import { colors, fonts, radius } from "@/theme/tokens";
import {
  mobilePlayersApi,
  resolveMediaUrl,
  type ActivePlayerItem,
  type GlobalPlayerItem,
  type PlayersCatalogResponse,
  type Position,
} from "@/services/api";

const POS_LABELS: Record<"ALL" | Position, string> = {
  ALL: "الكل",
  GK: "حارس",
  DEF: "دفاع",
  MID: "وسط",
  FWD: "هجوم",
};

const POS_COLORS: Record<Position, string> = {
  GK: "#F1C766",
  DEF: "#38BDF8",
  MID: "#39FF88",
  FWD: "#FB7185",
};

export default function PlayersScreen() {
  const navigation = useMainNav();
  const [mode, setMode] = useState<"leagues" | "global">("leagues");
  const [league, setLeague] = useState("all");
  const [position, setPosition] = useState<"ALL" | Position>("ALL");
  const [sort, setSort] = useState<"stars" | "goals" | "assists" | "matches">("stars");
  const [query, setQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(0);

  const [data, setData] = useState<PlayersCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<ActivePlayerItem | null>(null);
  const [liveDetails, setLiveDetails] = useState<any | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  useEffect(() => {
    if (!selected) {
      setLiveDetails(null);
      setDetailsLoading(false);
      return;
    }
    let active = true;
    setLiveDetails(null);
    setDetailsLoading(true);
    mobilePlayersApi
      .getPlayerDetails(selected.name, selected.clubName)
      .then((d) => {
        if (active) {
          setLiveDetails(d);
          setDetailsLoading(false);
        }
      })
      .catch(() => {
        if (active) setDetailsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selected]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(query.trim());
      setPage(0);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const loadPlayers = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await mobilePlayersApi.getCatalog({
          mode,
          league,
          position,
          sort,
          q: debouncedQ,
          page,
          limit: 24,
        });
        setData(res);
      } catch {}
      setLoading(false);
      setRefreshing(false);
    },
    [mode, league, position, sort, debouncedQ, page]
  );

  useEffect(() => {
    void loadPlayers(false);
  }, [loadPlayers]);

  const activeItems = mode === "leagues" ? ((data?.items || []) as ActivePlayerItem[]) : [];
  const globalItems = mode === "global" ? ((data?.items || []) as GlobalPlayerItem[]) : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 12 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadPlayers(true)} tintColor={colors.neon} />}
        >
          {/* Hero Header */}
          <View style={{ gap: 4 }}>
            <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
              WORLD FOOTBALL HUB · {data?.overview?.activePlayers?.toLocaleString("en-US") || "6,500+"} لاعب دوري · 2,000 موسوعة
            </Text>
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 25, textAlign: "right" }}>نجوم الكرة العالمية</Text>
          </View>

          {/* 2-Mode Switcher */}
          <View style={{ flexDirection: "row-reverse", padding: 4, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, gap: 4 }}>
            <Pressable
              onPress={() => {
                setMode("leagues");
                setPage(0);
              }}
              style={{ flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: mode === "leagues" ? colors.neon : "transparent", alignItems: "center" }}
            >
              <Text style={{ color: mode === "leagues" ? colors.pitch : colors.muted, fontFamily: fonts.extra, fontSize: 12 }}>
                نجوم الدوريات الحالية
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setMode("global");
                setPage(0);
              }}
              style={{ flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: mode === "global" ? colors.neon : "transparent", alignItems: "center" }}
            >
              <Text style={{ color: mode === "global" ? colors.pitch : colors.muted, fontFamily: fonts.extra, fontSize: 12 }}>
                الموسوعة العالمية (2000)
              </Text>
            </Pressable>
          </View>

          {/* Search Input */}
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="ابحث عن Salah, Haaland, Messi, الأهلي..."
            placeholderTextColor={colors.muted}
            style={{
              height: 44,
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

          {/* League Pills & Position Pills (Active Mode) */}
          {mode === "leagues" && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, flexDirection: "row-reverse" }}>
                <Pressable
                  onPress={() => {
                    setLeague("all");
                    setPage(0);
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: radius.pill,
                    backgroundColor: league === "all" ? colors.neon : colors.card,
                    borderWidth: 1,
                    borderColor: league === "all" ? colors.neon : colors.cardBorder,
                  }}
                >
                  <Text style={{ color: league === "all" ? colors.pitch : colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>كل الدوريات</Text>
                </Pressable>
                {(data?.leagues || []).map((lg) => {
                  const active = league === lg.id;
                  return (
                    <Pressable
                      key={lg.id}
                      onPress={() => {
                        setLeague(lg.id);
                        setPage(0);
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: radius.pill,
                        backgroundColor: active ? colors.neon : colors.card,
                        borderWidth: 1,
                        borderColor: active ? colors.neon : colors.cardBorder,
                      }}
                    >
                      <Text style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>
                        {lg.name} ({lg.count})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={{ flexDirection: "row-reverse", gap: 6, flexWrap: "wrap" }}>
                {(["ALL", "GK", "DEF", "MID", "FWD"] as const).map((pos) => (
                  <Pressable
                    key={pos}
                    onPress={() => {
                      setPosition(pos);
                      setPage(0);
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 10,
                      backgroundColor: position === pos ? "rgba(57,255,136,0.18)" : colors.card,
                      borderWidth: 1,
                      borderColor: position === pos ? colors.neon : colors.cardBorder,
                    }}
                  >
                    <Text style={{ color: position === pos ? colors.neon : colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>
                      {POS_LABELS[pos]}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, flexDirection: "row-reverse" }}>
                {(
                  [
                    ["stars", "أهم نجوم العالم"],
                    ["goals", "الهدافون"],
                    ["assists", "الأكثر صناعة"],
                    ["matches", "الأكثر مشاركة"],
                  ] as const
                ).map(([s, lbl]) => (
                  <Pressable
                    key={s}
                    onPress={() => setSort(s)}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 5,
                      borderRadius: 9,
                      backgroundColor: sort === s ? "rgba(241,199,102,0.16)" : "transparent",
                      borderWidth: 1,
                      borderColor: sort === s ? colors.gold : colors.cardBorder,
                    }}
                  >
                    <Text style={{ color: sort === s ? colors.gold : colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>{lbl}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          )}

          {/* List */}
          {loading ? (
            <View style={{ paddingVertical: 40, alignItems: "center" }}>
              <ActivityIndicator size="large" color={colors.neon} />
            </View>
          ) : mode === "leagues" ? (
            <View style={{ gap: 10 }}>
              {activeItems.map((p) => {
                const avatarUri = resolveMediaUrl(p.photo || p.fullPhoto);
                const posColor = POS_COLORS[p.position] || colors.neon;
                return (
                  <Pressable
                    key={`${p.competitionId}-${p.id}`}
                    onPress={() =>
                      navigation.navigate("PlayerDetail", {
                        id: p.id,
                        name: p.name,
                        club: p.clubName,
                        photo: avatarUri,
                      })
                    }
                    style={{
                      padding: 14,
                      borderRadius: 16,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      gap: 10,
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12 }}>
                      {avatarUri ? (
                        <Image source={{ uri: avatarUri }} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: "rgba(57,255,136,0.35)" }} />
                      ) : (
                        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(57,255,136,0.12)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 15 }}>
                            {p.name.slice(0, 2).toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6, marginBottom: 2 }}>
                          <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: "rgba(255,255,255,0.07)" }}>
                            <Text style={{ color: posColor, fontFamily: fonts.extra, fontSize: 10 }}>{POS_LABELS[p.position]}</Text>
                          </View>
                          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }} numberOfLines={1}>
                            {p.competitionName}
                          </Text>
                        </View>
                        <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }} numberOfLines={1}>
                          {p.arabicName || p.name}
                        </Text>
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }} numberOfLines={1}>
                          {p.clubName}
                        </Text>
                      </View>
                      <Ionicons name="chevron-back" size={18} color={colors.neon} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {globalItems.map((p) => {
                const avatarUri = resolveMediaUrl(p.photo || p.fullPhoto);
                return (
                  <View
                    key={p.id}
                    style={{
                      padding: 14,
                      borderRadius: 16,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    {avatarUri ? (
                      <Image source={{ uri: avatarUri }} style={{ width: 54, height: 54, borderRadius: 27, borderWidth: 1, borderColor: "rgba(57,255,136,0.35)" }} />
                    ) : (
                      <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: "rgba(57,255,136,0.1)", alignItems: "center", justifyContent: "center" }}>
                        <Ionicons name="person" size={24} color={colors.neon} />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>
                        {p.arabicName || p.name}
                      </Text>
                      {p.arabicName && (
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>{p.name}</Text>
                      )}
                      <Text style={{ color: "#B8CDC0", fontFamily: fonts.medium, fontSize: 11, textAlign: "right", marginTop: 2 }}>
                        {p.countries.join(" · ") || "عالمي"}
                      </Text>
                    </View>
                    <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: p.hasCareer ? "rgba(57,255,136,0.14)" : "rgba(255,255,255,0.06)" }}>
                      <Text style={{ color: p.hasCareer ? colors.neon : colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>
                        {p.hasCareer ? "سجل كامل" : "ملف"}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Pagination */}
          {data && data.totalPages > 1 && (
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", paddingTop: 6 }}>
              <Pressable
                disabled={page <= 0}
                onPress={() => setPage((p) => Math.max(0, p - 1))}
                style={{ paddingHorizontal: 16, paddingVertical: 9, borderRadius: 10, backgroundColor: colors.card, opacity: page <= 0 ? 0.4 : 1 }}
              >
                <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>السابق</Text>
              </Pressable>
              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 12 }}>
                صفحة {page + 1} من {data.totalPages} ({data.total})
              </Text>
              <Pressable
                disabled={page + 1 >= data.totalPages}
                onPress={() => setPage((p) => p + 1)}
                style={{ paddingHorizontal: 16, paddingVertical: 9, borderRadius: 10, backgroundColor: colors.card, opacity: page + 1 >= data.totalPages ? 0.4 : 1 }}
              >
                <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>التالي</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>

        {/* Player Stats Modal */}
        <Modal visible={Boolean(selected)} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
          <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" }}>
            <View style={{ backgroundColor: "#0B130E", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: "82%", borderTopWidth: 1, borderColor: "rgba(57,255,136,0.3)" }}>
              {selected && (
                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                    <View>
                      <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 19, textAlign: "right" }}>
                        {selected.arabicName || selected.name}
                      </Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>
                        {selected.clubName} · {selected.competitionName}
                      </Text>
                    </View>
                    <Pressable onPress={() => setSelected(null)} style={{ padding: 6 }}>
                      <Ionicons name="close-circle" size={28} color={colors.muted} />
                    </Pressable>
                  </View>

                  {detailsLoading && (
                    <ActivityIndicator size="small" color={colors.neon} style={{ marginBottom: 10 }} />
                  )}

                  <View style={{ flexDirection: "row-reverse", gap: 8, marginBottom: 14 }}>
                    {[
                      { k: "التقييم", v: liveDetails?.stats?.rating ?? "—", c: colors.gold },
                      { k: "أهداف", v: liveDetails?.stats?.goals ?? selected.goals ?? "—", c: colors.neon },
                      { k: "أسيست", v: liveDetails?.stats?.assists ?? selected.assists ?? "—", c: colors.ink },
                      { k: "مباريات", v: liveDetails?.stats?.matches ?? (selected as any).matches ?? "—", c: colors.ink },
                    ].map((x) => (
                      <View key={x.k} style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.05)", alignItems: "center" }}>
                        <Text style={{ color: x.c, fontFamily: fonts.extra, fontSize: 17 }}>{String(x.v)}</Text>
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>{x.k}</Text>
                      </View>
                    ))}
                  </View>

                  {liveDetails?.bio && (
                    <View style={{ padding: 12, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.04)", marginBottom: 14 }}>
                      <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12, textAlign: "right", marginBottom: 4 }}>
                        نبذة عن اللاعب
                      </Text>
                      <Text style={{ color: "#CFDCD4", fontFamily: fonts.regular, fontSize: 12, textAlign: "right", lineHeight: 20 }}>
                        {liveDetails.bio}
                      </Text>
                    </View>
                  )}

                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14, textAlign: "right", marginBottom: 8 }}>
                    سجل المباريات الأخيرة
                  </Text>
                  {selected.stats?.recentMatches?.length ? (
                    selected.stats.recentMatches.slice(0, 8).map((m) => (
                      <View
                        key={m.fixtureId}
                        style={{
                          flexDirection: "row-reverse",
                          justifyContent: "space-between",
                          alignItems: "center",
                          paddingVertical: 9,
                          borderBottomWidth: 1,
                          borderBottomColor: "rgba(255,255,255,0.06)",
                        }}
                      >
                        <View>
                          <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "right" }}>
                            {m.opponent} ({m.homeAway}) · {m.score}
                          </Text>
                          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10, textAlign: "right" }}>
                            {m.date} · {m.minutes}&apos; · أهداف {m.goals} · أسيست {m.assists}
                          </Text>
                        </View>
                        <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: "rgba(57,255,136,0.14)" }}>
                          <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 13 }}>{m.points ?? "—"}</Text>
                        </View>
                      </View>
                    ))
                  ) : (
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>
                      لا توجد مباريات مسجلة لهذا اللاعب في نافذة الإحصائيات الحالية.
                    </Text>
                  )}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </View>
  );
}
