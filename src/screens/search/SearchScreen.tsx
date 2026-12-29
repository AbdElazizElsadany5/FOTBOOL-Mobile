import React, { useEffect, useState } from "react";
import { View, Text, TextInput, ScrollView, Pressable, ActivityIndicator, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import StadiumGlow from "@/components/StadiumGlow";
import { useMainNav } from "@/navigation/hooks";
import { colors, fonts, radius } from "@/theme/tokens";
import {
  mobileSearchApi,
  WORLD_COMPETITIONS,
  type UnifiedSearchItem,
  type UnifiedSearchResponse,
  type UnifiedSearchType,
} from "@/services/api";

const FILTER_TABS: Array<{ id: UnifiedSearchType; label: string }> = [
  { id: "all", label: "الكل" },
  { id: "player", label: "اللاعبون" },
  { id: "club", label: "الأندية" },
  { id: "league", label: "الدوريات" },
  { id: "match", label: "مباريات اليوم" },
  { id: "news", label: "الأخبار" },
];

const DEFAULT_TRENDING = [
  "محمد صلاح",
  "الأهلي",
  "ريال مدريد",
  "برشلونة",
  "إيرلينغ هالاند",
  "كيليان مبابي",
  "الزمالك",
  "الدوري المصري",
];

const BADGE_COLORS: Record<Exclude<UnifiedSearchType, "all">, { bg: string; fg: string; label: string }> = {
  player: { bg: "rgba(57,255,136,0.14)", fg: colors.neon, label: "لاعب" },
  club: { bg: "rgba(245,197,66,0.15)", fg: colors.gold, label: "نادي" },
  league: { bg: "rgba(96,165,250,0.16)", fg: "#60a5fa", label: "دوري" },
  match: { bg: "rgba(248,113,113,0.16)", fg: "#f87171", label: "مباراة" },
  news: { bg: "rgba(192,132,252,0.16)", fg: "#c084fc", label: "خبر" },
};

const ICON_FALLBACK: Record<Exclude<UnifiedSearchType, "all">, keyof typeof Ionicons.glyphMap> = {
  player: "person",
  club: "shield-outline",
  league: "trophy-outline",
  match: "football-outline",
  news: "newspaper-outline",
};

function resolveImgUri(raw?: string | null): string | null {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (raw.startsWith("/")) return `https://fotbool.vercel.app${raw}`;
  return null;
}

export default function SearchScreen() {
  const navigation = useMainNav();
  const [query, setQuery] = useState("");
  const [activeType, setActiveType] = useState<UnifiedSearchType>("all");
  const [result, setResult] = useState<UnifiedSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResult(null);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    const t = setTimeout(() => {
      setLoading(true);
      setError(null);
      mobileSearchApi
        .unified(q, activeType, 40)
        .then((res) => {
          if (!cancelled) setResult(res);
        })
        .catch(() => {
          if (!cancelled) {
            setResult(null);
            setError("تعذر جلب نتائج البحث الآن، تأكد من الاتصال وحاول مجدداً.");
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, activeType]);

  const handleOpenItem = (item: UnifiedSearchItem) => {
    if (item.type === "league") {
      navigation.navigate("LeagueDetail", { id: item.leagueId || item.id, name: item.title });
      return;
    }
    if (item.type === "club") {
      navigation.navigate("TeamDetail", { id: item.id, name: item.title });
      return;
    }
    if (item.type === "match") {
      navigation.navigate("MatchDetail", {
        id: item.id,
        homeName: item.homeName,
        awayName: item.awayName,
        leagueName: item.leagueName,
      });
      return;
    }
    if (item.type === "player") {
      const cleanId = item.id.includes(":") ? item.id.split(":")[1] : item.id;
      navigation.navigate("PlayerDetail", { id: cleanId, name: item.englishTitle || item.title });
      return;
    }
    if (item.type === "news") {
      navigation.navigate("NewsDetail", {
        id: item.id,
        title: item.title,
        summary: item.summary,
        source: item.publisher,
        time: item.publishedAt,
        category: "أخبار رياضية",
        url: item.href,
      });
    }
  };

  const counts = result?.counts || { all: 0, player: 0, club: 0, league: 0, match: 0, news: 0 };
  const items = result?.items || [];
  const trending = result?.trending?.length ? result.trending : DEFAULT_TRENDING;

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }}>
        {/* Search Bar */}
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
            <Ionicons name="arrow-forward" size={24} color={colors.ink} />
          </Pressable>
          <View
            style={{
              flex: 1,
              flexDirection: "row-reverse",
              alignItems: "center",
              gap: 8,
              height: 46,
              paddingHorizontal: 14,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: "rgba(57,255,136,0.34)",
              backgroundColor: colors.card,
            }}
          >
            <Ionicons name="search" size={18} color={colors.neon} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder="ابحث عن لاعب، نادي، دوري، مباراة أو خبر..."
              placeholderTextColor={colors.muted}
              style={{ flex: 1, color: colors.ink, fontFamily: fonts.medium, fontSize: 13, textAlign: "right" }}
              returnKeyType="search"
            />
            {query.length > 0 && (
              <Pressable onPress={() => { setQuery(""); setActiveType("all"); }} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            )}
          </View>
        </View>

        {/* Filter Chips */}
        <View style={{ marginBottom: 8 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8, flexDirection: "row-reverse" }}
          >
            {FILTER_TABS.map((tab) => {
              const active = activeType === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveType(tab.id)}
                  style={{
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 13,
                    paddingVertical: 7,
                    borderRadius: radius.pill,
                    backgroundColor: active ? colors.neon : colors.card,
                    borderWidth: 1,
                    borderColor: active ? colors.neon : colors.cardBorder,
                  }}
                >
                  <Text
                    style={{
                      color: active ? colors.pitch : colors.ink,
                      fontFamily: fonts.bold,
                      fontSize: 12,
                    }}
                  >
                    {tab.label}
                  </Text>
                  {query.trim().length > 0 && (
                    <Text
                      style={{
                        color: active ? colors.pitch : colors.muted,
                        fontFamily: fonts.extra,
                        fontSize: 11,
                      }}
                    >
                      {counts[tab.id] ?? 0}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 10 }} showsVerticalScrollIndicator={false}>
          {!query.trim() ? (
            <>
              <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 12, textAlign: "right", marginTop: 6 }}>
                الأكثر بحثاً الآن
              </Text>
              <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 }}>
                {trending.map((term) => (
                  <Pressable
                    key={term}
                    onPress={() => setQuery(term)}
                    style={{
                      paddingHorizontal: 13,
                      paddingVertical: 7,
                      borderRadius: radius.pill,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                    }}
                  >
                    <Text style={{ color: colors.ink, fontFamily: fonts.semi, fontSize: 12 }}>{term}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12, textAlign: "right", marginTop: 14 }}>
                دوريات عالمية سريعة
              </Text>
              {WORLD_COMPETITIONS.slice(0, 8).map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => navigation.navigate("LeagueDetail", { id: c.id, name: c.name })}
                  style={{
                    padding: 13,
                    borderRadius: 13,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13 }}>
                    {c.icon}  {c.name}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>{c.region}</Text>
                </Pressable>
              ))}
            </>
          ) : loading && !result ? (
            <View style={{ alignItems: "center", paddingTop: 40, gap: 10 }}>
              <ActivityIndicator color={colors.neon} />
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 13 }}>جاري البحث في كل الأقسام...</Text>
            </View>
          ) : error ? (
            <View style={{ padding: 20, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center" }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13, textAlign: "center" }}>{error}</Text>
            </View>
          ) : items.length === 0 ? (
            <View style={{ padding: 26, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", gap: 8 }}>
              <Ionicons name="search-outline" size={28} color={colors.muted} />
              <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14, textAlign: "center" }}>
                لا توجد نتائج مطابقة لـ «{query.trim()}»
              </Text>
              {activeType !== "all" && counts.all > 0 && (
                <Pressable
                  onPress={() => setActiveType("all")}
                  style={{ marginTop: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.neon }}
                >
                  <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 12 }}>
                    عرض كل النتائج ({counts.all})
                  </Text>
                </Pressable>
              )}
            </View>
          ) : (
            <>
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 12, textAlign: "right", marginTop: 4 }}>
                عرض {items.length} نتيجة لـ «{query.trim()}»{loading ? " · تحديث..." : ""}
              </Text>
              {items.map((item) => {
                const badge = BADGE_COLORS[item.type];
                const uri = resolveImgUri(item.image);
                return (
                  <Pressable
                    key={`${item.type}:${item.id}`}
                    onPress={() => handleOpenItem(item)}
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: item.type === "player" ? 22 : 12,
                        backgroundColor: "rgba(255,255,255,0.05)",
                        alignItems: "center",
                        justifyContent: "center",
                        overflow: "hidden",
                      }}
                    >
                      {uri ? (
                        <Image
                          source={{ uri }}
                          style={{ width: 44, height: 44, resizeMode: item.type === "club" ? "contain" : "cover" }}
                        />
                      ) : (
                        <Ionicons name={ICON_FALLBACK[item.type]} size={20} color={badge.fg} />
                      )}
                    </View>

                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6 }}>
                        <View style={{ backgroundColor: badge.bg, paddingHorizontal: 7, paddingVertical: 1, borderRadius: radius.pill }}>
                          <Text style={{ color: badge.fg, fontFamily: fonts.bold, fontSize: 10 }}>
                            {item.meta || badge.label}
                          </Text>
                        </View>
                        {item.englishTitle && item.englishTitle !== item.title && (
                          <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>
                            {item.englishTitle}
                          </Text>
                        )}
                      </View>
                      <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>
                        {item.title}
                      </Text>
                      <Text numberOfLines={1} style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                        {item.subtitle}
                      </Text>
                    </View>

                    {item.type === "match" && item.homeScore !== null && item.awayScore !== null ? (
                      <View style={{ backgroundColor: "rgba(57,255,136,0.12)", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                        <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 12, writingDirection: "ltr" }}>
                          {item.homeScore} - {item.awayScore}
                        </Text>
                      </View>
                    ) : (
                      <Ionicons name="chevron-back" size={16} color={colors.muted} />
                    )}
                  </Pressable>
                );
              })}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
