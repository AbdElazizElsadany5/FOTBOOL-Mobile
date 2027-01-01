import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import SmartCrest from "@/components/SmartCrest";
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
  gradedAt?: string;
};

type LiveMatchStatus = {
  homeScore: number;
  awayScore: number;
  clockLabel: string | null;
  status: string;
};

function formatKickoffClock(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  try {
    return new Date(ts).toLocaleTimeString("ar-EG", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return "";
  }
}

export default function PredictionsScreen() {
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const serverOrigin = useAppStore((s) => s.serverOrigin);
  const refreshProfile = useAppStore((s) => s.refreshProfile);
  const userKey = token ? user?.email || user?.name || "member" : "guest";
  const storageKey = `@fotbool_predictions_v3:${userKey}`;

  const [tab, setTab] = useState<"upcoming" | "history">("upcoming");
  const [matches, setMatches] = useState<UnifiedMatch[]>([]);
  const [preds, setPreds] = useState<Record<string, StoredPrediction>>({});
  const [liveStatuses, setLiveStatuses] = useState<Record<string, LiveMatchStatus>>({});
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

        // Read local AsyncStorage predictions FIRST so any pending picks trapped locally are synced & graded immediately
        const savedRaw = await AsyncStorage.getItem(storageKey).catch(() => null);
        let localPreds: Record<string, StoredPrediction> = {};
        if (savedRaw) {
          try {
            const p = JSON.parse(savedRaw);
            if (p?.predictions && typeof p.predictions === "object") {
              localPreds = p.predictions;
            } else if (p && typeof p === "object" && !Array.isArray(p)) {
              localPreds = p;
            }
          } catch {}
        }
        if (Object.keys(localPreds).length > 0) {
          setPreds((prev) => (Object.keys(prev).length ? prev : localPreds));
        }

        const hasLocal = Object.keys(localPreds).length > 0;
        const remotePromise = hasLocal
          ? fetch(`${serverOrigin}/api/predictions`, {
              method: "PUT",
              headers: { ...headers, "Content-Type": "application/json" },
              body: JSON.stringify({ user: userKey, predictions: localPreds }),
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : fetch(`${serverOrigin}/api/predictions?user=${encodeURIComponent(userKey)}`, { headers })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null);

        const [m0, m1, remoteRes] = await Promise.all([
          mobileMatchesApi.getUnified({ date: cairoDateOffset(0), league: "all", status: "upcoming" }).catch(() => null),
          mobileMatchesApi.getUnified({ date: cairoDateOffset(1), league: "all", status: "upcoming" }).catch(() => null),
          remotePromise,
        ]);

        const now = Date.now() - 10 * 60_000;
        const combined = [...(m0?.matches || []), ...(m1?.matches || [])]
          .filter((m) => m.state === "upcoming" && Date.parse(m.kickoff) > now)
          .slice(0, 35);
        setMatches(combined);

        const merged: Record<string, StoredPrediction> = { ...localPreds };
        if (remoteRes?.predictions && typeof remoteRes.predictions === "object") {
          for (const [k, sv] of Object.entries(remoteRes.predictions as Record<string, StoredPrediction>)) {
            const cur = merged[k];
            if (!cur || sv.status !== "pending" || sv.savedAt >= cur.savedAt) {
              merged[k] = sv;
            }
          }
        }
        setPreds(merged);
        void AsyncStorage.setItem(storageKey, JSON.stringify(merged)).catch(() => {});

        if (remoteRes?.liveStatuses && typeof remoteRes.liveStatuses === "object") {
          setLiveStatuses(remoteRes.liveStatuses as Record<string, LiveMatchStatus>);
        }

        const newlyGraded: StoredPrediction[] = Array.isArray(remoteRes?.newlyGraded) ? remoteRes.newlyGraded : [];
        if (newlyGraded.length > 0) {
          const g = newlyGraded[0];
          const totalWon = newlyGraded.reduce((sum, item) => sum + Number(item.pointsAwarded || 0), 0);
          const title =
            newlyGraded.length > 1
              ? `🏆 تم تصحيح ${newlyGraded.length} توقعات! ${totalWon > 0 ? `+${totalWon} XP` : ""}`
              : g.status === "exact"
                ? `🎯 نتيجة مطابقة! كسبت +${g.pointsAwarded ?? 25} XP`
                : g.status === "correct"
                  ? `✅ توقعك صح! كسبت +${g.pointsAwarded ?? 10} XP`
                  : "❌ انتهت المباراة · حظ أوفر";
          const body = `${g.homeName} ${g.actualHomeScore ?? 0} - ${g.actualAwayScore ?? 0} ${g.awayName}`;
          setNotice(`${title} (${body})`);
          void showLocalSystemNotification(title, body, { data: { screen: "Predictions", matchId: g.matchId } });
          if (totalWon > 0 && token) {
            void refreshProfile();
          }
        } else if (isRefresh) {
          setNotice("✓ تم تحديث حالة التوقعات والنتائج");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [refreshProfile, serverOrigin, storageKey, token, userKey]
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const stats = useMemo(() => {
    let totalPoints = 0;
    let correctCount = 0;
    let exactCount = 0;
    let wrongCount = 0;
    for (const p of Object.values(preds)) {
      if (p.status === "exact") {
        exactCount++;
        totalPoints += p.pointsAwarded ?? 25;
      } else if (p.status === "correct") {
        correctCount++;
        totalPoints += p.pointsAwarded ?? 10;
      } else if (p.status === "wrong") {
        wrongCount++;
      }
    }
    return { totalPoints, correctCount, exactCount, wrongCount };
  }, [preds]);

  const pendingCount = useMemo(
    () => Object.values(preds).filter((p) => p.status === "pending").length,
    [preds]
  );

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
    try {
      const res = await fetch(`${serverOrigin}/api/predictions`, {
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
      });
      if (res.ok) {
        const d = await res.json();
        if (d?.predictions && typeof d.predictions === "object") {
          setPreds((prev) => {
            const merged = { ...prev, ...d.predictions };
            void AsyncStorage.setItem(storageKey, JSON.stringify(merged)).catch(() => {});
            return merged;
          });
        }
      }
    } catch {}
  };

  const deletePick = (matchId: string) => {
    const next = { ...preds };
    delete next[matchId];
    setPreds(next);
    void AsyncStorage.setItem(storageKey, JSON.stringify(next)).catch(() => {});
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    fetch(`${serverOrigin}/api/predictions?user=${encodeURIComponent(userKey)}&matchId=${encodeURIComponent(matchId)}`, {
      method: "DELETE",
      headers,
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
        <ScreenTopBar
          title="مركز التوقعات"
          actions={[
            {
              icon: "refresh",
              onPress: () => void load(true),
              active: refreshing,
              activeColor: colors.neon,
            },
          ]}
        />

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
                <Text style={{ color: colors.danger, fontFamily: fonts.extra, fontSize: 16 }}>{stats.wrongCount}</Text>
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
                <TouchableOpacity
                  key={t.k}
                  activeOpacity={0.82}
                  onPress={() => {
                    setTab(t.k);
                    if (t.k === "history" && pendingCount > 0) void load(true);
                  }}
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
                  <Text style={{ color: active ? colors.onAccent : colors.ink, fontFamily: fonts.extra, fontSize: 12 }}>
                    {t.lbl}
                  </Text>
                </TouchableOpacity>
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
              <>
                {pendingCount > 0 ? (
                  <TouchableOpacity
                    activeOpacity={0.82}
                    onPress={() => void load(true)}
                    style={{
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                      paddingVertical: 10,
                      borderRadius: 12,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                    }}
                  >
                    <Ionicons name="sync" size={15} color={colors.neon} />
                    <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>
                      {refreshing ? "جاري فحص نتائج المباريات..." : `فحص نتائج المباريات المنتهية (${pendingCount} بانتظار التصحيح)`}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {historyList.map((p) => {
                  const live = p.status === "pending" ? liveStatuses[p.matchId] : undefined;
                  const statusColor =
                    p.status === "exact" || p.status === "correct"
                      ? colors.neon
                      : p.status === "wrong" || live
                        ? colors.danger
                        : colors.gold;
                  const statusLabel =
                    p.status === "exact"
                      ? `🎯 نتيجة مطابقة (+${p.pointsAwarded ?? 25} XP)`
                      : p.status === "correct"
                        ? `✅ توقع صحيح (+${p.pointsAwarded ?? 10} XP)`
                        : p.status === "wrong"
                          ? "❌ توقع خاطئ (0 XP)"
                          : live
                            ? `🔴 مباشر · ${live.clockLabel || "LIVE"}`
                            : "⏳ بانتظار نهاية المباراة";
                  const pickLabel = p.pick === "home" ? `فوز ${p.homeName}` : p.pick === "away" ? `فوز ${p.awayName}` : "تعادل";
                  const hasActual =
                    p.status !== "pending" &&
                    typeof p.actualHomeScore === "number" &&
                    typeof p.actualAwayScore === "number";

                  return (
                    <GlassCard key={p.matchId} accent={p.status === "exact" || p.status === "correct" ? "neon" : undefined}>
                      <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                        <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11, flex: 1, textAlign: "right" }} numberOfLines={1}>
                          {p.leagueName}
                        </Text>
                        <Text style={{ color: statusColor, fontFamily: fonts.extra, fontSize: 11 }}>{statusLabel}</Text>
                      </View>
                      <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <View style={{ flex: 1, flexDirection: "row-reverse", alignItems: "center", gap: 6 }}>
                          <SmartCrest name={p.homeName} size={24} />
                          <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.extra, fontSize: 12, textAlign: "right" }} numberOfLines={1}>
                            {p.homeName}
                          </Text>
                        </View>
                        <View style={{ alignItems: "center" }}>
                          <View
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 4,
                              borderRadius: 8,
                              backgroundColor: live ? "rgba(239,68,68,0.16)" : colors.scoreBox,
                            }}
                          >
                            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13 }}>
                              {hasActual
                                ? `${p.actualHomeScore} - ${p.actualAwayScore}`
                                : live
                                  ? `${live.homeScore} - ${live.awayScore}`
                                  : p.useExactScore && p.homeScore !== null && p.awayScore !== null
                                    ? `${p.homeScore} - ${p.awayScore}`
                                    : "VS"}
                            </Text>
                          </View>
                          {hasActual ? (
                            <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 9.5, marginTop: 2 }}>
                              النتيجة النهائية
                            </Text>
                          ) : null}
                        </View>
                        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <SmartCrest name={p.awayName} size={24} />
                          <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.extra, fontSize: 12, textAlign: "left" }} numberOfLines={1}>
                            {p.awayName}
                          </Text>
                        </View>
                      </View>
                      <View
                        style={{
                          flexDirection: "row-reverse",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginTop: 10,
                          paddingTop: 8,
                          borderTopWidth: 1,
                          borderTopColor: colors.divider,
                        }}
                      >
                        <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 11.5, textAlign: "right", flex: 1 }}>
                          توقعك: {pickLabel}
                          {p.useExactScore && p.homeScore !== null && p.awayScore !== null ? ` (${p.homeScore}-${p.awayScore})` : ""}
                        </Text>
                        {p.status === "pending" && !live ? (
                          <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => deletePick(p.matchId)}
                            style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: "rgba(239,68,68,0.12)" }}
                          >
                            <Text style={{ color: colors.danger, fontFamily: fonts.bold, fontSize: 11 }}>حذف</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </GlassCard>
                  );
                })}
              </>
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
              const clock = formatKickoffClock(m.kickoff);

              return (
                <GlassCard key={m.id} accent={saved ? "neon" : undefined}>
                  <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11 }} numberOfLines={1}>
                      {m.league.name}
                    </Text>
                    {clock ? (
                      <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 10.5 }}>{clock}</Text>
                    ) : null}
                  </View>

                  <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 }}>
                    <View style={{ flex: 1, alignItems: "center", gap: 5 }}>
                      <SmartCrest uri={m.home.photo} name={m.home.name} size={32} />
                      <Text numberOfLines={2} style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 12, textAlign: "center" }}>
                        {m.home.name}
                      </Text>
                    </View>
                    <Text style={{ color: colors.muted, fontFamily: fonts.extra, fontSize: 14 }}>
                      {saved?.useExactScore && saved.homeScore !== null && saved.awayScore !== null
                        ? `${saved.homeScore} - ${saved.awayScore}`
                        : "0 - 0"}
                    </Text>
                    <View style={{ flex: 1, alignItems: "center", gap: 5 }}>
                      <SmartCrest uri={m.away.photo} name={m.away.name} size={32} />
                      <Text numberOfLines={2} style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 12, textAlign: "center" }}>
                        {m.away.name}
                      </Text>
                    </View>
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
                        <TouchableOpacity
                          key={k}
                          activeOpacity={0.82}
                          onPress={() => void submitPick(m, k, null)}
                          style={{
                            flex: k === "draw" ? 0.75 : 1,
                            paddingVertical: 9,
                            borderRadius: 10,
                            backgroundColor: active ? colors.neon : colors.surface,
                            borderWidth: 1,
                            borderColor: active ? colors.neon : colors.cardBorder,
                            alignItems: "center",
                          }}
                        >
                          <Text numberOfLines={1} style={{ color: active ? colors.onAccent : colors.ink, fontFamily: fonts.extra, fontSize: 11.5 }}>
                            {lbl}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Optional Exact Score starting at 0 - 0 */}
                  {!exact.open ? (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => setExactDrafts((prev) => ({ ...prev, [m.id]: { open: true, h: 0, a: 0 } }))}
                      style={{ marginTop: 10, alignItems: "center" }}
                    >
                      <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>
                        + تحديد النتيجة الدقيقة (اختياري · +25 XP)
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.divider }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <TouchableOpacity activeOpacity={0.8} onPress={() => adjust("h", -1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: colors.surfaceStrong, alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra }}>-</Text>
                        </TouchableOpacity>
                        <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 16, minWidth: 20, textAlign: "center" }}>{exact.h}</Text>
                        <TouchableOpacity activeOpacity={0.8} onPress={() => adjust("h", 1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: colors.scoreBox, alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.neon, fontFamily: fonts.extra }}>+</Text>
                        </TouchableOpacity>
                      </View>
                      <Text style={{ color: colors.muted, fontFamily: fonts.extra }}>:</Text>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <TouchableOpacity activeOpacity={0.8} onPress={() => adjust("a", -1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: colors.surfaceStrong, alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra }}>-</Text>
                        </TouchableOpacity>
                        <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 16, minWidth: 20, textAlign: "center" }}>{exact.a}</Text>
                        <TouchableOpacity activeOpacity={0.8} onPress={() => adjust("a", 1)} style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: "rgba(216,178,92,0.18)", alignItems: "center", justifyContent: "center" }}>
                          <Text style={{ color: colors.gold, fontFamily: fonts.extra }}>+</Text>
                        </TouchableOpacity>
                      </View>
                      <TouchableOpacity
                        activeOpacity={0.82}
                        onPress={() => {
                          const inferred: "home" | "draw" | "away" =
                            exact.h > exact.a ? "home" : exact.a > exact.h ? "away" : "draw";
                          void submitPick(m, inferred, { h: exact.h, a: exact.a });
                        }}
                        style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 9, backgroundColor: colors.neon }}
                      >
                        <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 11.5 }}>حفظ</Text>
                      </TouchableOpacity>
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
