import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, ActivityIndicator, RefreshControl } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import { cairoDateOffset, mobileMatchesApi, type UnifiedMatch } from "@/services/api";
import { colors, fonts } from "@/theme/tokens";

const PREDS_KEY = "@footballverse_predictions_v1";

type Pred = { home: number; away: number };

export default function PredictionsScreen() {
  const [matches, setMatches] = useState<UnifiedMatch[]>([]);
  const [preds, setPreds] = useState<Record<string, Pred>>({});
  const [savedNotice, setSavedNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [m0, m1, savedRaw] = await Promise.all([
        mobileMatchesApi.getUnified({ date: cairoDateOffset(0), league: "all", status: "upcoming" }).catch(() => null),
        mobileMatchesApi.getUnified({ date: cairoDateOffset(1), league: "all", status: "upcoming" }).catch(() => null),
        AsyncStorage.getItem(PREDS_KEY).catch(() => null),
      ]);
      const now = Date.now();
      const combined = [...(m0?.matches || []), ...(m1?.matches || [])]
        .filter((m) => m.state === "upcoming" && Date.parse(m.kickoff) > now)
        .slice(0, 25);
      setMatches(combined);
      if (savedRaw) setPreds(JSON.parse(savedRaw));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const setScore = (id: string, side: "home" | "away", delta: number) => {
    setPreds((prev) => {
      const cur = prev[id] || { home: 1, away: 1 };
      const nextVal = Math.max(0, Math.min(12, cur[side] + delta));
      const updated = { ...prev, [id]: { ...cur, [side]: nextVal } };
      void AsyncStorage.setItem(PREDS_KEY, JSON.stringify(updated)).catch(() => {});
      setSavedNotice("تم حفظ توقعك ✓");
      return updated;
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title="مركز التوقعات" />

        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 60 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.neon} />}
        >
          <GlassCard accent="gold">
            <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>
              مباريات قادمة فقط · توقعاتك المحفوظة: {Object.keys(preds).length}
            </Text>
            {savedNotice ? (
              <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, textAlign: "right", marginTop: 4 }}>{savedNotice}</Text>
            ) : null}
          </GlassCard>

          {loading ? (
            <ActivityIndicator size="large" color={colors.neon} style={{ marginTop: 30 }} />
          ) : matches.length === 0 ? (
            <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", marginTop: 30 }}>
              لا توجد مباريات قادمة متاحة للتوقع حالياً.
            </Text>
          ) : (
            matches.map((m) => {
              const p = preds[m.id] || { home: 1, away: 1 };
              const saved = Boolean(preds[m.id]);
              return (
                <GlassCard key={m.id} accent={saved ? "neon" : undefined}>
                  <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "center", marginBottom: 8 }}>
                    {m.league.name}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <View style={{ flex: 1, alignItems: "center", gap: 6 }}>
                      <Text numberOfLines={2} style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "center" }}>
                        {m.home.name}
                      </Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Pressable onPress={() => setScore(m.id, "home", -1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra }}>-</Text>
                        </Pressable>
                        <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 18, minWidth: 22, textAlign: "center" }}>{p.home}</Text>
                        <Pressable onPress={() => setScore(m.id, "home", 1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: "rgba(57,255,136,0.16)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.neon, fontFamily: fonts.extra }}>+</Text>
                        </Pressable>
                      </View>
                    </View>

                    <Text style={{ color: colors.muted, fontFamily: fonts.extra, fontSize: 16 }}>:</Text>

                    <View style={{ flex: 1, alignItems: "center", gap: 6 }}>
                      <Text numberOfLines={2} style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12, textAlign: "center" }}>
                        {m.away.name}
                      </Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Pressable onPress={() => setScore(m.id, "away", -1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra }}>-</Text>
                        </Pressable>
                        <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 18, minWidth: 22, textAlign: "center" }}>{p.away}</Text>
                        <Pressable onPress={() => setScore(m.id, "away", 1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: "rgba(241,199,102,0.16)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.gold, fontFamily: fonts.extra }}>+</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                </GlassCard>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
