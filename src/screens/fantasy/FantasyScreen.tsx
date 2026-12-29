import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import GlassCard from "@/components/GlassCard";
import { colors, fonts, radius } from "@/theme/tokens";
import { useAppStore } from "@/store/useAppStore";
import {
  WORLD_COMPETITIONS,
  mobileAdminApi,
  mobileFantasyApi,
  type FantasyPoolPlayer,
  type GoalPointsResponse,
  type Position,
} from "@/services/api";

const FANTASY_COMPS = WORLD_COMPETITIONS.filter((c) => c.fantasy);
const BUDGET_TENTHS = 1050;
const QUOTAS: Record<Position, number> = { GK: 2, DEF: 5, MID: 5, FWD: 3 };
const POS_AR: Record<"ALL" | Position, string> = { ALL: "الكل", GK: "حارس", DEF: "دفاع", MID: "وسط", FWD: "هجوم" };
const POS_COLOR: Record<Position, string> = { GK: "#F5D547", DEF: "#4FB3E8", MID: "#39FF88", FWD: "#FF7A59" };

type FTab = "squad" | "transfers" | "leaders" | "chips";
type Chip = "none" | "bench_boost" | "triple_captain" | "wildcard" | "free_hit";

export default function FantasyScreen() {
  const token = useAppStore((s) => s.token);
  const [compId, setCompId] = useState("pl");
  const [tab, setTab] = useState<FTab>("squad");
  const [posFilter, setPosFilter] = useState<"ALL" | Position>("ALL");
  const [query, setQuery] = useState("");

  const [pool, setPool] = useState<FantasyPoolPlayer[]>([]);
  const [gp, setGp] = useState<GoalPointsResponse | null>(null);
  const [playerIds, setPlayerIds] = useState<string[]>([]);
  const [starterIds, setStarterIds] = useState<string[]>([]);
  const [captainId, setCaptainId] = useState<string | null>(null);
  const [viceId, setViceId] = useState<string | null>(null);
  const [chip, setChip] = useState<Chip>("none");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [fantasyGate, setFantasyGate] = useState<{
    checked: boolean;
    enabled: boolean;
    title: string;
    message: string;
  }>({
    checked: false,
    enabled: true,
    title: "الفانتازي قادم قريباً — Coming Soon",
    message: "نعمل حالياً على تجهيز تجربة الفانتازي. ترقبوا الإطلاق قريباً!",
  });

  useEffect(() => {
    mobileAdminApi
      .getSiteSettings()
      .then((s) =>
        setFantasyGate({
          checked: true,
          enabled: s.fantasyEnabled,
          title: s.fantasyComingSoonTitle,
          message: s.fantasyComingSoonMessage,
        })
      )
      .catch(() => setFantasyGate((p) => ({ ...p, checked: true, enabled: true })));
  }, []);

  const comp = FANTASY_COMPS.find((c) => c.id === compId) || FANTASY_COMPS[0];

  if (fantasyGate.checked && !fantasyGate.enabled) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pitch }}>
        <StadiumGlow variant="neon" />
        <SafeAreaView style={{ flex: 1, justifyContent: "center", padding: 20 }} edges={["top"]}>
          <GlassCard style={{ padding: 26, alignItems: "center", gap: 12 }}>
            <View
              style={{
                paddingHorizontal: 14,
                paddingVertical: 5,
                borderRadius: radius.pill,
                backgroundColor: "rgba(241,199,102,0.16)",
                borderWidth: 1,
                borderColor: "rgba(241,199,102,0.4)",
              }}
            >
              <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 11 }}>COMING SOON · قادم قريباً</Text>
            </View>
            <Ionicons name="shirt-outline" size={44} color={colors.neon} />
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 20, textAlign: "center" }}>
              {fantasyGate.title}
            </Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, textAlign: "center", lineHeight: 22 }}>
              {fantasyGate.message}
            </Text>
          </GlassCard>
        </SafeAreaView>
      </View>
    );
  }

  const loadCompetition = useCallback(async () => {
    setLoading(true);
    setMsg("");
    try {
      const [poolRes, gpRes, savedDraft] = await Promise.all([
        mobileFantasyApi.getPool(compId),
        mobileFantasyApi.getGoalPoints(compId).catch(() => null),
        token ? mobileFantasyApi.getDraft(compId, comp.season).catch(() => null) : Promise.resolve(null),
      ]);
      const list = Array.isArray(poolRes?.players) ? poolRes.players : [];
      setPool(list);
      setGp(gpRes);
      if (savedDraft && Array.isArray(savedDraft.playerIds)) {
        const validSet = new Set(list.map((p) => p.id));
        const pIds = savedDraft.playerIds.filter((id: string) => validSet.has(id));
        const sIds = (savedDraft.starterIds || []).filter((id: string) => pIds.includes(id));
        setPlayerIds(pIds);
        setStarterIds(sIds);
        setCaptainId(savedDraft.captainId && sIds.includes(savedDraft.captainId) ? savedDraft.captainId : sIds[0] || null);
        setViceId(savedDraft.viceCaptainId && sIds.includes(savedDraft.viceCaptainId) ? savedDraft.viceCaptainId : sIds[1] || null);
      } else {
        setPlayerIds([]);
        setStarterIds([]);
        setCaptainId(null);
        setViceId(null);
      }
    } catch (err: any) {
      setMsg(err?.message || "تعذر تحميل بيانات الفانتازي");
    } finally {
      setLoading(false);
    }
  }, [compId, comp.season, token]);

  useEffect(() => {
    void loadCompetition();
  }, [loadCompetition]);

  const pointsMap = gp?.players || {};
  const byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool]);
  const chosen = useMemo(() => playerIds.map((id) => byId.get(id)).filter((p): p is FantasyPoolPlayer => Boolean(p)), [playerIds, byId]);
  const spent = useMemo(() => chosen.reduce((s, p) => s + p.priceTenths, 0), [chosen]);
  const remaining = (BUDGET_TENTHS - spent) / 10;

  const totalPoints = useMemo(() => {
    const activeIds = chip === "bench_boost" ? playerIds : starterIds;
    return activeIds.reduce((sum, id) => {
      const pts = pointsMap[id]?.points ?? 0;
      const mult = id === captainId ? (chip === "triple_captain" ? 3 : 2) : 1;
      return sum + pts * mult;
    }, 0);
  }, [playerIds, starterIds, captainId, chip, pointsMap]);

  const autoPick = () => {
    const sorted = [...pool].sort((a, b) => (pointsMap[b.id]?.points ?? -1) - (pointsMap[a.id]?.points ?? -1) || a.priceTenths - b.priceTenths);
    const picked: FantasyPoolPlayer[] = [];
    const posCounts: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
    const clubCounts: Record<string, number> = {};
    let cost = 0;

    for (const p of sorted) {
      if (picked.length >= 15) break;
      if (posCounts[p.position] >= QUOTAS[p.position]) continue;
      if ((clubCounts[p.clubId] || 0) >= 3) continue;
      const slotsLeft = 15 - picked.length - 1;
      if (cost + p.priceTenths + slotsLeft * 45 > BUDGET_TENTHS) continue;
      picked.push(p);
      posCounts[p.position]++;
      clubCounts[p.clubId] = (clubCounts[p.clubId] || 0) + 1;
      cost += p.priceTenths;
    }

    const ids = picked.map((p) => p.id);
    const gks = picked.filter((p) => p.position === "GK");
    const defs = picked.filter((p) => p.position === "DEF");
    const mids = picked.filter((p) => p.position === "MID");
    const fwds = picked.filter((p) => p.position === "FWD");
    const xi = [...gks.slice(0, 1), ...defs.slice(0, 4), ...mids.slice(0, 4), ...fwds.slice(0, 2)].map((p) => p.id);

    setPlayerIds(ids);
    setStarterIds(xi);
    setCaptainId(xi[xi.length - 1] || xi[0] || null);
    setViceId(xi[xi.length - 2] || xi[1] || null);
    setMsg("تم اختيار 15 لاعباً تلقائياً وفق قواعد FPL ✓");
  };

  const togglePlayer = (p: FantasyPoolPlayer) => {
    if (playerIds.includes(p.id)) {
      const next = playerIds.filter((id) => id !== p.id);
      setPlayerIds(next);
      setStarterIds((s) => s.filter((id) => id !== p.id));
      if (captainId === p.id) setCaptainId(null);
      if (viceId === p.id) setViceId(null);
      return;
    }
    if (playerIds.length >= 15) return setMsg("اكتمل عدد اللاعبين (15/15)");
    const posCnt = chosen.filter((x) => x.position === p.position).length;
    if (posCnt >= QUOTAS[p.position]) return setMsg(`اكتمل مركز ${POS_AR[p.position]}`);
    const clubCnt = chosen.filter((x) => x.clubId === p.clubId).length;
    if (clubCnt >= 3) return setMsg("الحد الأقصى 3 لاعبين من نفس النادي");
    if (spent + p.priceTenths > BUDGET_TENTHS) return setMsg("الميزانية غير كافية");

    const next = [...playerIds, p.id];
    setPlayerIds(next);
    if (starterIds.length < 11) {
      setStarterIds((s) => [...s, p.id]);
      if (!captainId) setCaptainId(p.id);
    }
    setMsg(`تمت إضافة ${p.name} ✓`);
  };

  const saveDraft = async () => {
    if (!token) {
      setMsg("سجّل الدخول أولاً لحفظ التشكيلة ومزامنتها مع الموقع");
      return;
    }
    setSaving(true);
    try {
      const bench = playerIds.filter((id) => !starterIds.includes(id));
      await mobileFantasyApi.saveDraft(compId, {
        season: comp.season,
        playerIds,
        starterIds,
        benchOrder: bench,
        captainId,
        viceCaptainId: viceId,
      });
      setMsg("تم حفظ تشكيلتك في قاعدة البيانات ومزامنتها مع الموقع ✓");
    } catch (err: any) {
      setMsg(err?.message || "فشل حفظ التشكيلة");
    } finally {
      setSaving(false);
    }
  };

  const marketList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pool
      .filter((p) => {
        if (posFilter !== "ALL" && p.position !== posFilter) return false;
        if (q && !`${p.name} ${p.clubName}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (pointsMap[b.id]?.points ?? -1) - (pointsMap[a.id]?.points ?? -1) || b.priceTenths - a.priceTenths)
      .slice(0, 40);
  }, [pool, posFilter, query, pointsMap]);

  const leaders = useMemo(
    () =>
      pool
        .filter((p) => typeof pointsMap[p.id]?.points === "number")
        .sort((a, b) => (pointsMap[b.id]?.points ?? 0) - (pointsMap[a.id]?.points ?? 0))
        .slice(0, 25),
    [pool, pointsMap]
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }} showsVerticalScrollIndicator={false}>
          {/* Header */}
          <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
                FPL STYLE · موسم {comp.season}
              </Text>
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 23, textAlign: "right" }}>فانتازي {comp.name}</Text>
            </View>
            <Pressable
              onPress={() => void saveDraft()}
              disabled={saving}
              style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: colors.neon }}
            >
              <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 12 }}>
                {saving ? "جاري الحفظ..." : "حفظ التشكيلة"}
              </Text>
            </Pressable>
          </View>

          {/* Competition Switcher */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, flexDirection: "row-reverse" }}>
            {FANTASY_COMPS.map((c) => {
              const active = c.id === compId;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCompId(c.id)}
                  style={{
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: radius.pill,
                    backgroundColor: active ? colors.neon : colors.card,
                    borderWidth: 1,
                    borderColor: active ? colors.neon : colors.cardBorder,
                  }}
                >
                  <Text style={{ fontSize: 13 }}>{c.icon}</Text>
                  <Text style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>{c.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Summary KPI Banner */}
          <GlassCard accent="gold">
            <View style={{ flexDirection: "row-reverse" }}>
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: colors.neon, fontFamily: fonts.display, fontSize: 28 }}>{totalPoints}</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>نقاط تشكيلتي</Text>
              </View>
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: colors.gold, fontFamily: fonts.display, fontSize: 28 }}>£{remaining.toFixed(1)}m</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>المتبقي</Text>
              </View>
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 28 }}>{playerIds.length}/15</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>القائمة</Text>
              </View>
            </View>
          </GlassCard>

          {/* FPL Tabs */}
          <View style={{ flexDirection: "row-reverse", gap: 6 }}>
            {(
              [
                ["squad", "تشكيلتي"],
                ["transfers", "الانتقالات"],
                ["leaders", "النقاط"],
                ["chips", "الشرائح"],
              ] as const
            ).map(([k, lbl]) => (
              <Pressable
                key={k}
                onPress={() => setTab(k)}
                style={{
                  flex: 1,
                  paddingVertical: 9,
                  borderRadius: 11,
                  backgroundColor: tab === k ? colors.neon : colors.card,
                  borderWidth: 1,
                  borderColor: tab === k ? colors.neon : colors.cardBorder,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: tab === k ? colors.pitch : colors.ink, fontFamily: fonts.extra, fontSize: 11 }}>{lbl}</Text>
              </Pressable>
            ))}
          </View>

          {msg ? (
            <View style={{ padding: 10, borderRadius: 10, backgroundColor: "rgba(57,255,136,0.12)", borderWidth: 1, borderColor: "rgba(57,255,136,0.35)" }}>
              <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12, textAlign: "right" }}>{msg}</Text>
            </View>
          ) : null}

          {loading ? (
            <ActivityIndicator size="large" color={colors.neon} style={{ marginVertical: 40 }} />
          ) : null}

          {/* TAB 1: SQUAD */}
          {!loading && tab === "squad" && (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                <Pressable
                  onPress={autoPick}
                  style={{ flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: "rgba(241,199,102,0.16)", borderWidth: 1, borderColor: colors.gold, alignItems: "center" }}
                >
                  <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 12 }}>⚡ اختيار تلقائي (Auto-Pick)</Text>
                </Pressable>
                <Pressable
                  onPress={() => setTab("transfers")}
                  style={{ flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center" }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>+ سوق اللاعبين</Text>
                </Pressable>
              </View>

              {chosen.length === 0 ? (
                <GlassCard>
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 15, textAlign: "center", marginBottom: 6 }}>
                    لم تختر تشكيلتك بعد في {comp.name}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "center" }}>
                    اضغط «اختيار تلقائي» لبناء فريق 15 لاعباً في ثانية أو انتقل لسوق الانتقالات.
                  </Text>
                </GlassCard>
              ) : (
                chosen.map((p) => {
                  const isCap = captainId === p.id;
                  const isVice = viceId === p.id;
                  const pts = pointsMap[p.id]?.points;
                  return (
                    <View
                      key={p.id}
                      style={{
                        padding: 12,
                        borderRadius: 14,
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: isCap ? colors.gold : colors.cardBorder,
                        flexDirection: "row-reverse",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6 }}>
                          <Text style={{ color: POS_COLOR[p.position], fontFamily: fonts.extra, fontSize: 10 }}>{POS_AR[p.position]}</Text>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13 }} numberOfLines={1}>
                            {p.name}
                          </Text>
                          {isCap && <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 11 }}>(C)</Text>}
                          {isVice && <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 11 }}>(V)</Text>}
                        </View>
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                          {p.clubName} · £{(p.priceTenths / 10).toFixed(1)}m · {pts != null ? `${pts} نقطة` : "—"}
                        </Text>
                      </View>

                      <View style={{ flexDirection: "row-reverse", gap: 6 }}>
                        <Pressable
                          onPress={() => setCaptainId(p.id)}
                          style={{ paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, backgroundColor: isCap ? colors.gold : "rgba(255,255,255,0.08)" }}
                        >
                          <Text style={{ color: isCap ? colors.pitch : colors.ink, fontFamily: fonts.extra, fontSize: 11 }}>C</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setViceId(p.id)}
                          style={{ paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, backgroundColor: isVice ? colors.neon : "rgba(255,255,255,0.08)" }}
                        >
                          <Text style={{ color: isVice ? colors.pitch : colors.ink, fontFamily: fonts.extra, fontSize: 11 }}>V</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => togglePlayer(p)}
                          style={{ paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, backgroundColor: "rgba(239,68,68,0.18)" }}
                        >
                          <Ionicons name="trash-outline" size={14} color="#ff8585" />
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* TAB 2: TRANSFERS */}
          {!loading && tab === "transfers" && (
            <View style={{ gap: 10 }}>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="ابحث عن لاعب أو نادي..."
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
              <View style={{ flexDirection: "row-reverse", gap: 6 }}>
                {(["ALL", "GK", "DEF", "MID", "FWD"] as const).map((pos) => (
                  <Pressable
                    key={pos}
                    onPress={() => setPosFilter(pos)}
                    style={{
                      flex: 1,
                      paddingVertical: 7,
                      borderRadius: 9,
                      backgroundColor: posFilter === pos ? colors.neon : colors.card,
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ color: posFilter === pos ? colors.pitch : colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>{POS_AR[pos]}</Text>
                  </Pressable>
                ))}
              </View>

              {marketList.map((p) => {
                const inSquad = playerIds.includes(p.id);
                const pts = pointsMap[p.id]?.points;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => togglePlayer(p)}
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: inSquad ? colors.neon : colors.cardBorder,
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>{p.name}</Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                        {POS_AR[p.position]} · {p.clubName} · £{(p.priceTenths / 10).toFixed(1)}m · {pts != null ? `${pts} نقطة` : "—"}
                      </Text>
                    </View>
                    <View
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 9,
                        backgroundColor: inSquad ? "rgba(239,68,68,0.18)" : "rgba(57,255,136,0.15)",
                      }}
                    >
                      <Text style={{ color: inSquad ? "#ff8585" : colors.neon, fontFamily: fonts.extra, fontSize: 11 }}>
                        {inSquad ? "إزالة" : "+ ضم"}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* TAB 3: POINTS LEADERS */}
          {!loading && tab === "leaders" && (
            <View style={{ gap: 9 }}>
              {leaders.length === 0 ? (
                <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", paddingVertical: 26 }}>
                  لا توجد مباريات محسوبة في نافذة نقاط {comp.name} حالياً (جرّب الإنجليزي أو الإسباني أو المصري).
                </Text>
              ) : (
                leaders.map((p, idx) => {
                  const st = pointsMap[p.id];
                  return (
                    <View
                      key={p.id}
                      style={{
                        padding: 13,
                        borderRadius: 14,
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: idx === 0 ? colors.gold : colors.cardBorder,
                        flexDirection: "row-reverse",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10, flex: 1 }}>
                        <Text style={{ width: 24, color: idx < 3 ? colors.gold : colors.muted, fontFamily: fonts.extra, fontSize: 14, textAlign: "center" }}>
                          #{idx + 1}
                        </Text>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>{p.name}</Text>
                          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                            {p.clubName} · أهداف {st?.goals ?? 0} · أسيست {st?.assists ?? 0} · ش.نظيفة {st?.cleanSheets ?? 0}
                          </Text>
                        </View>
                      </View>
                      <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 9, backgroundColor: "rgba(57,255,136,0.16)" }}>
                        <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 14 }}>{st?.points ?? 0}</Text>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* TAB 4: CHIPS */}
          {!loading && tab === "chips" && (
            <View style={{ gap: 10 }}>
              {(
                [
                  ["bench_boost", "تعزيز الدكة (Bench Boost)", "إضافة نقاط البدلاء الأربعة بالكامل لرصيد الجولة"],
                  ["triple_captain", "الكابتن الثلاثي ×3 (Triple Captain)", "مضاعفة نقاط الكابتن 3 أضعاف بدلاً من الضعف"],
                  ["wildcard", "الوايلدكارد (Wildcard)", "تبديلات مجانية غير محدودة لإعادة بناء تشكيلتك"],
                  ["free_hit", "الفري هيت (Free Hit)", "تشكيلة حرة لجولة واحدة فقط بدون خصم نقاط"],
                ] as const
              ).map(([id, title, desc]) => {
                const active = chip === id;
                return (
                  <Pressable
                    key={id}
                    onPress={() => setChip(active ? "none" : id)}
                    style={{
                      padding: 14,
                      borderRadius: 15,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: active ? colors.gold : colors.cardBorder,
                      gap: 4,
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={{ color: active ? colors.gold : colors.ink, fontFamily: fonts.extra, fontSize: 14 }}>{title}</Text>
                      <Text style={{ color: active ? colors.neon : colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>
                        {active ? "مفعّلة ✓" : "تفعيل"}
                      </Text>
                    </View>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>{desc}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
