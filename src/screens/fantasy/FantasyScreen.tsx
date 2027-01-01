import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import GlassCard from "@/components/GlassCard";
import { colors, fonts, radius } from "@/theme/tokens";
import { useAppStore } from "@/store/useAppStore";
import {
  WORLD_COMPETITIONS,
  mobileAdminApi,
  mobileFantasyApi,
  type FantasyGameweekBoard,
  type FantasyPoolPlayer,
  type FantasyTopSquadPlayer,
  type GoalPointsResponse,
  type Position,
} from "@/services/api";

const FANTASY_COMPS = WORLD_COMPETITIONS.filter((c) => c.fantasy);
const FANTASY_COMP_IDS = new Set<string>(FANTASY_COMPS.map((c) => c.id));
const MAX_LEAGUES = 3;
const BUDGET_TENTHS = 1000;
const QUOTAS: Record<Position, number> = { GK: 2, DEF: 5, MID: 5, FWD: 3 };
const POS_AR: Record<"ALL" | Position, string> = {
  ALL: "الكل",
  GK: "حارس",
  DEF: "دفاع",
  MID: "وسط",
  FWD: "هجوم",
};
const POS_COLOR: Record<Position, string> = {
  GK: "#F5D547",
  DEF: "#38BDF8",
  MID: "#22C55E",
  FWD: "#F97316",
};

type FTab = "points" | "squad" | "transfers" | "chips";
type Chip = "none" | "bench_boost" | "triple_captain" | "wildcard" | "free_hit";

function localLeaguesStorageKey(userKey: string) {
  return `@fotbool_fantasy_leagues_v1_${userKey}`;
}

function localDraftStorageKey(compId: string, season: string) {
  return `@fotbool_fantasy_draft_v2_${compId}_${season}`;
}

function isLegalFormation(ids: string[], posMap: Map<string, Position>): boolean {
  if (ids.length !== 11) return false;
  let gk = 0;
  let def = 0;
  let mid = 0;
  let fwd = 0;
  for (const id of ids) {
    const pos = posMap.get(id);
    if (pos === "GK") gk++;
    else if (pos === "DEF") def++;
    else if (pos === "MID") mid++;
    else if (pos === "FWD") fwd++;
  }
  return gk === 1 && def >= 3 && mid >= 2 && fwd >= 1;
}

/** Official FPL Gameweek scoring engine (Captain x2/x3, Vice-Captain fallback, Legal Auto-Subs, Bench Boost) */
function computeGwSquadScore(
  chosen: FantasyPoolPlayer[],
  starterIds: string[],
  benchOrder: string[],
  captainId: string | null,
  viceId: string | null,
  gwPlayers: FantasyGameweekBoard["players"],
  isUpcoming: boolean,
  chip: Chip
): {
  grossPoints: number;
  benchPoints: number;
  effectiveCaptainId: string | null;
  finalLineup: string[];
  subs: Array<{ out: string; in: string }>;
} {
  if (isUpcoming || starterIds.length === 0) {
    return {
      grossPoints: 0,
      benchPoints: 0,
      effectiveCaptainId: captainId,
      finalLineup: starterIds,
      subs: [],
    };
  }

  const posMap = new Map(chosen.map((p) => [p.id, p.position]));
  const appeared = (pid: string) => (gwPlayers[pid]?.minutes ?? 0) > 0;
  const ptsOf = (pid: string) => gwPlayers[pid]?.points ?? 0;

  let finalLineup = [...starterIds];
  const subs: Array<{ out: string; in: string }> = [];

  // Legal Auto-Substitutions when squad has 11 starters + bench
  if (starterIds.length === 11 && benchOrder.length > 0) {
    const absent = starterIds.filter((pid) => !appeared(pid));
    const availBench = benchOrder.filter(appeared);
    let best: { lineup: string[]; subs: Array<{ out: string; in: string }>; pr: string } | null = null;

    const search = (
      at: number,
      lineup: string[],
      curSubs: Array<{ out: string; in: string }>,
      usedOut: Set<string>
    ) => {
      if (at === availBench.length) {
        if (!isLegalFormation(lineup, posMap)) return;
        const pr = benchOrder.map((id) => (curSubs.some((s) => s.in === id) ? "1" : "0")).join("");
        if (!best || curSubs.length > best.subs.length || (curSubs.length === best.subs.length && pr > best.pr)) {
          best = { lineup: [...lineup], subs: [...curSubs], pr };
        }
        return;
      }
      const inc = availBench[at];
      const incGk = posMap.get(inc) === "GK";
      for (const out of absent) {
        if (usedOut.has(out) || (posMap.get(out) === "GK") !== incGk) continue;
        const nextLineup = lineup.map((id) => (id === out ? inc : id));
        const nextUsed = new Set(usedOut);
        nextUsed.add(out);
        search(at + 1, nextLineup, [...curSubs, { out, in: inc }], nextUsed);
      }
      search(at + 1, lineup, curSubs, usedOut);
    };

    search(0, [...starterIds], [], new Set());
    if (best) {
      finalLineup = (best as { lineup: string[]; subs: Array<{ out: string; in: string }> }).lineup;
      subs.push(...(best as { lineup: string[]; subs: Array<{ out: string; in: string }> }).subs);
    }
  }

  const effectiveCaptainId =
    captainId && appeared(captainId)
      ? captainId
      : viceId && appeared(viceId)
        ? viceId
        : null;

  const capMult = chip === "triple_captain" ? 3 : 2;
  let grossPoints = 0;
  for (const pid of finalLineup) {
    grossPoints += ptsOf(pid) * (pid === effectiveCaptainId ? capMult : 1);
  }

  const finalSet = new Set(finalLineup);
  const finalBench = chosen.map((p) => p.id).filter((pid) => !finalSet.has(pid));
  const benchPoints = finalBench.reduce((acc, pid) => acc + ptsOf(pid), 0);

  if (chip === "bench_boost") {
    grossPoints += benchPoints;
  }

  return {
    grossPoints,
    benchPoints,
    effectiveCaptainId,
    finalLineup,
    subs,
  };
}

/** Reusable Lush Stadium Tactical Pitch (used for both My Squad & Clickable Top Squad Modal!) */
function MobileTacticalPitch({
  starters,
  captainId,
  viceId,
  captainMultiplier = 2,
  getPlayerPoints,
  badgeLabel,
}: {
  starters: Array<{ id: string; name: string; clubName: string; position: Position }>;
  captainId: string | null;
  viceId?: string | null;
  captainMultiplier?: 2 | 3;
  getPlayerPoints: (id: string) => number;
  badgeLabel: string;
}) {
  const rows: Position[] = ["GK", "DEF", "MID", "FWD"];
  return (
    <View
      style={{
        borderRadius: 18,
        overflow: "hidden",
        backgroundColor: "#0D5C36",
        borderWidth: 1.5,
        borderColor: "rgba(57,255,136,0.45)",
        paddingVertical: 14,
        paddingHorizontal: 8,
        gap: 14,
      }}
    >
      {/* Top Pitch Header Banner */}
      <View
        style={{
          flexDirection: "row-reverse",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: 8,
          paddingBottom: 6,
          borderBottomWidth: 1,
          borderBottomColor: "rgba(255,255,255,0.18)",
        }}
      >
        <Text style={{ color: "#FFFFFF", fontFamily: fonts.extra, fontSize: 11 }}>FOTBOOL FANTASY</Text>
        <Text style={{ color: "#A7F3D0", fontFamily: fonts.bold, fontSize: 11 }}>{badgeLabel}</Text>
      </View>

      {rows.map((pos) => {
        const linePlayers = starters.filter((p) => p.position === pos);
        return (
          <View
            key={pos}
            style={{
              flexDirection: "row-reverse",
              justifyContent: "space-evenly",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 6,
              minHeight: 70,
            }}
          >
            {linePlayers.length === 0 ? (
              <View
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: "rgba(0,0,0,0.3)",
                }}
              >
                <Text style={{ color: "rgba(255,255,255,0.7)", fontFamily: fonts.bold, fontSize: 10 }}>
                  {POS_AR[pos]}
                </Text>
              </View>
            ) : (
              linePlayers.map((p) => {
                const isCap = captainId === p.id;
                const isVice = !isCap && viceId === p.id;
                const rawPts = getPlayerPoints(p.id);
                const shownPts = isCap ? rawPts * captainMultiplier : rawPts;
                const shortName = p.name.trim().split(/\s+/).slice(-1)[0] || p.name;

                return (
                  <View
                    key={p.id}
                    style={{
                      width: 68,
                      alignItems: "center",
                      borderRadius: 10,
                      backgroundColor: "rgba(6,24,14,0.88)",
                      borderWidth: 1,
                      borderColor: isCap ? "#F5D547" : "rgba(255,255,255,0.25)",
                      overflow: "hidden",
                      paddingTop: 6,
                    }}
                  >
                    {isCap ? (
                      <View
                        style={{
                          position: "absolute",
                          top: 3,
                          right: 3,
                          width: 17,
                          height: 17,
                          borderRadius: 9,
                          backgroundColor: "#F5D547",
                          alignItems: "center",
                          justifyContent: "center",
                          zIndex: 2,
                        }}
                      >
                        <Text style={{ color: "#09130D", fontFamily: fonts.extra, fontSize: 9 }}>
                          {captainMultiplier === 3 ? "3×" : "C"}
                        </Text>
                      </View>
                    ) : isVice ? (
                      <View
                        style={{
                          position: "absolute",
                          top: 3,
                          right: 3,
                          width: 17,
                          height: 17,
                          borderRadius: 9,
                          backgroundColor: "#38BDF8",
                          alignItems: "center",
                          justifyContent: "center",
                          zIndex: 2,
                        }}
                      >
                        <Text style={{ color: "#06141C", fontFamily: fonts.extra, fontSize: 9 }}>V</Text>
                      </View>
                    ) : null}

                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: "rgba(255,255,255,0.12)",
                        borderWidth: 1,
                        borderColor: POS_COLOR[p.position],
                        alignItems: "center",
                        justifyContent: "center",
                        marginBottom: 3,
                      }}
                    >
                      <Ionicons name="shirt" size={14} color={POS_COLOR[p.position]} />
                    </View>

                    <Text
                      style={{
                        color: "#FFFFFF",
                        fontFamily: fonts.extra,
                        fontSize: 9.5,
                        paddingHorizontal: 3,
                        textAlign: "center",
                      }}
                      numberOfLines={1}
                    >
                      {shortName}
                    </Text>

                    <Text
                      style={{
                        color: "#B4D6C1",
                        fontFamily: fonts.regular,
                        fontSize: 8,
                        paddingHorizontal: 3,
                        marginBottom: 3,
                      }}
                      numberOfLines={1}
                    >
                      {p.clubName}
                    </Text>

                    <View
                      style={{
                        width: "100%",
                        paddingVertical: 2,
                        backgroundColor: shownPts > 0 ? "#39FF88" : "rgba(255,255,255,0.16)",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: shownPts > 0 ? "#06110A" : "#E5EFE8",
                          fontFamily: fonts.extra,
                          fontSize: 9.5,
                        }}
                      >
                        {shownPts} ن
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        );
      })}
    </View>
  );
}

export default function FantasyScreen() {
  const token = useAppStore((s) => s.token);
  const user = useAppStore((s) => s.user);
  const userKey = useMemo(
    () => (user?.email || user?.id || "guest").trim().toLowerCase(),
    [user?.email, user?.id]
  );

  // Admin feature flag gate
  const [fantasyGate, setFantasyGate] = useState({
    checked: false,
    enabled: true,
    title: "الفانتازي قادم قريباً — Coming Soon",
    message: "نعمل حالياً على تجهيز تجربة الفانتازي. ترقبوا الإطلاق قريباً!",
  });

  // 1-3 Selected Leagues Onboarding + Hub State
  const [leaguesLoaded, setLeaguesLoaded] = useState(false);
  const [myLeagues, setMyLeagues] = useState<string[]>([]);
  const [draftLeagues, setDraftLeagues] = useState<string[]>([]);
  const [editingLeagues, setEditingLeagues] = useState(false);
  const [savingLeagues, setSavingLeagues] = useState(false);
  const [leagueNotice, setLeagueNotice] = useState("");
  const [hubPreviews, setHubPreviews] = useState<Record<string, FantasyGameweekBoard>>({});
  const [hubSquadCounts, setHubSquadCounts] = useState<Record<string, number>>({});

  // Isolated Per-League Workspace State (null = Hub View, string = Isolated League Screen!)
  const [activeLeagueId, setActiveLeagueId] = useState<string | null>(null);
  const [selectedGw, setSelectedGw] = useState<string>("current");
  const [tab, setTab] = useState<FTab>("points");
  const [pointsViewMode, setPointsViewMode] = useState<"pitch" | "list">("pitch");
  const [posFilter, setPosFilter] = useState<"ALL" | Position>("ALL");
  const [query, setQuery] = useState("");

  const [pool, setPool] = useState<FantasyPoolPlayer[]>([]);
  const [gp, setGp] = useState<GoalPointsResponse | null>(null);
  const [gwBoard, setGwBoard] = useState<FantasyGameweekBoard | null>(null);
  const [gwLoading, setGwLoading] = useState(false);
  const [playerIds, setPlayerIds] = useState<string[]>([]);
  const [starterIds, setStarterIds] = useState<string[]>([]);
  const [baselineIds, setBaselineIds] = useState<string[] | null>(null);
  const [captainId, setCaptainId] = useState<string | null>(null);
  const [viceId, setViceId] = useState<string | null>(null);
  const [chip, setChip] = useState<Chip>("none");
  const [showTopSquadModal, setShowTopSquadModal] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  // 1) Check admin Fantasy enabled toggle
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

  // 2) Load user's 1-3 selected fantasy leagues (AsyncStorage + MongoDB sync with Web!)
  useEffect(() => {
    let off = false;
    const loadMyLeagues = async () => {
      let localIds: string[] = [];
      try {
        const raw =
          (await AsyncStorage.getItem(localLeaguesStorageKey(userKey))) ||
          (await AsyncStorage.getItem("@fotbool_fantasy_leagues_v1_guest"));
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            localIds = parsed
              .filter((x): x is string => typeof x === "string" && FANTASY_COMP_IDS.has(x))
              .slice(0, MAX_LEAGUES);
          }
        }
      } catch {}

      if (!off && localIds.length > 0) {
        setMyLeagues(localIds);
        setDraftLeagues(localIds);
      }

      if (userKey !== "guest") {
        try {
          const remote = await mobileFantasyApi.getMyLeagues(userKey);
          const remoteIds = Array.isArray(remote?.leagues)
            ? remote.leagues
                .filter((x): x is string => typeof x === "string" && FANTASY_COMP_IDS.has(x))
                .slice(0, MAX_LEAGUES)
            : [];
          if (!off && remoteIds.length > 0) {
            setMyLeagues(remoteIds);
            setDraftLeagues(remoteIds);
            void AsyncStorage.setItem(localLeaguesStorageKey(userKey), JSON.stringify(remoteIds)).catch(() => {});
          } else if (localIds.length > 0) {
            void mobileFantasyApi.saveMyLeagues(userKey, localIds).catch(() => {});
          }
        } catch {}
      }

      if (!off) setLeaguesLoaded(true);
    };

    void loadMyLeagues();
    return () => {
      off = true;
    };
  }, [userKey]);

  // 3) Load live GW previews & local squad counts for the stacked Hub cards
  useEffect(() => {
    if (!myLeagues.length || activeLeagueId !== null) return;
    let off = false;

    const loadHub = async () => {
      const counts: Record<string, number> = {};
      await Promise.all(
        myLeagues.map(async (cid) => {
          const c = FANTASY_COMPS.find((x) => x.id === cid);
          if (!c) return;
          try {
            const raw = await AsyncStorage.getItem(localDraftStorageKey(cid, c.season));
            if (raw) {
              const p = JSON.parse(raw);
              if (Array.isArray(p?.playerIds)) counts[cid] = p.playerIds.length;
            }
          } catch {}
        })
      );
      if (!off) setHubSquadCounts(counts);

      const results = await Promise.all(
        myLeagues.map(async (cid) => {
          try {
            const board = await mobileFantasyApi.getGameweekBoard(cid, "current");
            return [cid, board] as const;
          } catch {
            return null;
          }
        })
      );
      if (!off) {
        const next: Record<string, FantasyGameweekBoard> = {};
        for (const r of results) {
          if (r) next[r[0]] = r[1];
        }
        setHubPreviews(next);
      }
    };

    void loadHub();
    return () => {
      off = true;
    };
  }, [myLeagues, activeLeagueId]);

  const activeComp = useMemo(
    () => (activeLeagueId ? FANTASY_COMPS.find((c) => c.id === activeLeagueId) || null : null),
    [activeLeagueId]
  );

  // 4) Load completely isolated league data whenever entering a league
  const loadIsolatedLeague = useCallback(
    async (leagueId: string, season: string) => {
      setLoading(true);
      setMsg("");
      setPool([]);
      setGp(null);
      setGwBoard(null);
      setPlayerIds([]);
      setStarterIds([]);
      setBaselineIds(null);
      setCaptainId(null);
      setViceId(null);
      setChip("none");
      setQuery("");
      setPosFilter("ALL");

      try {
        const [poolRes, gpRes, gwRes, remoteDraft] = await Promise.all([
          mobileFantasyApi.getPool(leagueId),
          mobileFantasyApi.getGoalPoints(leagueId).catch(() => null),
          mobileFantasyApi.getGameweekBoard(leagueId, "current").catch(() => null),
          token ? mobileFantasyApi.getDraft(leagueId, season).catch(() => null) : Promise.resolve(null),
        ]);

        const list = Array.isArray(poolRes?.players) ? poolRes.players : [];
        const validSet = new Set(list.map((p) => p.id));
        setPool(list);
        setGp(gpRes);
        setGwBoard(gwRes);

        let draftSource = remoteDraft;
        if (!draftSource || !Array.isArray(draftSource.playerIds) || draftSource.playerIds.length === 0) {
          try {
            const rawLocal = await AsyncStorage.getItem(localDraftStorageKey(leagueId, season));
            if (rawLocal) draftSource = JSON.parse(rawLocal);
          } catch {}
        }

        if (draftSource && Array.isArray(draftSource.playerIds)) {
          const pIds = draftSource.playerIds.filter((id: string) => validSet.has(id)).slice(0, 15);
          const sIds = (Array.isArray(draftSource.starterIds) ? draftSource.starterIds : [])
            .filter((id: string) => pIds.includes(id))
            .slice(0, 11);
          const bIds = Array.isArray(draftSource.baselineIds)
            ? draftSource.baselineIds.filter((id: string) => validSet.has(id))
            : null;
          setPlayerIds(pIds);
          setStarterIds(sIds);
          setBaselineIds(bIds && bIds.length === 15 ? bIds : null);
          setCaptainId(draftSource.captainId && sIds.includes(draftSource.captainId) ? draftSource.captainId : sIds[0] || null);
          setViceId(draftSource.viceCaptainId && sIds.includes(draftSource.viceCaptainId) ? draftSource.viceCaptainId : sIds[1] || null);
        }
      } catch (err: any) {
        setMsg(err?.message || "تعذر تحميل بيانات الدوري");
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  // Open isolated league page cleanly
  const openLeague = (leagueId: string) => {
    const c = FANTASY_COMPS.find((x) => x.id === leagueId);
    if (!c) return;
    setActiveLeagueId(leagueId);
    setSelectedGw("current");
    setTab("points");
    setShowTopSquadModal(false);
    void loadIsolatedLeague(leagueId, c.season);
  };

  // Switch Gameweek inside the isolated league
  const switchGameweek = async (nextGw: string) => {
    if (!activeLeagueId) return;
    setSelectedGw(nextGw);
    setGwLoading(true);
    try {
      const board = await mobileFantasyApi.getGameweekBoard(activeLeagueId, nextGw);
      setGwBoard(board);
    } catch {
      setMsg("تعذر تحميل بيانات الجولة المختارة");
    } finally {
      setGwLoading(false);
    }
  };

  // Toggle league in Onboarding / Manage picker (strict min 1, max 3)
  const togglePickLeague = (cid: string) => {
    setLeagueNotice("");
    setDraftLeagues((prev) => {
      if (prev.includes(cid)) return prev.filter((x) => x !== cid);
      if (prev.length >= MAX_LEAGUES) {
        setLeagueNotice(`الحد الأقصى ${MAX_LEAGUES} دوريات فقط — قم بإلغاء دوري أولاً لاختيار آخر.`);
        return prev;
      }
      return [...prev, cid];
    });
  };

  const confirmLeagues = async () => {
    if (draftLeagues.length < 1) {
      setLeagueNotice("يجب اختيار دوري واحد على الأقل للدخول إلى الفانتازي.");
      return;
    }
    setSavingLeagues(true);
    setLeagueNotice("");
    try {
      await AsyncStorage.setItem(localLeaguesStorageKey(userKey), JSON.stringify(draftLeagues));
      await AsyncStorage.setItem("@fotbool_fantasy_leagues_v1_guest", JSON.stringify(draftLeagues));
      if (userKey !== "guest") {
        await mobileFantasyApi.saveMyLeagues(userKey, draftLeagues).catch(() => {});
      }
    } finally {
      setMyLeagues([...draftLeagues]);
      setEditingLeagues(false);
      setSavingLeagues(false);
    }
  };

  // Derived Squad & Per-Gameweek Scoring (ALL hooks run unconditionally!)
  const seasonPointsMap = gp?.players || {};
  const isUpcomingGw = gwBoard?.status === "upcoming";
  const gwPlayersMap = useMemo(
    () => (isUpcomingGw ? {} : gwBoard?.players || {}),
    [isUpcomingGw, gwBoard]
  );

  const byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool]);
  const chosen = useMemo(
    () => playerIds.map((id) => byId.get(id)).filter((p): p is FantasyPoolPlayer => Boolean(p)),
    [playerIds, byId]
  );
  const starters = useMemo(
    () => starterIds.map((id) => byId.get(id)).filter((p): p is FantasyPoolPlayer => Boolean(p)),
    [starterIds, byId]
  );
  const benchIds = useMemo(
    () => playerIds.filter((id) => !starterIds.includes(id)),
    [playerIds, starterIds]
  );
  const spent = useMemo(() => chosen.reduce((s, p) => s + p.priceTenths, 0), [chosen]);
  const remaining = (BUDGET_TENTHS - spent) / 10;

  const transfersMade = useMemo(() => {
    if (!baselineIds || baselineIds.length !== 15) return 0;
    const baseSet = new Set(baselineIds);
    return playerIds.filter((pid) => !baseSet.has(pid)).length;
  }, [baselineIds, playerIds]);

  const transferHit = useMemo(() => {
    if (chip === "wildcard" || chip === "free_hit") return 0;
    return Math.max(0, transfersMade - 1) * 4;
  }, [transfersMade, chip]);

  const gwCalc = useMemo(
    () =>
      computeGwSquadScore(
        chosen,
        starterIds,
        benchIds,
        captainId,
        viceId,
        gwPlayersMap,
        Boolean(isUpcomingGw),
        chip
      ),
    [chosen, starterIds, benchIds, captainId, viceId, gwPlayersMap, isUpcomingGw, chip]
  );

  const myGwNetPoints = isUpcomingGw ? 0 : gwCalc.grossPoints - transferHit;

  const mySeasonTotal = useMemo(() => {
    const st = gwBoard?.seasonTotals || {};
    return starters.reduce((sum, p) => sum + (st[p.id] || 0) * (p.id === captainId ? 2 : 1), 0);
  }, [gwBoard, starters, captainId]);

  const myGwRank = useMemo(() => {
    if (!gwBoard) return 1;
    const higher = (gwBoard.managerScores || []).filter(
      (m) => m.userId !== (user?.id || "") && m.gwPoints > myGwNetPoints
    ).length;
    return higher + 1;
  }, [gwBoard, user?.id, myGwNetPoints]);

  const finalLineupPlayers = useMemo(
    () => gwCalc.finalLineup.map((id) => byId.get(id)).filter((p): p is FantasyPoolPlayer => Boolean(p)),
    [gwCalc.finalLineup, byId]
  );

  const finalBenchPlayers = useMemo(() => {
    const set = new Set(finalLineupPlayers.map((p) => p.id));
    return chosen.filter((p) => !set.has(p.id));
  }, [chosen, finalLineupPlayers]);

  const marketList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pool
      .filter((p) => {
        if (posFilter !== "ALL" && p.position !== posFilter) return false;
        if (q && !`${p.name} ${p.clubName}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort(
        (a, b) =>
          (seasonPointsMap[b.id]?.points ?? -1) - (seasonPointsMap[a.id]?.points ?? -1) ||
          b.priceTenths - a.priceTenths
      )
      .slice(0, 45);
  }, [pool, posFilter, query, seasonPointsMap]);

  const persistLocalDraft = async (
    nextPlayerIds: string[],
    nextStarterIds: string[],
    nextCap: string | null,
    nextVice: string | null,
    nextBase: string[] | null
  ) => {
    if (!activeComp) return;
    try {
      await AsyncStorage.setItem(
        localDraftStorageKey(activeComp.id, activeComp.season),
        JSON.stringify({
          competitionId: activeComp.id,
          season: activeComp.season,
          playerIds: nextPlayerIds,
          starterIds: nextStarterIds,
          captainId: nextCap,
          viceCaptainId: nextVice,
          baselineIds: nextBase,
        })
      );
    } catch {}
  };

  const autoPick = () => {
    const sorted = [...pool].sort(
      (a, b) =>
        (seasonPointsMap[b.id]?.points ?? -1) - (seasonPointsMap[a.id]?.points ?? -1) ||
        a.priceTenths - b.priceTenths
    );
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
    const cap = xi[xi.length - 1] || xi[0] || null;
    const vice = xi[xi.length - 2] || xi[1] || null;

    setPlayerIds(ids);
    setStarterIds(xi);
    setCaptainId(cap);
    setViceId(vice);
    void persistLocalDraft(ids, xi, cap, vice, baselineIds);
    setMsg("تم اختيار 15 لاعباً + التشكيلة الأساسية + الكابتن تلقائياً ✓");
  };

  const togglePlayer = (p: FantasyPoolPlayer) => {
    if (playerIds.includes(p.id)) {
      const nextIds = playerIds.filter((id) => id !== p.id);
      const nextStarters = starterIds.filter((id) => id !== p.id);
      const nextCap = captainId === p.id ? null : captainId;
      const nextVice = viceId === p.id ? null : viceId;
      setPlayerIds(nextIds);
      setStarterIds(nextStarters);
      setCaptainId(nextCap);
      setViceId(nextVice);
      void persistLocalDraft(nextIds, nextStarters, nextCap, nextVice, baselineIds);
      return;
    }
    if (playerIds.length >= 15) return setMsg("اكتمل عدد اللاعبين (15/15)");
    const posCnt = chosen.filter((x) => x.position === p.position).length;
    if (posCnt >= QUOTAS[p.position]) return setMsg(`اكتمل مركز ${POS_AR[p.position]}`);
    const clubCnt = chosen.filter((x) => x.clubId === p.clubId).length;
    if (clubCnt >= 3) return setMsg("الحد الأقصى 3 لاعبين من نفس النادي");
    if (spent + p.priceTenths > BUDGET_TENTHS) return setMsg("الميزانية غير كافية");

    const nextIds = [...playerIds, p.id];
    const nextStarters = starterIds.length < 11 ? [...starterIds, p.id] : starterIds;
    const nextCap = !captainId ? p.id : captainId;
    setPlayerIds(nextIds);
    setStarterIds(nextStarters);
    setCaptainId(nextCap);
    void persistLocalDraft(nextIds, nextStarters, nextCap, viceId, baselineIds);
    setMsg(`تمت إضافة ${p.name} ✓`);
  };

  const saveDraft = async () => {
    if (!activeComp) return;
    const nextBase = playerIds.length === 15 && !baselineIds ? [...playerIds] : baselineIds;
    await persistLocalDraft(playerIds, starterIds, captainId, viceId, nextBase);

    if (!token) {
      if (nextBase && !baselineIds) setBaselineIds(nextBase);
      setMsg("تم حفظ التشكيلة محلياً ✓ سجّل الدخول للمزامنة مع الموقع.");
      return;
    }
    setSaving(true);
    try {
      const bench = playerIds.filter((id) => !starterIds.includes(id));
      await mobileFantasyApi.saveDraft(activeComp.id, {
        season: activeComp.season,
        playerIds,
        starterIds,
        benchOrder: bench,
        captainId,
        viceCaptainId: viceId,
        baselineIds: nextBase,
      });
      if (nextBase && !baselineIds) setBaselineIds(nextBase);
      setMsg("تم حفظ تشكيلتك في قاعدة البيانات ومزامنتها مع الموقع ✓");
      // Refresh GW board so Average, Rank & Top Squad update immediately!
      const fresh = await mobileFantasyApi.getGameweekBoard(activeComp.id, selectedGw).catch(() => null);
      if (fresh) setGwBoard(fresh);
    } catch (err: any) {
      setMsg(err?.message || "فشل حفظ التشكيلة");
    } finally {
      setSaving(false);
    }
  };

  // =========================================================================
  // RENDER 0: ADMIN FANTASY COMING SOON GATE
  // =========================================================================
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
              <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 11 }}>
                COMING SOON · قادم قريباً
              </Text>
            </View>
            <Ionicons name="shirt-outline" size={44} color={colors.neon} />
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 20, textAlign: "center" }}>
              {fantasyGate.title}
            </Text>
            <Text
              style={{
                color: colors.muted,
                fontFamily: fonts.regular,
                fontSize: 13,
                textAlign: "center",
                lineHeight: 22,
              }}
            >
              {fantasyGate.message}
            </Text>
          </GlassCard>
        </SafeAreaView>
      </View>
    );
  }

  // =========================================================================
  // RENDER 1: MANDATORY 1–3 LEAGUES ONBOARDING / EDIT PICKER
  // =========================================================================
  if (!leaguesLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pitch, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={colors.neon} />
      </View>
    );
  }

  if (myLeagues.length === 0 || editingLeagues) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pitch }}>
        <StadiumGlow variant="neon" />
        <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
          <ScrollView
            contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }}
            showsVerticalScrollIndicator={false}
          >
            <GlassCard accent="neon" style={{ padding: 18, gap: 10 }}>
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
                    فانتازي FOTBOOL · الخطوة الأولى
                  </Text>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 21, textAlign: "right" }}>
                    اختر دورياتك في الفانتازي
                  </Text>
                </View>
                <View
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 14,
                    backgroundColor: colors.scoreBox,
                    borderWidth: 1,
                    borderColor: colors.neon,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 18 }}>
                    {draftLeagues.length}/{MAX_LEAGUES}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 9 }}>دوريات</Text>
                </View>
              </View>

              <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12.5, textAlign: "right", lineHeight: 20 }}>
                اختر من دوري واحد على الأقل وحتى 3 دوريات كحد أقصى. لكل دوري صفحته وتشكيلته ونقاطه وجولاته المستقلة تماماً.
              </Text>
            </GlassCard>

            {leagueNotice ? (
              <View
                style={{
                  padding: 11,
                  borderRadius: 12,
                  backgroundColor: "rgba(241,199,102,0.16)",
                  borderWidth: 1,
                  borderColor: colors.gold,
                }}
              >
                <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 12, textAlign: "right" }}>
                  {leagueNotice}
                </Text>
              </View>
            ) : null}

            <View style={{ gap: 10 }}>
              {FANTASY_COMPS.map((c) => {
                const pickedIdx = draftLeagues.indexOf(c.id);
                const isPicked = pickedIdx !== -1;
                const dimmed = !isPicked && draftLeagues.length >= MAX_LEAGUES;

                return (
                  <Pressable
                    key={c.id}
                    onPress={() => togglePickLeague(c.id)}
                    style={{
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: 14,
                      borderRadius: 16,
                      backgroundColor: isPicked ? colors.scoreBox : colors.card,
                      borderWidth: 1.5,
                      borderColor: isPicked ? colors.neon : colors.cardBorder,
                      opacity: dimmed ? 0.55 : 1,
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12, flex: 1 }}>
                      <View
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 15,
                          backgroundColor: isPicked ? colors.neon : colors.surfaceStrong,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text
                          style={{
                            color: isPicked ? colors.onAccent : colors.muted,
                            fontFamily: fonts.extra,
                            fontSize: 13,
                          }}
                        >
                          {isPicked ? String(pickedIdx + 1) : "+"}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 22 }}>{c.icon}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14.5, textAlign: "right" }}>
                          {c.name}
                        </Text>
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11.5, textAlign: "right" }}>
                          {c.region} · موسم {c.season}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: radius.pill,
                        backgroundColor: isPicked ? colors.neon : colors.surfaceStrong,
                      }}
                    >
                      <Text
                        style={{
                          color: isPicked ? colors.onAccent : colors.muted,
                          fontFamily: fonts.extra,
                          fontSize: 11,
                        }}
                      >
                        {isPicked ? "مُختار ✓" : "اختيار"}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View style={{ flexDirection: "row-reverse", gap: 10, marginTop: 6 }}>
              {editingLeagues && myLeagues.length > 0 ? (
                <Pressable
                  onPress={() => {
                    setDraftLeagues(myLeagues);
                    setEditingLeagues(false);
                    setLeagueNotice("");
                  }}
                  style={{
                    paddingVertical: 14,
                    paddingHorizontal: 18,
                    borderRadius: 14,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13 }}>إلغاء</Text>
                </Pressable>
              ) : null}

              <Pressable
                disabled={draftLeagues.length < 1 || savingLeagues}
                onPress={() => void confirmLeagues()}
                style={{
                  flex: 1,
                  paddingVertical: 14,
                  borderRadius: 14,
                  backgroundColor: draftLeagues.length >= 1 ? colors.neon : colors.surfaceStrong,
                  alignItems: "center",
                  opacity: draftLeagues.length >= 1 ? 1 : 0.55,
                }}
              >
                <Text
                  style={{
                    color: draftLeagues.length >= 1 ? colors.onAccent : colors.muted,
                    fontFamily: fonts.extra,
                    fontSize: 14,
                  }}
                >
                  {savingLeagues
                    ? "جاري الحفظ..."
                    : draftLeagues.length < 1
                      ? "اختر دوري واحد على الأقل للمتابعة"
                      : `تأكيد والدخول إلى دورياتي (${draftLeagues.length}/${MAX_LEAGUES})`}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    );
  }

  // =========================================================================
  // RENDER 2: STACKED VERTICAL FANTASY HUB (1–3 LEAGUES UNDER EACH OTHER)
  // =========================================================================
  if (!activeLeagueId || !activeComp) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pitch }}>
        <StadiumGlow variant="gold" />
        <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
          <ScrollView
            contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }}
            showsVerticalScrollIndicator={false}
          >
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
                  فانتازي FOTBOOL · ({myLeagues.length}/{MAX_LEAGUES} دوريات)
                </Text>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 22, textAlign: "right" }}>
                  دورياتي في الفانتازي
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setDraftLeagues(myLeagues);
                  setEditingLeagues(true);
                  setLeagueNotice("");
                }}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: radius.pill,
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <Ionicons name="options-outline" size={14} color={colors.neon} />
                <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11.5 }}>تعديل الدوريات</Text>
              </Pressable>
            </View>

            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12.5, textAlign: "right", lineHeight: 20 }}>
              اضغط على أي دوري للدخول إلى صفحته المستقلة بالكامل — تشكيلة منفصلة ونقاط محسوبة لكل جولة على حدة.
            </Text>

            {/* Stacked Vertically Under Each Other */}
            <View style={{ gap: 14 }}>
              {myLeagues.map((cid, idx) => {
                const c = FANTASY_COMPS.find((x) => x.id === cid);
                if (!c) return null;
                const prev = hubPreviews[cid];
                const sqCnt = hubSquadCounts[cid] || 0;

                return (
                  <Pressable
                    key={cid}
                    onPress={() => openLeague(cid)}
                    style={{
                      padding: 16,
                      borderRadius: 20,
                      backgroundColor: colors.card,
                      borderWidth: 1.5,
                      borderColor: colors.cardBorder,
                      gap: 12,
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12 }}>
                      <View
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 15,
                          backgroundColor: colors.scoreBox,
                          borderWidth: 1,
                          borderColor: colors.neon,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text style={{ fontSize: 22 }}>{c.icon}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 7 }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 17 }}>
                            فانتازي {c.name}
                          </Text>
                          <View
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 2,
                              borderRadius: radius.pill,
                              backgroundColor: colors.scoreBox,
                            }}
                          >
                            <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 10 }}>
                              #{idx + 1}
                            </Text>
                          </View>
                        </View>
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11.5, textAlign: "right" }}>
                          {c.region} · موسم {c.season}
                          {prev
                            ? prev.status === "upcoming"
                              ? ` · الجولة ${prev.selectedGw} (القادمة)`
                              : ` · الجولة ${prev.selectedGw}`
                            : ""}
                        </Text>
                      </View>
                    </View>

                    {/* Mini 3-stat preview row */}
                    <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                      <View
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 12,
                          backgroundColor: colors.surface,
                          alignItems: "center",
                        }}
                      >
                        <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>متوسط الجولة</Text>
                        <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16 }}>
                          {prev ? prev.averagePoints : "—"}
                        </Text>
                      </View>
                      <View
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 12,
                          backgroundColor: colors.surface,
                          alignItems: "center",
                        }}
                      >
                        <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>أعلى تشكيلة</Text>
                        <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 16 }}>
                          {prev ? prev.highestPoints : "—"}
                        </Text>
                      </View>
                      <View
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 12,
                          backgroundColor: colors.surface,
                          alignItems: "center",
                        }}
                      >
                        <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>تشكيلتي</Text>
                        <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 16 }}>
                          {sqCnt > 0 ? `${sqCnt}/15` : "جديدة"}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={{
                        paddingVertical: 11,
                        borderRadius: 13,
                        backgroundColor: colors.neon,
                        flexDirection: "row-reverse",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                      }}
                    >
                      <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 13 }}>
                        دخول صفحة فانتازي {c.name}
                      </Text>
                      <Ionicons name="arrow-back" size={16} color={colors.onAccent} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    );
  }

  // =========================================================================
  // RENDER 3: COMPLETELY ISOLATED PER-LEAGUE FANTASY PAGE
  // =========================================================================
  const topSquad = gwBoard?.highestSquad || null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView
          contentContainerStyle={{ padding: 14, paddingBottom: 130, gap: 12 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Isolated Top Bar: Back to My Leagues Hub | League Title | Save */}
          <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <Pressable
              onPress={() => {
                setActiveLeagueId(null);
                setShowTopSquadModal(false);
              }}
              style={{
                flexDirection: "row-reverse",
                alignItems: "center",
                gap: 5,
                paddingHorizontal: 11,
                paddingVertical: 8,
                borderRadius: radius.pill,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.cardBorder,
              }}
            >
              <Ionicons name="arrow-forward" size={15} color={colors.neon} />
              <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>دورياتي</Text>
            </Pressable>

            <View style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16 }} numberOfLines={1}>
                {activeComp.icon} فانتازي {activeComp.name}
              </Text>
              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>
                موسم {activeComp.season}
                {gwBoard ? ` · الجولة ${gwBoard.selectedGw}` : ""}
              </Text>
            </View>

            <Pressable
              onPress={() => void saveDraft()}
              disabled={saving}
              style={{
                paddingHorizontal: 13,
                paddingVertical: 8,
                borderRadius: radius.pill,
                backgroundColor: colors.neon,
              }}
            >
              <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 12 }}>
                {saving ? "..." : "حفظ"}
              </Text>
            </Pressable>
          </View>

          {/* Per-Gameweek Selector Pills */}
          {gwBoard && gwBoard.gameweeks.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 7, flexDirection: "row-reverse" }}
            >
              {gwBoard.gameweeks.map((g) => {
                const isActive = gwBoard.selectedGw === g.gw;
                return (
                  <Pressable
                    key={g.gw}
                    onPress={() => void switchGameweek(g.status === "upcoming" ? "next" : String(g.gw))}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: 12,
                      backgroundColor: isActive ? colors.neon : colors.card,
                      borderWidth: 1,
                      borderColor: isActive
                        ? colors.neon
                        : g.status === "upcoming"
                          ? colors.gold
                          : colors.cardBorder,
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: isActive ? colors.onAccent : colors.ink,
                        fontFamily: fonts.extra,
                        fontSize: 11.5,
                      }}
                    >
                      الجولة {g.gw}
                    </Text>
                    <Text
                      style={{
                        color: isActive ? colors.onAccent : colors.muted,
                        fontFamily: fonts.bold,
                        fontSize: 9.5,
                      }}
                    >
                      {g.status === "upcoming" ? "القادمة · 0 ن" : `${g.fixturesCount} مباراة`}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {/* ICONIC 3-COLUMN HORIZONTAL RTL FPL SCOREBOARD (ALWAYS SIDE-BY-SIDE!)
              RTL row-reverse: 1st = RIGHT (Average) | 2nd = CENTER (My GW Points) | 3rd = LEFT (Highest Squad Clickable!) */}
          <View style={{ flexDirection: "row-reverse", gap: 7, alignItems: "stretch" }}>
            {/* RIGHT (يمين): Average Points */}
            <View
              style={{
                flex: 1,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.cardBorder,
                borderRadius: 16,
                paddingVertical: 12,
                paddingHorizontal: 6,
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
              }}
            >
              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>المتوسط</Text>
              <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 26 }}>
                {gwLoading ? "…" : gwBoard ? gwBoard.averagePoints : 0}
              </Text>
              <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 9.5, textAlign: "center" }}>
                {isUpcomingGw ? "لم تبدأ" : "متوسط الجولة"}
              </Text>
            </View>

            {/* CENTER (في النص): My GW Points + GW Rank + Transfers + Season Total */}
            <View
              style={{
                flex: 1.35,
                backgroundColor: colors.scoreBox,
                borderWidth: 1.5,
                borderColor: colors.neon,
                borderRadius: 18,
                paddingVertical: 12,
                paddingHorizontal: 8,
                alignItems: "center",
                justifyContent: "center",
                gap: 3,
              }}
            >
              <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 10 }}>
                {gwBoard ? `الجولة ${gwBoard.selectedGw}${isUpcomingGw ? " · القادمة" : ""}` : "نقاطي"}
              </Text>
              <Text style={{ color: colors.neon, fontFamily: fonts.display, fontSize: 36, lineHeight: 40 }}>
                {myGwNetPoints}
              </Text>
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 10.5 }}>نقاطي في الجولة</Text>

              <View
                style={{
                  width: "100%",
                  marginTop: 5,
                  paddingTop: 5,
                  borderTopWidth: 1,
                  borderTopColor: colors.divider,
                  gap: 2,
                }}
              >
                <View style={{ flexDirection: "row-reverse", justifyContent: "space-between" }}>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 9.5 }}>الترتيب</Text>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 9.5 }}>#{myGwRank}</Text>
                </View>
                <View style={{ flexDirection: "row-reverse", justifyContent: "space-between" }}>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 9.5 }}>التبديلات</Text>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 9.5 }}>
                    {transfersMade}
                    {transferHit > 0 ? ` (-${transferHit})` : ""}
                  </Text>
                </View>
                <View style={{ flexDirection: "row-reverse", justifyContent: "space-between" }}>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 9.5 }}>الموسم</Text>
                  <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 9.5 }}>{mySeasonTotal} ن</Text>
                </View>
              </View>
            </View>

            {/* LEFT (شمال): Highest Squad Points — CLICKABLE to view Top Squad pitch! */}
            <Pressable
              disabled={!topSquad}
              onPress={() => topSquad && setShowTopSquadModal(true)}
              style={{
                flex: 1,
                backgroundColor: colors.card,
                borderWidth: 1.5,
                borderColor: topSquad ? colors.gold : colors.cardBorder,
                borderRadius: 16,
                paddingVertical: 12,
                paddingHorizontal: 6,
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
              }}
            >
              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>أعلى تشكيلة</Text>
              <Text style={{ color: colors.gold, fontFamily: fonts.display, fontSize: 26 }}>
                {gwLoading ? "…" : gwBoard ? gwBoard.highestPoints : 0}
              </Text>
              <View
                style={{
                  paddingHorizontal: 7,
                  paddingVertical: 3,
                  borderRadius: radius.pill,
                  backgroundColor: topSquad ? "rgba(241,199,102,0.18)" : colors.surface,
                }}
              >
                <Text
                  style={{
                    color: topSquad ? colors.gold : colors.muted,
                    fontFamily: fonts.extra,
                    fontSize: 9,
                  }}
                  numberOfLines={1}
                >
                  {topSquad ? "عرض التشكيلة ↗" : "لم تبدأ"}
                </Text>
              </View>
            </Pressable>
          </View>

          {isUpcomingGw ? (
            <View
              style={{
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 11,
                backgroundColor: "rgba(241,199,102,0.14)",
                borderWidth: 1,
                borderColor: colors.gold,
              }}
            >
              <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
                الجولة {gwBoard?.selectedGw} القادمة — نقاط جميع اللاعبين والمدربين تبدأ من 0 نقطة.
              </Text>
            </View>
          ) : null}

          {/* FPL Section Tabs */}
          <View style={{ flexDirection: "row-reverse", gap: 6 }}>
            {(
              [
                ["points", "نقاط الجولة"],
                ["squad", `تشكيلتي (${playerIds.length}/15)`],
                ["transfers", "الانتقالات"],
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
                <Text
                  style={{
                    color: tab === k ? colors.onAccent : colors.ink,
                    fontFamily: fonts.extra,
                    fontSize: 10.5,
                  }}
                  numberOfLines={1}
                >
                  {lbl}
                </Text>
              </Pressable>
            ))}
          </View>

          {msg ? (
            <View
              style={{
                padding: 10,
                borderRadius: 10,
                backgroundColor: colors.scoreBox,
                borderWidth: 1,
                borderColor: colors.neon,
              }}
            >
              <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11.5, textAlign: "right" }}>
                {msg}
              </Text>
            </View>
          ) : null}

          {loading ? <ActivityIndicator size="large" color={colors.neon} style={{ marginVertical: 40 }} /> : null}

          {/* TAB 1: POINTS ON PITCH / LIST */}
          {!loading && tab === "points" && (
            <View style={{ gap: 10 }}>
              {chosen.length === 0 ? (
                <GlassCard style={{ padding: 20, gap: 10, alignItems: "center" }}>
                  <Ionicons name="football-outline" size={34} color={colors.neon} />
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16, textAlign: "center" }}>
                    ابدأ بتكوين فريقك في {activeComp.name}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "center" }}>
                    اختر 15 لاعباً تلقائياً في ثانية أو انتقل لسوق الانتقالات لبناء تشكيلتك.
                  </Text>
                  <View style={{ flexDirection: "row-reverse", gap: 8, width: "100%" }}>
                    <Pressable
                      onPress={autoPick}
                      style={{
                        flex: 1,
                        paddingVertical: 11,
                        borderRadius: 12,
                        backgroundColor: colors.neon,
                        alignItems: "center",
                      }}
                    >
                      <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 12 }}>
                        ⚡ اختيار تلقائي (15 لاعب)
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setTab("transfers")}
                      style={{
                        flex: 1,
                        paddingVertical: 11,
                        borderRadius: 12,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.cardBorder,
                        alignItems: "center",
                      }}
                    >
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>سوق الانتقالات</Text>
                    </Pressable>
                  </View>
                </GlassCard>
              ) : (
                <>
                  <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14 }}>
                      ملعب الجولة {gwBoard?.selectedGw ?? 1} · الدكة ({gwCalc.benchPoints} ن)
                    </Text>
                    <View style={{ flexDirection: "row-reverse", gap: 6 }}>
                      {(
                        [
                          ["pitch", "الملعب"],
                          ["list", "القائمة"],
                        ] as const
                      ).map(([m, label]) => (
                        <Pressable
                          key={m}
                          onPress={() => setPointsViewMode(m)}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 9,
                            backgroundColor: pointsViewMode === m ? colors.neon : colors.card,
                            borderWidth: 1,
                            borderColor: pointsViewMode === m ? colors.neon : colors.cardBorder,
                          }}
                        >
                          <Text
                            style={{
                              color: pointsViewMode === m ? colors.onAccent : colors.ink,
                              fontFamily: fonts.bold,
                              fontSize: 11,
                            }}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  {pointsViewMode === "pitch" ? (
                    <>
                      <MobileTacticalPitch
                        starters={finalLineupPlayers}
                        captainId={gwCalc.effectiveCaptainId || captainId}
                        viceId={viceId}
                        captainMultiplier={chip === "triple_captain" ? 3 : 2}
                        getPlayerPoints={(pid) => (isUpcomingGw ? 0 : gwPlayersMap[pid]?.points ?? 0)}
                        badgeLabel={`GW ${gwBoard?.selectedGw ?? 1}`}
                      />

                      {/* Bench Strip */}
                      {finalBenchPlayers.length > 0 ? (
                        <View
                          style={{
                            padding: 12,
                            borderRadius: 15,
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: chip === "bench_boost" ? colors.neon : colors.cardBorder,
                            gap: 8,
                          }}
                        >
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 12.5, textAlign: "right" }}>
                            دكة البدلاء ({finalBenchPlayers.length})
                            {chip === "bench_boost" ? " · تعزيز الدكة مُفعّل ✓" : ""}
                          </Text>
                          <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 6 }}>
                            {finalBenchPlayers.map((p, idx) => {
                              const pts = isUpcomingGw ? 0 : gwPlayersMap[p.id]?.points ?? 0;
                              return (
                                <View
                                  key={p.id}
                                  style={{
                                    flex: 1,
                                    minWidth: "46%",
                                    padding: 9,
                                    borderRadius: 11,
                                    backgroundColor: colors.surface,
                                    flexDirection: "row-reverse",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                  }}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11.5, textAlign: "right" }} numberOfLines={1}>
                                      {p.name}
                                    </Text>
                                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 9.5, textAlign: "right" }}>
                                      {p.position === "GK" ? "حارس بديل" : `بديل #${idx + 1}`} · {p.clubName}
                                    </Text>
                                  </View>
                                  <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 12 }}>{pts} ن</Text>
                                </View>
                              );
                            })}
                          </View>
                        </View>
                      ) : null}
                    </>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {[...finalLineupPlayers, ...finalBenchPlayers].map((p) => {
                        const isStarter = finalLineupPlayers.some((s) => s.id === p.id);
                        const isCap = (gwCalc.effectiveCaptainId || captainId) === p.id;
                        const raw = isUpcomingGw ? 0 : gwPlayersMap[p.id]?.points ?? 0;
                        const shown = isStarter && isCap ? raw * (chip === "triple_captain" ? 3 : 2) : raw;
                        return (
                          <View
                            key={p.id}
                            style={{
                              padding: 12,
                              borderRadius: 13,
                              backgroundColor: colors.card,
                              borderWidth: 1,
                              borderColor: isCap ? colors.gold : colors.cardBorder,
                              flexDirection: "row-reverse",
                              justifyContent: "space-between",
                              alignItems: "center",
                            }}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>
                                {p.name} {isCap ? "(C)" : ""}
                              </Text>
                              <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                                {POS_AR[p.position]} · {p.clubName} · {isStarter ? "أساسي" : "بديل"}
                              </Text>
                            </View>
                            <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 9, backgroundColor: colors.scoreBox }}>
                              <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 13 }}>{shown} ن</Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </>
              )}
            </View>
          )}

          {/* TAB 2: SQUAD MANAGEMENT (C / V / Auto-Pick / Remove) */}
          {!loading && tab === "squad" && (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                <Pressable
                  onPress={autoPick}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: "rgba(241,199,102,0.16)",
                    borderWidth: 1,
                    borderColor: colors.gold,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 12 }}>
                    ⚡ اختيار تلقائي (15 لاعب)
                  </Text>
                </Pressable>
                <View
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 12 }}>
                    المتبقي: £{remaining.toFixed(1)}m
                  </Text>
                </View>
              </View>

              {chosen.map((p) => {
                const isCap = captainId === p.id;
                const isVice = viceId === p.id;
                const isStarter = starterIds.includes(p.id);
                const gwPts = isUpcomingGw ? 0 : gwPlayersMap[p.id]?.points ?? 0;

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
                        <Text style={{ color: POS_COLOR[p.position], fontFamily: fonts.extra, fontSize: 10 }}>
                          {POS_AR[p.position]}
                        </Text>
                        <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13 }} numberOfLines={1}>
                          {p.name}
                        </Text>
                        {isCap ? <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 11 }}>(C)</Text> : null}
                        {isVice ? <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 11 }}>(V)</Text> : null}
                      </View>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                        {p.clubName} · £{(p.priceTenths / 10).toFixed(1)}m · {isStarter ? "أساسي" : "دكة"} · الجولة: {gwPts} ن
                      </Text>
                    </View>

                    <View style={{ flexDirection: "row-reverse", gap: 6 }}>
                      <Pressable
                        onPress={() => {
                          setCaptainId(p.id);
                          if (viceId === p.id) setViceId(null);
                        }}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 5,
                          borderRadius: 8,
                          backgroundColor: isCap ? colors.gold : colors.surfaceStrong,
                        }}
                      >
                        <Text style={{ color: isCap ? colors.onAccent : colors.ink, fontFamily: fonts.extra, fontSize: 11 }}>
                          C
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          setViceId(p.id);
                          if (captainId === p.id) setCaptainId(null);
                        }}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 5,
                          borderRadius: 8,
                          backgroundColor: isVice ? colors.neon : colors.surfaceStrong,
                        }}
                      >
                        <Text style={{ color: isVice ? colors.onAccent : colors.ink, fontFamily: fonts.extra, fontSize: 11 }}>
                          V
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => togglePlayer(p)}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 5,
                          borderRadius: 8,
                          backgroundColor: colors.dangerSoft,
                        }}
                      >
                        <Ionicons name="trash-outline" size={14} color={colors.danger} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* TAB 3: TRANSFERS MARKET */}
          {!loading && tab === "transfers" && (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 13 }}>
                  المتبقي: £{remaining.toFixed(1)}m
                </Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 12 }}>
                  القائمة: {playerIds.length}/15 · خصم الانتقالات: {transferHit > 0 ? `-${transferHit}` : "0"}
                </Text>
              </View>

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
                      borderWidth: 1,
                      borderColor: posFilter === pos ? colors.neon : colors.cardBorder,
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: posFilter === pos ? colors.onAccent : colors.ink,
                        fontFamily: fonts.bold,
                        fontSize: 11,
                      }}
                    >
                      {POS_AR[pos]}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {marketList.map((p) => {
                const inSquad = playerIds.includes(p.id);
                const pts = seasonPointsMap[p.id]?.points;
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
                      <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>
                        {p.name}
                      </Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                        {POS_AR[p.position]} · {p.clubName} · £{(p.priceTenths / 10).toFixed(1)}m ·{" "}
                        {pts != null ? `الموسم: ${pts} ن` : "—"}
                      </Text>
                    </View>
                    <View
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 9,
                        backgroundColor: inSquad ? colors.dangerSoft : colors.scoreBox,
                      }}
                    >
                      <Text
                        style={{
                          color: inSquad ? colors.danger : colors.neon,
                          fontFamily: fonts.extra,
                          fontSize: 11,
                        }}
                      >
                        {inSquad ? "إزالة" : "+ ضم"}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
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
              ).map(([cid, title, desc]) => {
                const active = chip === cid;
                return (
                  <Pressable
                    key={cid}
                    onPress={() => setChip(active ? "none" : cid)}
                    style={{
                      padding: 14,
                      borderRadius: 15,
                      backgroundColor: colors.card,
                      borderWidth: 1.5,
                      borderColor: active ? colors.gold : colors.cardBorder,
                      gap: 4,
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={{ color: active ? colors.gold : colors.ink, fontFamily: fonts.extra, fontSize: 14 }}>
                        {title}
                      </Text>
                      <Text style={{ color: active ? colors.neon : colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>
                        {active ? "مفعّلة ✓" : "تفعيل"}
                      </Text>
                    </View>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>
                      {desc}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* CLICKABLE TOP SQUAD / HIGHEST POINTS IN GAMEWEEK MODAL */}
      <Modal
        visible={showTopSquadModal && Boolean(topSquad)}
        animationType="slide"
        transparent
        onRequestClose={() => setShowTopSquadModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" }}>
          <View
            style={{
              maxHeight: "90%",
              backgroundColor: colors.modalBg,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              padding: 16,
            }}
          >
            {topSquad ? (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
                <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
                      أعلى تشكيلة · الجولة {gwBoard?.selectedGw ?? 1} · خطة {topSquad.formation}
                    </Text>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 17, textAlign: "right" }}>
                      {topSquad.managerName}
                    </Text>
                  </View>

                  <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
                    <View
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 6,
                        borderRadius: radius.pill,
                        backgroundColor: "rgba(241,199,102,0.18)",
                        borderWidth: 1,
                        borderColor: colors.gold,
                      }}
                    >
                      <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 13 }}>
                        {topSquad.points} نقطة
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setShowTopSquadModal(false)}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: colors.surfaceStrong,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons name="close" size={18} color={colors.ink} />
                    </Pressable>
                  </View>
                </View>

                <MobileTacticalPitch
                  starters={topSquad.starters}
                  captainId={topSquad.captainId}
                  captainMultiplier={2}
                  getPlayerPoints={(pid) => {
                    const found = topSquad.starters.find((x: FantasyTopSquadPlayer) => x.id === pid);
                    return found ? found.gwPoints : 0;
                  }}
                  badgeLabel={`HIGHEST GW${gwBoard?.selectedGw ?? 1} · ${topSquad.formation}`}
                />

                {topSquad.bench.length > 0 ? (
                  <View
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      gap: 8,
                    }}
                  >
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 12.5, textAlign: "right" }}>
                      بدلاء أعلى تشكيلة
                    </Text>
                    {topSquad.bench.map((b) => (
                      <View
                        key={b.id}
                        style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}
                      >
                        <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>
                          {b.name} ({POS_AR[b.position]})
                        </Text>
                        <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 12 }}>
                          {b.gwPoints} ن
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {gwBoard && gwBoard.managerScores.length > 0 ? (
                  <View
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      gap: 8,
                    }}
                  >
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>
                      ترتيب المدربين في الجولة {gwBoard.selectedGw}
                    </Text>
                    {gwBoard.managerScores.slice(0, 8).map((m, i) => (
                      <View
                        key={`${m.userId}-${i}`}
                        style={{
                          flexDirection: "row-reverse",
                          justifyContent: "space-between",
                          alignItems: "center",
                          paddingVertical: 5,
                          borderTopWidth: i === 0 ? 0 : 1,
                          borderTopColor: colors.divider,
                        }}
                      >
                        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
                          <Text style={{ color: i === 0 ? colors.gold : colors.muted, fontFamily: fonts.extra, fontSize: 12 }}>
                            #{i + 1}
                          </Text>
                          <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12.5 }}>
                            {m.managerName}
                          </Text>
                        </View>
                        <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 13 }}>
                          {m.gwPoints} ن
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}
