import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, ActivityIndicator, RefreshControl } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import { useAppStore } from "@/store/useAppStore";
import { showLocalSystemNotification } from "@/services/backgroundAlerts";
import { cairoDateOffset, mobileMatchesApi, type UnifiedMatch } from "@/services/api";
import { colors, fonts, radius } from "@/theme/tokens";

type PredictionStatus = "pending" | "correct" | "exact" | "wrong";
type StoredPrediction = {
  matchId: string;
  pick: "home" | "draw" | "away";
  homeScore: number | null;
  awayScore: number | null;
  useExactScore: boolean;
  homeName: string;
  awayName: string;
  leagueName: string;
  kickoff: string;
  savedAt: string;
  status: PredictionStatus;
  actualHomeScore?: number | null;
  actualAwayScore?: number | null;
  pointsAwarded?: number;
};

export default function PredictionsScreen() {
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const serverOrigin = useAppStore((s) => s.serverOrigin);
  const userKey = token ? user?.email || user?.name || "member" : "guest";
  const storageKey = `@fotbool_predictions_v3:${userKey}`;

  const [tab, setTab] = useState<"upcoming" | "history">("upcoming");
  const [matches, setMatches] = useState<UnifiedMatch[]>([]);
  const [preds, setPreds] = useState<Record<string, StoredPrediction>>({});
  const [stats, setStats] = useState({ totalPoints: 0, correctCount: 0, exactCount: 0, wrongCount: 0 });
  const [exactDrafts, setExactDrafts] = useState<Record<string, { open: boolean; h: number; a: number }>>({});
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;

        const [m0, m1, savedRaw, remoteRes] = await Promise.all([
          mobileMatchesApi.getUnified({ date: cairoDateOffset(0), league: "all", status: "upcoming" }).catch(() => null),
          mobileMatchesApi.getUnified({ date: cairoDateOffset(1), league: "all", status: "upcoming" }).catch(() => null),
          AsyncStorage.getItem(storageKey).catch(() => null),
          fetch(`${serverOrigin}/api/predictions?user=${encodeURIComponent(userKey)}`, { headers })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);

        const now = Date.now() - 10 * 60_000;
        const combined = [...(m0?.matches || []), ...(m1?.matches || [])]
          .filter((m) => m.state === "upcoming" && Date.parse(m.kickoff) > now)
          .slice(0, 30);
        setMatches(combined);

        let localPreds: Record<string, StoredPrediction> = {};
        if (savedRaw) {
          try {
            const p = JSON.parse(savedRaw);
            if (p && typeof p === "object") localPreds = p;
          } catch {}
        }

        const merged = { ...localPreds, ...(remoteRes?.predictions || {}) };
        setPreds(merged);
        void AsyncStorage.setItem(storageKey, JSON.stringify(merged)).catch(() => {});

        if (remoteRes) {
          setStats({
            totalPoints: Number(remoteRes.totalPoints || 0),
            correctCount: Number(remoteRes.correctCount || 0),
            exactCount: Number(remoteRes.exactCount || 0),
            wrongCount: Number(remoteRes.wrongCount || 0),
          });
          if (Array.isArray(remoteRes.newlyGraded) && remoteRes.newlyGraded.length > 0) {
            const g = remoteRes.newlyGraded[0] as StoredPrediction;
            const title =
              g.status === "exact"
                ? `🎯 نتيجة مطابقة! كسبت +${g.pointsAwarded ?? 25} XP`
                : g.status === "correct"
                  ? `✅ توقعك صح! كسبت +${g.pointsAwarded ?? 10} XP`
                  : "❌ انتهت المباراة · حظ أوفر";
            const body = `${g.homeName} ${g.actualHomeScore ?? 0} - ${g.actualAwayScore ?? 0} ${g.awayName}`;
            void showLocalSystemNotification(title, body, { data: { screen: "MatchDetail", matchId: g.matchId } });
          }
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [serverOrigin, storageKey, token, userKey]
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const submitPick = async (
    m: UnifiedMatch,
    pick: "home" | "draw" | "away",
    exact?: { h: number; a: number } | null
  ) => {
    const useExactScore = Boolean(exact);
    const entry: StoredPrediction = {
      matchId: m.id,
      pick,
      homeScore: exact ? exact.h : null,
      awayScore: exact ? exact.a : null,
      useExactScore,
      homeName: m.home.name,
      awayName: m.away.name,
      leagueName: m.league.name,
      kickoff: m.kickoff,
      savedAt: new Date().toISOString(),
      status: "pending",
    };

    const next = { ...preds, [m.id]: entry };
    setPreds(next);
    void AsyncStorage.setItem(storageKey, JSON.stringify(next)).catch(() => {});
    const lbl = pick === "home" ? `فوز ${m.home.name}` : pick === "away" ? `فوز ${m.away.name}` : "تعادل";
    setNotice(useExactScore ? `✓ تم الحفظ: ${exact!.h}-${exact!.a} (+25 XP لو صح)` : `✓ تم الحفظ: ${lbl} (+10 XP لو صح)`);

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    fetch(`${serverOrigin}/api/predictions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        user: userKey,
        matchId: m.id,
        pick,
        homeScore: exact ? exact.h : null,
        awayScore: exact ? exact.a : null,
        useExactScore,
        homeName: m.home.name,
        awayName: m.away.name,
        leagueName: m.league.name,
        kickoff: m.kickoff,
      }),
    }).catch(() => {});
  };

  const historyList = useMemo(
    () => Object.values(preds).sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
    [preds]
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title="مركز التوقعات" />

        {/* Real XP Summary & Mode Tabs */}
        <View style={{ paddingHorizontal: 16, gap: 10, marginBottom: 8 }}>
          <GlassCard accent="gold">
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ alignItems: "center", flex: 1 }}>
                <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 16 }}>{stats.totalPoints} XP</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10.5 }}>نقاطك الفعلية</Text>
              </View>
              <View style={{ alignItems: "center", flex: 1 }}>
                <Text style={{ color: "#38BDF8", fontFamily: fonts.extra, fontSize: 16 }}>{stats.correctCount + stats.exactCount}</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10.5 }}>صحيح</Text>
              </View>
              <View style={{ alignItems: "center", flex: 1 }}>
                <Text style={{ color: "#F87171", fontFamily: fonts.extra, fontSize: 16 }}>{stats.wrongCount}</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10.5 }}>خاطئ</Text>
              </View>
            </View>
            {notice ? (
              <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11.5, textAlign: "center", marginTop: 8 }}>
                {notice}
              </Text>
            ) : null}
          </GlassCard>

          <View style={{ flexDirection: "row-reverse", gap: 8 }}>
            {[
              { k: "upcoming" as const, lbl: `القادمة (${matches.length})` },
              { k: "history" as const, lbl: `توقعاتي ونتائجها (${historyList.length})` },
            ].map((t) => {
              const active = tab === t.k;
              return (
                <Pressable
                  key={t.k}
                  onPress={() => setTab(t.k)}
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
                  <Text style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.extra, fontSize: 12 }}>
                    {t.lbl}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 70 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.neon} />}
        >
          {loading ? (
            <ActivityIndicator size="large" color={colors.neon} style={{ marginTop: 30 }} />
          ) : tab === "history" ? (
            historyList.length === 0 ? (
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", marginTop: 30 }}>
                لم تسجّل أي توقعات بعد. اختر الفائز من المباريات القادمة لبدء جمع النقاط!
              </Text>
            ) : (
              historyList.map((p) => {
                const statusColor =
                  p.status === "exact" || p.status === "correct"
                    ? colors.neon
                    : p.status === "wrong"
                      ? "#F87171"
                      : colors.gold;
                const statusLabel =
                  p.status === "exact"
                    ? `🎯 نتيجة مطابقة (+${p.pointsAwarded ?? 25} XP)`
                    : p.status === "correct"
                      ? `✅ توقع صحيح (+${p.pointsAwarded ?? 10} XP)`
                      : p.status === "wrong"
                        ? "❌ توقع خاطئ (0 XP)"
                        : "⏳ بانتظار نهاية المباراة";
                const pickLabel = p.pick === "home" ? `فوز ${p.homeName}` : p.pick === "away" ? `فوز ${p.awayName}` : "تعادل";

                return (
                  <GlassCard key={p.matchId} accent={p.status === "exact" || p.status === "correct" ? "neon" : undefined}>
                    <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", marginBottom: 8 }}>
                      <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>{p.leagueName}</Text>
                      <Text style={{ color: statusColor, fontFamily: fonts.extra, fontSize: 11 }}>{statusLabel}</Text>
                    </View>
                    <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.extra, fontSize: 12.5, textAlign: "right" }} numberOfLines={1}>
                        {p.homeName}
                      </Text>
                      <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.06)" }}>
                        <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13 }}>
                          {p.status !== "pending" && p.actualHomeScore !== null && p.actualAwayScore !== null
                            ? `${p.actualHomeScore} - ${p.actualAwayScore}`
                            : p.useExactScore && p.homeScore !== null && p.awayScore !== null
                              ? `${p.homeScore} - ${p.awayScore}`
                              : "VS"}
                        </Text>
                      </View>
                      <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.extra, fontSize: 12.5, textAlign: "left" }} numberOfLines={1}>
                        {p.awayName}
                      </Text>
                    </View>
                    <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 11.5, textAlign: "right", marginTop: 8 }}>
                      توقعك: {pickLabel}
                      {p.useExactScore && p.homeScore !== null && p.awayScore !== null ? ` (${p.homeScore}-${p.awayScore})` : ""}
                    </Text>
                  </GlassCard>
                );
              })
            )
          ) : matches.length === 0 ? (
            <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", marginTop: 30 }}>
              لا توجد مباريات قادمة متاحة للتوقع حالياً.
            </Text>
          ) : (
            matches.map((m) => {
              const saved = preds[m.id];
              const exact = exactDrafts[m.id] || {
                open: Boolean(saved?.useExactScore),
                h: saved?.homeScore ?? 0,
                a: saved?.awayScore ?? 0,
              };
              const adjust = (side: "h" | "a", delta: number) => {
                const nextVal = Math.max(0, Math.min(15, exact[side] + delta));
                setExactDrafts((prev) => ({ ...prev, [m.id]: { ...exact, open: true, [side]: nextVal } }));
              };

              return (
                <GlassCard key={m.id} accent={saved ? "neon" : undefined}>
                  <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "center", marginBottom: 8 }}>
                    {m.league.name}
                  </Text>

                  <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
                    <Text numberOfLines={2} style={{ flex: 1, color: colors.ink, fontFamily: fonts.extra, fontSize: 12.5, textAlign: "center" }}>
                      {m.home.name}
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.extra, fontSize: 14 }}>
                      {saved?.useExactScore && saved.homeScore !== null && saved.awayScore !== null
                        ? `${saved.homeScore} - ${saved.awayScore}`
                        : "0 - 0"}
                    </Text>
                    <Text numberOfLines={2} style={{ flex: 1, color: colors.ink, fontFamily: fonts.extra, fontSize: 12.5, textAlign: "center" }}>
                      {m.away.name}
                    </Text>
                  </View>

                  {/* 1-Tap Winner Buttons (No score required!) */}
                  <View style={{ flexDirection: "row-reverse", gap: 6 }}>
                    {(
                      [
                        ["home", `فوز ${m.home.name.split(" ")[0]}`],
                        ["draw", "تعادل"],
                        ["away", `فوز ${m.away.name.split(" ")[0]}`],
                      ] as const
                    ).map(([k, lbl]) => {
                      const active = saved?.pick === k;
                      return (
                        <Pressable
                          key={k}
                          onPress={() => void submitPick(m, k, null)}
                          style={{
                            flex: k === "draw" ? 0.75 : 1,
                            paddingVertical: 9,
                            borderRadius: 10,
                            backgroundColor: active ? colors.neon : "rgba(255,255,255,0.06)",
                            borderWidth: 1,
                            borderColor: active ? colors.neon : colors.cardBorder,
                            alignItems: "center",
                          }}
                        >
                          <Text numberOfLines={1} style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.extra, fontSize: 11.5 }}>
                            {lbl}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Optional Exact Score starting at 0 - 0 */}
                  {!exact.open ? (
                    <Pressable
                      onPress={() => setExactDrafts((prev) => ({ ...prev, [m.id]: { open: true, h: 0, a: 0 } }))}
                      style={{ marginTop: 10, alignItems: "center" }}
                    >
                      <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>
                        + تحديد النتيجة الدقيقة (اختياري · +25 XP)
                      </Text>
                    </Pressable>
                  ) : (
                    <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)" }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Pressable onPress={() => adjust("h", -1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra }}>-</Text>
                        </Pressable>
                        <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 16, minWidth: 20, textAlign: "center" }}>{exact.h}</Text>
                        <Pressable onPress={() => adjust("h", 1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: "rgba(57,255,136,0.16)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.neon, fontFamily: fonts.extra }}>+</Text>
                        </Pressable>
                      </View>
                      <Text style={{ color: colors.muted, fontFamily: fonts.extra }}>:</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Pressable onPress={() => adjust("a", -1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra }}>-</Text>
                        </Pressable>
                        <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 16, minWidth: 20, textAlign: "center" }}>{exact.a}</Text>
                        <Pressable onPress={() => adjust("a", 1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: "rgba(241,199,102,0.16)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.gold, fontFamily: fonts.extra }}>+</Text>
                        </Pressable>
                      </View>
                      <Pressable
                        onPress={() => {
                          const inferred: "home" | "draw" | "away" =
                            exact.h > exact.a ? "home" : exact.a > exact.h ? "away" : "draw";
                          void submitPick(m, inferred, { h: exact.h, a: exact.a });
                        }}
                        style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 9, backgroundColor: colors.neon }}
                      >
                        <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 11.5 }}>حفظ</Text>
                      </Pressable>
                    </View>
                  )}
                </GlassCard>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
