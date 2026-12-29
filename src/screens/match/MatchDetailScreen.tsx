import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import { colors, fonts } from "@/theme/tokens";
import { mobileMatchesApi } from "@/services/api";
import type { MainStackParamList } from "@/navigation/types";

type Props = NativeStackScreenProps<MainStackParamList, "MatchDetail">;

export default function MatchDetailScreen({ route }: Props) {
  const { id, homeName, awayName, leagueName } = route.params;
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    const task = id.startsWith("goal-")
      ? mobileMatchesApi.getGoalDetail(id).then((res) => (res?.state === "ready" ? res.data?.[0] : null))
      : id.startsWith("bsd-")
        ? mobileMatchesApi.getBsdDetail(id).then((res) => (res?.state === "ready" ? res.data : null))
        : Promise.resolve(null);

    task
      .then((d) => {
        if (active) setDetail(d);
      })
      .catch(() => {
        if (active) setError("تعذر تحميل تفاصيل المباراة الحية حالياً");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const homeTitle = detail?.home?.name || detail?.home_team || homeName || "الفريق المضيف";
  const awayTitle = detail?.away?.name || detail?.away_team || awayName || "الفريق الضيف";
  const homeGoals = detail?.goals?.home ?? detail?.home_score ?? null;
  const awayGoals = detail?.goals?.away ?? detail?.away_score ?? null;
  const title = detail?.league?.name || leagueName || "تفاصيل المباراة";
  const events: any[] = Array.isArray(detail?.events) ? detail.events : [];
  const stats: any[] = Array.isArray(detail?.statistics) ? detail.statistics : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title={title} />

        {loading ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10 }}>
            <ActivityIndicator size="large" color={colors.neon} />
            <Text style={{ color: colors.muted, fontFamily: fonts.medium }}>جاري تحميل تفاصيل المباراة...</Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60, gap: 16 }} showsVerticalScrollIndicator={false}>
            <GlassCard accent="neon">
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <Text numberOfLines={2} style={{ flex: 1, color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5, textAlign: "center" }}>{homeTitle}</Text>
                <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.45)" }}>
                  <Text style={{ color: colors.neon, fontFamily: fonts.display, fontSize: 26 }}>
                    {homeGoals !== null && awayGoals !== null ? `${homeGoals} : ${awayGoals}` : "VS"}
                  </Text>
                </View>
                <Text numberOfLines={2} style={{ flex: 1, color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5, textAlign: "center" }}>{awayTitle}</Text>
              </View>
              {detail?.venue ? (
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "center", marginTop: 10 }}>
                  الملعب: {detail.venue}
                </Text>
              ) : null}
            </GlassCard>

            {error ? (
              <Text style={{ color: "#fca5a5", fontFamily: fonts.medium, textAlign: "center" }}>{error}</Text>
            ) : null}

            {/* Match Events */}
            <View style={{ padding: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, gap: 10 }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>
                أحداث المباراة ({events.length})
              </Text>
              {events.length ? (
                events.map((ev, idx) => (
                  <View
                    key={idx}
                    style={{
                      flexDirection: "row-reverse",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingVertical: 8,
                      borderBottomWidth: 1,
                      borderBottomColor: "rgba(255,255,255,0.06)",
                    }}
                  >
                    <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 12 }}>{ev.minute ?? "—"}&apos;</Text>
                    <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "right", marginHorizontal: 10 }}>
                      {ev.player || ev.detail || ev.type || "حدث"}
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>{ev.type || ""}</Text>
                  </View>
                ))
              ) : (
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>
                  لا توجد أحداث مسجلة لهذه المباراة حتى الآن.
                </Text>
              )}
            </View>

            {/* Match Statistics */}
            {stats.length > 0 && (
              <View style={{ padding: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, gap: 10 }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>إحصائيات المباراة</Text>
                {stats.slice(0, 12).map((s, i) => (
                  <View key={i} style={{ flexDirection: "row-reverse", justifyContent: "space-between", paddingVertical: 6 }}>
                    <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12 }}>{String(s.home ?? "—")}</Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 12 }}>{s.type || s.label || "إحصائية"}</Text>
                    <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 12 }}>{String(s.away ?? "—")}</Text>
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
