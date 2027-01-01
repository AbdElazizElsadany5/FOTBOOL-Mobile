import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  FlatList,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import GlassCard from "@/components/GlassCard";
import FantasyPitchStage, { type PitchPlayerItem } from "@/components/fantasy/FantasyPitchStage";
import {
  FantasyPlayerAvatar,
  LeagueCrestBadge,
  prefetchFantasyPhotos,
} from "@/components/fantasy/FantasyPlayerAvatar";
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
const BUDGET_TENTHS = 1050;
const QUOTAS: Record<Position, number> = { GK: 2, DEF: 5, MID: 5, FWD: 3 };
const POS_AR: Record<"ALL" | Position, string> = {
  ALL: "الكل",
  GK: "حارس",
  DEF: "دفاع",
  MID: "وسط",
  FWD: "هجوم",
};

type SubPage = "home" | "points" | "pick" | "transfers" | "chips";
type Chip = "none" | "bench_boost" | "triple_captain" | "wildcard" | "free_hit";
type SortMode = "points" | "price_asc" | "price_desc" | "goals";

type CachedLeagueBundle = {
  pool: FantasyPoolPlayer[];
  gp: GoalPointsResponse | null;
  gwBoard: FantasyGameweekBoard | null;
  loadedAt: number;
};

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

function getFormationLabel(starters: Array<{ position: Position }>): string {
  const d = starters.filter((x) => x.position === "DEF").length;
  const m = starters.filter((x) => x.position === "MID").length;
  const f = starters.filter((x) => x.position === "FWD").length;
  return starters.length === 11 ? `${d}-${m}-${f}` : `${d}-${m}-${f} (${starters.length}/11)`;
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

/** Memoized 60 FPS Player Picker Row for FlatList */
const PickerPlayerRow = React.memo(function PickerPlayerRow({
  player,
  inSquad,
  pts,
  goals,
  assists,
  onPress,
}: {
  player: FantasyPoolPlayer;
  inSquad: boolean;
  pts: number | null;
  goals: number;
  assists: number;
  onPress: (p: FantasyPoolPlayer) => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => onPress(player)}
      style={{
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: inSquad ? colors.scoreBox : colors.card,
        borderWidth: 1,
        borderColor: inSquad ? colors.neon : colors.cardBorder,
        flexDirection: "row-reverse",
        alignItems: "center",
        gap: 11,
        marginBottom: 8,
      }}
    >
      <FantasyPlayerAvatar
        name={player.name}
        playerId={player.id}
        club={player.clubName}
        photo={player.photo}
        clubLogo={player.clubLogo}
        position={player.position}
        size={44}
      />

      <View style={{ flex: 1 }}>
        <Text
          style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5, textAlign: "right" }}
          numberOfLines={1}
        >
          {player.name}
        </Text>
        <Text
          style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}
          numberOfLines={1}
        >
          {POS_AR[player.position]} · {player.clubName}
          {goals > 0 || assists > 0 ? ` · ${goals}⚽ ${assists}🎯` : ""}
        </Text>
      </View>

      <View style={{ alignItems: "flex-end", gap: 3 }}>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6 }}>
          <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 12 }}>
            £{(player.priceTenths / 10).toFixed(1)}M
          </Text>
          <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 12 }}>
            {pts !== null ? `${pts} ن` : "0 ن"}
          </Text>
        </View>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 3.5,
            borderRadius: 8,
            backgroundColor: inSquad ? colors.dangerSoft : colors.neon,
          }}
        >
          <Text
            style={{
              color: inSquad ? colors.danger : colors.onAccent,
              fontFamily: fonts.extra,
              fontSize: 10.5,
            }}
          >
            {inSquad ? "إزالة" : "+ اختيار"}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
});

export default function FantasyScreen() {
  const token = useAppStore((s) => s.token);
  const user = useAppStore((s) => s.user);
  const themeMode = useAppStore((s) => s.themeMode);
  const userKey = useMemo(
    () => (user?.email || user?.id || "guest").trim().toLowerCase(),
    [user?.email, user?.id]
  );

  // Instant in-memory league data cache (eliminates repeated spinners!)
  const leagueCacheRef = useRef<Map<string, CachedLeagueBundle>>(new Map());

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

  // Isolated Per-League State
  const [activeLeagueId, setActiveLeagueId] = useState<string | null>(null);
  const [subPage, setSubPage] = useState<SubPage>("home");
  const [selectedGw, setSelectedGw] = useState<string>("current");
  const [posFilter, setPosFilter] = useState<"ALL" | Position>("ALL");
  const [clubFilter, setClubFilter] = useState<string>("all");
  const [sortMode, setSortMode] = useState<SortMode>("points");
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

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
  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);
  const [actionPlayer, setActionPlayer] = useState<FantasyPoolPlayer | null>(null);
  const [showTopSquadModal, setShowTopSquadModal] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [msg, setMsg] = useState("");

  // 1) Admin Fantasy toggle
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

  // 2) Load user's 1-3 leagues (AsyncStorage + MongoDB sync with Web)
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

  // 3) Load Hub live previews & local squad counts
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

  // 4) Load completely isolated league data (with instant cache hit when revisiting!)
  const loadIsolatedLeague = useCallback(
    async (leagueId: string, season: string) => {
      setMsg("");
      setSelectedSwapId(null);
      setActionPlayer(null);
      setPickerOpen(false);
      setQuery("");
      setPosFilter("ALL");
      setClubFilter("all");
      setSortMode("points");
      setChip("none");

      const cached = leagueCacheRef.current.get(leagueId);
      const cacheFresh = cached && Date.now() - cached.loadedAt < 5 * 60 * 1000;

      if (cacheFresh) {
        setPool(cached.pool);
        setGp(cached.gp);
        setGwBoard(cached.gwBoard);
        setLoading(false);
      } else {
        setLoading(true);
        setPool([]);
        setGp(null);
        setGwBoard(null);
      }

      setPlayerIds([]);
      setStarterIds([]);
      setBaselineIds(null);
      setCaptainId(null);
      setViceId(null);
      setHasUnsavedChanges(false);

      try {
        const [poolRes, gpRes, gwRes, remoteDraft] = await Promise.all([
          cacheFresh ? Promise.resolve({ players: cached.pool }) : mobileFantasyApi.getPool(leagueId),
          cacheFresh ? Promise.resolve(cached.gp) : mobileFantasyApi.getGoalPoints(leagueId).catch(() => null),
          mobileFantasyApi.getGameweekBoard(leagueId, "current").catch(() => cached?.gwBoard || null),
          token ? mobileFantasyApi.getDraft(leagueId, season).catch(() => null) : Promise.resolve(null),
        ]);

        const list = Array.isArray(poolRes?.players) ? poolRes.players : [];
        const validSet = new Set(list.map((p) => p.id));
        setPool(list);
        setGp(gpRes);
        setGwBoard(gwRes);
        leagueCacheRef.current.set(leagueId, {
          pool: list,
          gp: gpRes,
          gwBoard: gwRes,
          loadedAt: Date.now(),
        });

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

          // Hydrate real portraits for all unphotographed squad members in ONE batch!
          const missingItems = pIds
            .map((pid: string) => list.find((x) => x.id === pid))
            .filter((x: FantasyPoolPlayer | undefined): x is FantasyPoolPlayer => Boolean(x && !x.photo))
            .map((x: FantasyPoolPlayer) => ({ id: x.id, name: x.name, club: x.clubName }));
          if (missingItems.length > 0) void prefetchFantasyPhotos(missingItems);
        }

        // Also batch-hydrate Top Squad portraits if any lack a direct photo
        if (gwRes?.highestSquad?.starters?.length) {
          const topMissing = [...gwRes.highestSquad.starters, ...(gwRes.highestSquad.bench || [])]
            .filter((x) => !x.photo)
            .map((x) => ({ id: x.id, name: x.name, club: x.clubName }));
          if (topMissing.length > 0) void prefetchFantasyPhotos(topMissing);
        }
      } catch (err: any) {
        setMsg(err?.message || "تعذر تحميل بيانات الدوري");
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  const openLeague = (leagueId: string) => {
    const c = FANTASY_COMPS.find((x) => x.id === leagueId);
    if (!c) return;
    setActiveLeagueId(leagueId);
    setSubPage("home");
    setSelectedGw("current");
    setShowTopSquadModal(false);
    void loadIsolatedLeague(leagueId, c.season);
  };

  const switchGameweek = async (nextGw: string) => {
    if (!activeLeagueId) return;
    setSelectedGw(nextGw);
    setGwLoading(true);
    try {
      const board = await mobileFantasyApi.getGameweekBoard(activeLeagueId, nextGw);
      setGwBoard(board);
      if (board?.highestSquad?.starters?.length) {
        const missing = board.highestSquad.starters
          .filter((x) => !x.photo)
          .map((x) => ({ id: x.id, name: x.name, club: x.clubName }));
        if (missing.length > 0) void prefetchFantasyPhotos(missing);
      }
    } catch {
      setMsg("تعذر تحميل بيانات الجولة المختارة");
    } finally {
      setGwLoading(false);
    }
  };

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

  // Derived Squad, Formation & Per-GW Scoring (ALL hooks run unconditionally!)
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
  const benchPlayers = useMemo(
    () => benchIds.map((id) => byId.get(id)).filter((p): p is FantasyPoolPlayer => Boolean(p)),
    [benchIds, byId]
  );
  const posMap = useMemo(() => new Map(pool.map((p) => [p.id, p.position])), [pool]);
  const clubList = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of pool) {
      if (!m.has(p.clubId)) m.set(p.clubId, p.clubName);
    }
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [pool]);
  const spent = useMemo(() => chosen.reduce((s, p) => s + p.priceTenths, 0), [chosen]);
  const remaining = (BUDGET_TENTHS - spent) / 10;
  const formationStr = useMemo(() => getFormationLabel(starters), [starters]);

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

  const validSwapTargets = useMemo(() => {
    const targets = new Set<string>();
    if (!selectedSwapId || starterIds.length !== 11) return targets;
    const selIsStarter = starterIds.includes(selectedSwapId);
    if (selIsStarter) {
      for (const bId of benchIds) {
        const nextXI = starterIds.map((x) => (x === selectedSwapId ? bId : x));
        if (isLegalFormation(nextXI, posMap)) targets.add(bId);
      }
    } else {
      for (const sId of starterIds) {
        const nextXI = starterIds.map((x) => (x === sId ? selectedSwapId : x));
        if (isLegalFormation(nextXI, posMap)) targets.add(sId);
      }
    }
    return targets;
  }, [selectedSwapId, starterIds, benchIds, posMap]);

  const marketList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pool
      .filter((p) => {
        if (posFilter !== "ALL" && p.position !== posFilter) return false;
        if (clubFilter !== "all" && p.clubId !== clubFilter) return false;
        if (q && !`${p.name} ${p.clubName}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        const sa = seasonPointsMap[a.id];
        const sb = seasonPointsMap[b.id];
        const ptsA = typeof sa?.points === "number" ? sa.points : -999;
        const ptsB = typeof sb?.points === "number" ? sb.points : -999;
        const phA = a.photo ? 1 : 0;
        const phB = b.photo ? 1 : 0;
        if (sortMode === "price_asc") return a.priceTenths - b.priceTenths || phB - phA || ptsB - ptsA;
        if (sortMode === "price_desc") return b.priceTenths - a.priceTenths || phB - phA || ptsB - ptsA;
        if (sortMode === "goals") return (sb?.goals || 0) - (sa?.goals || 0) || phB - phA || ptsB - ptsA;
        return (
          ptsB - ptsA ||
          (sb?.minutes || 0) - (sa?.minutes || 0) ||
          phB - phA ||
          b.priceTenths - a.priceTenths
        );
      });
  }, [pool, posFilter, clubFilter, query, sortMode, seasonPointsMap]);

  // Batch-hydrate top 24 visible picker players' portraits in 1 fast call whenever Picker opens or filters change!
  useEffect(() => {
    if (!pickerOpen) return;
    const missing = marketList
      .slice(0, 24)
      .filter((p) => !p.photo)
      .map((p) => ({ id: p.id, name: p.name, club: p.clubName }));
    if (missing.length > 0) {
      void prefetchFantasyPhotos(missing);
    }
  }, [pickerOpen, marketList]);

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

  const buildLegalXI = (squad: FantasyPoolPlayer[]): string[] => {
    const gks = squad.filter((p) => p.position === "GK");
    const defs = squad.filter((p) => p.position === "DEF");
    const mids = squad.filter((p) => p.position === "MID");
    const fwds = squad.filter((p) => p.position === "FWD");
    const xi: FantasyPoolPlayer[] = [];
    if (gks[0]) xi.push(gks[0]);
    xi.push(...defs.slice(0, 3), ...mids.slice(0, 2), ...fwds.slice(0, 1));
    const rest = [...defs.slice(3), ...mids.slice(2), ...fwds.slice(1)];
    for (const r of rest) {
      if (xi.length >= 11) break;
      xi.push(r);
    }
    return xi.map((x) => x.id);
  };

  const autoPick = () => {
    const sorted = [...pool].sort((a, b) => {
      const ptsA = seasonPointsMap[a.id]?.points ?? -1;
      const ptsB = seasonPointsMap[b.id]?.points ?? -1;
      const phA = a.photo ? 1 : 0;
      const phB = b.photo ? 1 : 0;
      return ptsB - ptsA || phB - phA || a.priceTenths - b.priceTenths;
    });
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
    const xi = buildLegalXI(picked);
    const cap = xi[xi.length - 1] || xi[0] || null;
    const vice = xi[xi.length - 2] || xi[1] || null;

    setPlayerIds(ids);
    setStarterIds(xi);
    setCaptainId(cap);
    setViceId(vice);
    setHasUnsavedChanges(true);
    void persistLocalDraft(ids, xi, cap, vice, baselineIds);
    const missing = picked.filter((x) => !x.photo).map((x) => ({ id: x.id, name: x.name, club: x.clubName }));
    if (missing.length > 0) void prefetchFantasyPhotos(missing);
    setMsg("تم تكوين 15 لاعباً + التشكيلة الأساسية + الكابتن تلقائياً ✓");
  };

  const removePlayerById = useCallback(
    (pid: string) => {
      const nextIds = playerIds.filter((id) => id !== pid);
      const nextStarters = starterIds.filter((id) => id !== pid);
      const nextCap = captainId === pid ? null : captainId;
      const nextVice = viceId === pid ? null : viceId;
      setPlayerIds(nextIds);
      setStarterIds(nextStarters);
      setCaptainId(nextCap);
      setViceId(nextVice);
      setHasUnsavedChanges(true);
      void persistLocalDraft(nextIds, nextStarters, nextCap, nextVice, baselineIds);
    },
    [playerIds, starterIds, captainId, viceId, baselineIds, activeComp]
  );

  // Pick a player from the Picker Modal -> AUTO-CLOSES back to full-screen Pitch!
  const pickPlayerAndClose = useCallback(
    (p: FantasyPoolPlayer) => {
      if (playerIds.includes(p.id)) {
        removePlayerById(p.id);
        return;
      }
      if (playerIds.length >= 15) {
        setMsg("اكتمل عدد اللاعبين (15/15)");
        return;
      }
      const posCnt = chosen.filter((x) => x.position === p.position).length;
      if (posCnt >= QUOTAS[p.position]) {
        setMsg(`اكتمل مركز ${POS_AR[p.position]}`);
        return;
      }
      const clubCnt = chosen.filter((x) => x.clubId === p.clubId).length;
      if (clubCnt >= 3) {
        setMsg("الحد الأقصى 3 لاعبين من نفس النادي");
        return;
      }
      if (spent + p.priceTenths > BUDGET_TENTHS) {
        setMsg("الميزانية غير كافية");
        return;
      }

      const nextIds = [...playerIds, p.id];
      const nextSquad = nextIds.map((id) => byId.get(id)).filter((x): x is FantasyPoolPlayer => Boolean(x));
      let nextStarters = starterIds;
      if (nextSquad.length === 15 && !isLegalFormation(nextStarters, posMap)) {
        nextStarters = buildLegalXI(nextSquad);
      } else if (nextStarters.length < 11) {
        nextStarters = [...nextStarters, p.id];
      }
      const nextCap =
        captainId && nextStarters.includes(captainId)
          ? captainId
          : nextStarters[nextStarters.length - 1] || p.id;
      const nextVice =
        viceId && nextStarters.includes(viceId) && viceId !== nextCap
          ? viceId
          : nextStarters[0] !== nextCap
            ? nextStarters[0] || null
            : null;

      setPlayerIds(nextIds);
      setStarterIds(nextStarters);
      setCaptainId(nextCap);
      setViceId(nextVice);
      setHasUnsavedChanges(true);
      void persistLocalDraft(nextIds, nextStarters, nextCap, nextVice, baselineIds);
      setMsg(`تمت إضافة ${p.name} ✓`);
      setPickerOpen(false);
    },
    [playerIds, chosen, spent, byId, starterIds, posMap, captainId, viceId, baselineIds, removePlayerById]
  );

  const handlePickPitchPlayerPress = useCallback(
    (item: PitchPlayerItem) => {
      const full = byId.get(item.id);
      if (!full) return;

      if (selectedSwapId) {
        if (selectedSwapId === full.id) {
          setSelectedSwapId(null);
          setMsg("");
          return;
        }
        const firstIsStarter = starterIds.includes(selectedSwapId);
        const secondIsStarter = starterIds.includes(full.id);
        if (firstIsStarter === secondIsStarter) {
          setSelectedSwapId(full.id);
          setMsg(`اختر لاعباً من ${firstIsStarter ? "الدكة" : "الأساسيين"} للتبديل مع ${full.name}`);
          return;
        }
        const sId = firstIsStarter ? selectedSwapId : full.id;
        const bId = firstIsStarter ? full.id : selectedSwapId;
        const nextXI = starterIds.map((x) => (x === sId ? bId : x));
        if (!isLegalFormation(nextXI, posMap)) {
          setMsg("هذا التبديل يكسر شروط الخطة (1 حارس، 3+ دفاع، 2+ وسط، 1+ هجوم)");
          return;
        }
        const nextCap = captainId === sId ? bId : captainId;
        const nextVice = viceId === sId ? (nextCap === bId ? null : bId) : viceId === nextCap ? null : viceId;
        setStarterIds(nextXI);
        setCaptainId(nextCap);
        setViceId(nextVice);
        setSelectedSwapId(null);
        setHasUnsavedChanges(true);
        void persistLocalDraft(playerIds, nextXI, nextCap, nextVice, baselineIds);
        setMsg("تم التبديل بنجاح ✓");
        return;
      }

      setActionPlayer(full);
    },
    [byId, selectedSwapId, starterIds, posMap, captainId, viceId, playerIds, baselineIds]
  );

  const openPickerForPosition = useCallback((pos: "ALL" | Position) => {
    setPosFilter(pos);
    setClubFilter("all");
    setQuery("");
    setPickerOpen(true);
  }, []);

  const saveDraft = async () => {
    if (!activeComp) return;
    const nextBase = playerIds.length === 15 && !baselineIds ? [...playerIds] : baselineIds;
    await persistLocalDraft(playerIds, starterIds, captainId, viceId, nextBase);

    if (!token) {
      if (nextBase && !baselineIds) setBaselineIds(nextBase);
      setHasUnsavedChanges(false);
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
      setHasUnsavedChanges(false);
      setMsg("تم حفظ تشكيلتك في قاعدة البيانات ومزامنتها مع الموقع ✓");
      const fresh = await mobileFantasyApi.getGameweekBoard(activeComp.id, selectedGw).catch(() => null);
      if (fresh) setGwBoard(fresh);
    } catch (err: any) {
      setMsg(err?.message || "فشل حفظ التشكيلة");
    } finally {
      setSaving(false);
    }
  };

  const renderPickerItem = useCallback(
    ({ item }: { item: FantasyPoolPlayer }) => {
      const st = seasonPointsMap[item.id];
      return (
        <PickerPlayerRow
          player={item}
          inSquad={playerIds.includes(item.id)}
          pts={typeof st?.points === "number" ? st.points : null}
          goals={st?.goals ?? 0}
          assists={st?.assists ?? 0}
          onPress={pickPlayerAndClose}
        />
      );
    },
    [seasonPointsMap, playerIds, pickPlayerAndClose]
  );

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
            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, textAlign: "center", lineHeight: 22 }}>
              {fantasyGate.message}
            </Text>
          </GlassCard>
        </SafeAreaView>
      </View>
    );
  }

  if (!leaguesLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pitch, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={colors.neon} />
      </View>
    );
  }

  // =========================================================================
  // RENDER 1: MANDATORY 1–3 LEAGUES ONBOARDING / EDIT PICKER (WITH REAL LOGOS!)
  // =========================================================================
  if (myLeagues.length === 0 || editingLeagues) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pitch }}>
        <StadiumGlow variant="neon" />
        <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }} showsVerticalScrollIndicator={false}>
            <LinearGradient
              colors={themeMode === "light" ? ["#FFFFFF", "#ECFDF5"] : ["#10251A", "#09120D"]}
              style={{
                borderRadius: 22,
                padding: 18,
                borderWidth: 1.5,
                borderColor: colors.neon,
                gap: 10,
              }}
            >
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
                    فانتازي FOTBOOL · الخطوة الأولى
                  </Text>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 22, textAlign: "right" }}>
                    اختر دورياتك في الفانتازي
                  </Text>
                </View>
                <View
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 15,
                    backgroundColor: colors.scoreBox,
                    borderWidth: 1.5,
                    borderColor: colors.neon,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 19 }}>
                    {draftLeagues.length}/{MAX_LEAGUES}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 9 }}>دوريات</Text>
                </View>
              </View>
              <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12.5, textAlign: "right", lineHeight: 20 }}>
                اختر من دوري واحد على الأقل وحتى 3 دوريات كحد أقصى. لكل دوري صفحته وتشكيلته ونقاطه وجولاته المستقلة تماماً.
              </Text>
            </LinearGradient>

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
                      padding: 13,
                      borderRadius: 17,
                      backgroundColor: isPicked ? colors.scoreBox : colors.card,
                      borderWidth: 1.5,
                      borderColor: isPicked ? colors.neon : colors.cardBorder,
                      opacity: dimmed ? 0.55 : 1,
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 11, flex: 1 }}>
                      <View
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          backgroundColor: isPicked ? colors.neon : colors.surfaceStrong,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text
                          style={{
                            color: isPicked ? colors.onAccent : colors.muted,
                            fontFamily: fonts.extra,
                            fontSize: 12,
                          }}
                        >
                          {isPicked ? String(pickedIdx + 1) : "+"}
                        </Text>
                      </View>
                      <LeagueCrestBadge id={c.id} size={42} fallbackIcon={c.icon} />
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
  // RENDER 2: STACKED VERTICAL FANTASY HUB (1–3 CHOSEN LEAGUES WITH REAL LOGOS)
  // =========================================================================
  if (!activeLeagueId || !activeComp) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pitch }}>
        <StadiumGlow variant="gold" />
        <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }} showsVerticalScrollIndicator={false}>
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
                  فانتازي FOTBOOL · ({myLeagues.length}/{MAX_LEAGUES} دوريات)
                </Text>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 23, textAlign: "right" }}>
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

            <View style={{ gap: 14 }}>
              {myLeagues.map((cid, idx) => {
                const c = FANTASY_COMPS.find((x) => x.id === cid);
                if (!c) return null;
                const prev = hubPreviews[cid];
                const sqCnt = hubSquadCounts[cid] || 0;

                return (
                  <TouchableOpacity
                    key={cid}
                    activeOpacity={0.85}
                    onPress={() => openLeague(cid)}
                    style={{
                      borderRadius: 22,
                      overflow: "hidden",
                      borderWidth: 1.5,
                      borderColor: colors.cardBorder,
                    }}
                  >
                    <LinearGradient
                      colors={themeMode === "light" ? ["#FFFFFF", "#F4FAF7"] : ["#132219", "#0B120E"]}
                      style={{ padding: 16, gap: 13 }}
                    >
                      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 13 }}>
                        <View style={{ position: "relative" }}>
                          <LeagueCrestBadge id={c.id} size={54} fallbackIcon={c.icon} />
                          <View
                            style={{
                              position: "absolute",
                              top: -6,
                              right: -6,
                              paddingHorizontal: 6,
                              paddingVertical: 1.5,
                              borderRadius: 999,
                              backgroundColor: colors.neon,
                            }}
                          >
                            <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 9.5 }}>
                              #{idx + 1}
                            </Text>
                          </View>
                        </View>

                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 17.5, textAlign: "right" }}>
                            فانتازي {c.name}
                          </Text>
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

                      <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                        <View style={{ flex: 1, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.surface, alignItems: "center" }}>
                          <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>المتوسط</Text>
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16 }}>
                            {prev ? prev.averagePoints : "—"}
                          </Text>
                        </View>
                        <View style={{ flex: 1, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.surface, alignItems: "center" }}>
                          <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>أعلى تشكيلة</Text>
                          <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 16 }}>
                            {prev ? prev.highestPoints : "—"}
                          </Text>
                        </View>
                        <View style={{ flex: 1, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.surface, alignItems: "center" }}>
                          <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>تشكيلتي</Text>
                          <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 16 }}>
                            {sqCnt > 0 ? `${sqCnt}/15` : "جديدة"}
                          </Text>
                        </View>
                      </View>

                      <LinearGradient
                        colors={themeMode === "light" ? ["#059669", "#047857"] : ["#39FF88", "#10B981"]}
                        start={{ x: 0, y: 0.5 }}
                        end={{ x: 1, y: 0.5 }}
                        style={{
                          paddingVertical: 11,
                          borderRadius: 13,
                          flexDirection: "row-reverse",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 6,
                        }}
                      >
                        <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 13 }}>
                          دخول فانتازي {c.name}
                        </Text>
                        <Ionicons name="arrow-back" size={16} color={colors.onAccent} />
                      </LinearGradient>
                    </LinearGradient>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    );
  }

  // =========================================================================
  // RENDER 3: ISOLATED PER-LEAGUE EXECUTIVE MOBILE VIEW
  // =========================================================================
  const topSquad = gwBoard?.highestSquad || null;

  const renderScoreboardAndGwBar = () => (
    <>
      {gwBoard && gwBoard.gameweeks.length > 0 ? (() => {
        const gws = gwBoard.gameweeks;
        const curIdx = Math.max(0, gws.findIndex((g) => g.gw === gwBoard.selectedGw));
        const activeGw = gws[curIdx];
        const prevGw = curIdx > 0 ? gws[curIdx - 1] : null;
        const nextGw = curIdx < gws.length - 1 ? gws[curIdx + 1] : null;
        const defaultCurrentGw = gwBoard.latestPlayedGw || gwBoard.nextUpcomingGw;
        const isDefaultCurrent = activeGw.gw === defaultCurrentGw;

        return (
          <View
            style={{
              flexDirection: "row-reverse",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              borderRadius: 16,
              padding: 8,
            }}
          >
            {/* RIGHT (RTL Previous GW arrow) */}
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!prevGw}
              onPress={() => prevGw && void switchGameweek(String(prevGw.gw))}
              style={{
                flex: 1,
                flexDirection: "row-reverse",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                paddingVertical: 10,
                paddingHorizontal: 8,
                borderRadius: 12,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.cardBorder,
                opacity: prevGw ? 1 : 0.35,
              }}
            >
              <Ionicons name="chevron-forward" size={16} color={colors.neon} />
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 11 }} numberOfLines={1}>
                {prevGw ? `جولة ${prevGw.gw}` : "البداية"}
              </Text>
            </TouchableOpacity>

            {/* CENTER (Current / Active Gameweek) */}
            <View
              style={{
                minWidth: 128,
                paddingVertical: 8,
                paddingHorizontal: 14,
                borderRadius: 13,
                backgroundColor: themeMode === "light" ? "#ECFDF5" : "#143B27",
                borderWidth: 1.5,
                borderColor: activeGw.status === "upcoming" ? colors.gold : colors.neon,
                alignItems: "center",
                gap: 1,
              }}
            >
              <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 5 }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5 }}>
                  الجولة {activeGw.gw}
                </Text>
                {isDefaultCurrent ? (
                  <View
                    style={{
                      paddingHorizontal: 6,
                      paddingVertical: 1,
                      borderRadius: 999,
                      backgroundColor: colors.neon,
                    }}
                  >
                    <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 8.5 }}>
                      الحالية
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 9.5 }}>
                {activeGw.status === "upcoming" ? "القادمة · 0 ن" : `${activeGw.fixturesCount} مباراة`}
              </Text>
              {!isDefaultCurrent ? (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => void switchGameweek("current")}
                  style={{
                    marginTop: 3,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 999,
                    backgroundColor: colors.scoreBox,
                    borderWidth: 1,
                    borderColor: colors.neon,
                  }}
                >
                  <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 8.5 }}>
                    العودة للحالية ({defaultCurrentGw})
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {/* LEFT (RTL Next GW arrow) */}
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={!nextGw}
              onPress={() =>
                nextGw &&
                void switchGameweek(nextGw.status === "upcoming" ? "next" : String(nextGw.gw))
              }
              style={{
                flex: 1,
                flexDirection: "row-reverse",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                paddingVertical: 10,
                paddingHorizontal: 8,
                borderRadius: 12,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.cardBorder,
                opacity: nextGw ? 1 : 0.35,
              }}
            >
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 11 }} numberOfLines={1}>
                {nextGw ? `جولة ${nextGw.gw}` : "الأحدث"}
              </Text>
              <Ionicons name="chevron-back" size={16} color={colors.neon} />
            </TouchableOpacity>
          </View>
        );
      })() : null}

      {/* Broadcast 3-Column Horizontal RTL FPL Scoreboard (Right=Average | Center=My GW Points | Left=Highest Squad Clickable!) */}
      <View style={{ flexDirection: "row-reverse", gap: 7, alignItems: "stretch" }}>
        {/* RIGHT (يمين): Average */}
        <View
          style={{
            flex: 1,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.cardBorder,
            borderRadius: 18,
            paddingVertical: 13,
            paddingHorizontal: 6,
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
          }}
        >
          <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>المتوسط</Text>
          <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 28 }}>
            {gwLoading ? "…" : gwBoard ? gwBoard.averagePoints : 0}
          </Text>
          <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 9.5, textAlign: "center" }}>
            {isUpcomingGw ? "لم تبدأ" : "متوسط الجولة"}
          </Text>
        </View>

        {/* CENTER (في النص): My GW Points Hero Card */}
        <LinearGradient
          colors={themeMode === "light" ? ["#ECFDF5", "#D1FAE5"] : ["#143B27", "#0B1E14"]}
          style={{
            flex: 1.4,
            borderWidth: 1.5,
            borderColor: colors.neon,
            borderRadius: 20,
            paddingVertical: 12,
            paddingHorizontal: 9,
            alignItems: "center",
            justifyContent: "center",
            gap: 2,
          }}
        >
          <View
            style={{
              paddingHorizontal: 9,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: themeMode === "light" ? "#FFFFFF" : "rgba(4,16,9,0.65)",
              borderWidth: 1,
              borderColor: colors.neon,
            }}
          >
            <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 9.5 }}>
              {gwBoard ? `الجولة ${gwBoard.selectedGw}${isUpcomingGw ? " · القادمة" : ""}` : "نقاطي"}
            </Text>
          </View>
          <Text style={{ color: colors.neon, fontFamily: fonts.display, fontSize: 38, lineHeight: 42 }}>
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
        </LinearGradient>

        {/* LEFT (شمال): Highest Squad Points — CLICKABLE! */}
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={!topSquad}
          onPress={() => topSquad && setShowTopSquadModal(true)}
          style={{
            flex: 1,
            backgroundColor: colors.card,
            borderWidth: 1.5,
            borderColor: topSquad ? colors.gold : colors.cardBorder,
            borderRadius: 18,
            paddingVertical: 13,
            paddingHorizontal: 6,
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
          }}
        >
          <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>أعلى تشكيلة</Text>
          <Text style={{ color: colors.gold, fontFamily: fonts.display, fontSize: 28 }}>
            {gwLoading ? "…" : gwBoard ? gwBoard.highestPoints : 0}
          </Text>
          <View
            style={{
              paddingHorizontal: 7,
              paddingVertical: 3.5,
              borderRadius: radius.pill,
              backgroundColor: topSquad ? "rgba(241,199,102,0.2)" : colors.surface,
            }}
          >
            <Text style={{ color: topSquad ? colors.gold : colors.muted, fontFamily: fonts.extra, fontSize: 9 }} numberOfLines={1}>
              {topSquad ? "عرض التشكيلة ↗" : "لم تبدأ"}
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {isUpcomingGw ? (
        <View
          style={{
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 12,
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
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 15, paddingBottom: 128, gap: 14 }} showsVerticalScrollIndicator={false}>
          {/* Clean, Uncluttered Top Bar — Save button ONLY appears in Pick/Transfers when edits exist! */}
          <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                if (subPage !== "home") {
                  setSubPage("home");
                  setSelectedSwapId(null);
                  setPickerOpen(false);
                } else {
                  setActiveLeagueId(null);
                  setShowTopSquadModal(false);
                }
              }}
              style={{
                flexDirection: "row-reverse",
                alignItems: "center",
                gap: 5,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: radius.pill,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.cardBorder,
              }}
            >
              <Ionicons name="arrow-forward" size={15} color={colors.neon} />
              <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>
                {subPage === "home" ? "دورياتي" : "الرئيسية"}
              </Text>
            </TouchableOpacity>

            <View style={{ flex: 1, flexDirection: "row-reverse", alignItems: "center", justifyContent: "flex-start", gap: 9, minWidth: 0 }}>
              <LeagueCrestBadge id={activeComp.id} size={34} fallbackIcon={activeComp.icon} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }} numberOfLines={1}>
                  فانتازي {activeComp.name}
                </Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10.5, textAlign: "right" }} numberOfLines={1}>
                  {subPage === "home"
                    ? `موسم ${activeComp.season} · الجولة ${gwBoard?.selectedGw ?? 1}`
                    : subPage === "points"
                      ? "نقاط تشكيلتي"
                      : subPage === "pick"
                        ? `إدارة التشكيلة · ${formationStr}`
                        : subPage === "transfers"
                          ? `خطة الانتقالات · ${playerIds.length}/15`
                          : "شرائح القوة"}
                </Text>
              </View>
            </View>

            {(subPage === "pick" || subPage === "transfers") && hasUnsavedChanges ? (
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => void saveDraft()}
                disabled={saving}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: radius.pill,
                  backgroundColor: colors.neon,
                }}
              >
                <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 12 }}>
                  {saving ? "..." : "حفظ"}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {msg ? (
            <View
              style={{
                padding: 10,
                borderRadius: 11,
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

          {/* ===============================================================
              SUB-PAGE 0: EXECUTIVE LEAGUE HOME DASHBOARD (Scoreboard + 2x2 Action Grid!)
             =============================================================== */}
          {!loading && subPage === "home" && (
            <View style={{ gap: 12 }}>
              {renderScoreboardAndGwBar()}

              {/* Premium 2×2 Action Dashboard Grid */}
              <View style={{ flexDirection: "row-reverse", gap: 10 }}>
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => setSubPage("points")}
                  style={{
                    flex: 1,
                    borderRadius: 20,
                    padding: 15,
                    backgroundColor: colors.card,
                    borderWidth: 1.5,
                    borderColor: colors.neon,
                    gap: 10,
                    shadowColor: "#000",
                    shadowOpacity: 0.08,
                    shadowRadius: 8,
                    shadowOffset: { width: 0, height: 3 },
                    elevation: 2,
                  }}
                >
                  <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                    <View
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 13,
                        backgroundColor: colors.scoreBox,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons name="star" size={21} color={colors.neon} />
                    </View>
                    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.scoreBox }}>
                      <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 11 }}>{myGwNetPoints} ن</Text>
                    </View>
                  </View>
                  <View>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>
                      نقاط تشكيلتي
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right", marginTop: 2 }}>
                      ملعب النقاط والدكة
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => setSubPage("pick")}
                  style={{
                    flex: 1,
                    borderRadius: 20,
                    padding: 15,
                    backgroundColor: colors.card,
                    borderWidth: 1.5,
                    borderColor: "#38BDF8",
                    gap: 10,
                    shadowColor: "#000",
                    shadowOpacity: 0.08,
                    shadowRadius: 8,
                    shadowOffset: { width: 0, height: 3 },
                    elevation: 2,
                  }}
                >
                  <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                    <View
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 13,
                        backgroundColor: "rgba(56,189,248,0.16)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons name="shirt" size={21} color="#38BDF8" />
                    </View>
                    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.surface }}>
                      <Text style={{ color: "#0284C7", fontFamily: fonts.extra, fontSize: 10.5 }}>{formationStr}</Text>
                    </View>
                  </View>
                  <View>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>
                      إدارة التشكيلة
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right", marginTop: 2 }}>
                      التبديلات والكابتن (C/V)
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

              <View style={{ flexDirection: "row-reverse", gap: 10 }}>
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => setSubPage("transfers")}
                  style={{
                    flex: 1,
                    borderRadius: 20,
                    padding: 15,
                    backgroundColor: colors.card,
                    borderWidth: 1.5,
                    borderColor: colors.gold,
                    gap: 10,
                    shadowColor: "#000",
                    shadowOpacity: 0.08,
                    shadowRadius: 8,
                    shadowOffset: { width: 0, height: 3 },
                    elevation: 2,
                  }}
                >
                  <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                    <View
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 13,
                        backgroundColor: "rgba(241,199,102,0.18)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons name="swap-horizontal" size={21} color={colors.gold} />
                    </View>
                    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.surface }}>
                      <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 10.5 }}>{playerIds.length}/15</Text>
                    </View>
                  </View>
                  <View>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>
                      اختيار اللاعبين
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right", marginTop: 2 }}>
                      خطة كاملة · £{remaining.toFixed(1)}M
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => setSubPage("chips")}
                  style={{
                    flex: 1,
                    borderRadius: 20,
                    padding: 15,
                    backgroundColor: colors.card,
                    borderWidth: 1.5,
                    borderColor: colors.cardBorder,
                    gap: 10,
                    shadowColor: "#000",
                    shadowOpacity: 0.08,
                    shadowRadius: 8,
                    shadowOffset: { width: 0, height: 3 },
                    elevation: 2,
                  }}
                >
                  <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                    <View
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 13,
                        backgroundColor: colors.surface,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons name="flash" size={21} color={colors.gold} />
                    </View>
                    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.surface }}>
                      <Text style={{ color: chip === "none" ? colors.muted : colors.neon, fontFamily: fonts.extra, fontSize: 10 }}>
                        {chip === "none" ? "4 شرائح" : "مُفعّلة ✓"}
                      </Text>
                    </View>
                  </View>
                  <View>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>
                      شرائح القوة
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right", marginTop: 2 }}>
                      Triple C · Bench Boost
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

              {chosen.length < 15 ? (
                <GlassCard style={{ padding: 16, gap: 10, alignItems: "center" }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "center" }}>
                    تشكيلتك غير مكتملة ({chosen.length}/15)
                  </Text>
                  <View style={{ flexDirection: "row-reverse", gap: 8, width: "100%" }}>
                    <Pressable
                      onPress={() => {
                        autoPick();
                        setSubPage("pick");
                      }}
                      style={{ flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: colors.neon, alignItems: "center" }}
                    >
                      <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 12 }}>
                        ⚡ اختيار تلقائي (15)
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setSubPage("transfers")}
                      style={{ flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center" }}
                    >
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>اختيار من الخطة</Text>
                    </Pressable>
                  </View>
                </GlassCard>
              ) : null}
            </View>
          )}

          {/* ===============================================================
              SUB-PAGE 1: DEDICATED POINTS PITCH + HORIZONTAL BENCH
             =============================================================== */}
          {!loading && subPage === "points" && (
            <View style={{ gap: 11 }}>
              {renderScoreboardAndGwBar()}
              {chosen.length === 0 ? (
                <GlassCard style={{ padding: 20, gap: 10, alignItems: "center" }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16, textAlign: "center" }}>
                    لم تختر تشكيلتك بعد في {activeComp.name}
                  </Text>
                  <View style={{ flexDirection: "row-reverse", gap: 8, width: "100%" }}>
                    <Pressable
                      onPress={autoPick}
                      style={{ flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: colors.neon, alignItems: "center" }}
                    >
                      <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 12 }}>⚡ اختيار تلقائي (15)</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setSubPage("transfers")}
                      style={{ flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center" }}
                    >
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>اختيار من الخطة</Text>
                    </Pressable>
                  </View>
                </GlassCard>
              ) : (
                <FantasyPitchStage
                  mode="points"
                  starters={finalLineupPlayers}
                  benchPlayers={finalBenchPlayers}
                  captainId={gwCalc.effectiveCaptainId || captainId}
                  viceId={viceId}
                  captainMultiplier={chip === "triple_captain" ? 3 : 2}
                  activeChip={chip}
                  getPlayerPoints={(pid) => (isUpcomingGw ? 0 : gwPlayersMap[pid]?.points ?? 0)}
                  badgeLabel={`GW ${gwBoard?.selectedGw ?? 1} · ${myGwNetPoints} PTS`}
                  fullHeight
                />
              )}
            </View>
          )}

          {/* ===============================================================
              SUB-PAGE 2: DEDICATED PICK TEAM PITCH + HORIZONTAL BENCH
             =============================================================== */}
          {!loading && subPage === "pick" && (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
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
                  <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 11.5 }}>⚡ اختيار تلقائي (15)</Text>
                </Pressable>
                <Pressable
                  onPress={() => setSubPage("transfers")}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11.5 }}>الانتقالات ({playerIds.length}/15)</Text>
                </Pressable>
              </View>

              {chosen.length === 0 ? (
                <GlassCard style={{ padding: 20, gap: 10, alignItems: "center" }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "center" }}>
                    ابدأ باختيار 15 لاعباً من صفحة الانتقالات أو بالاختيار التلقائي
                  </Text>
                </GlassCard>
              ) : (
                <FantasyPitchStage
                  mode="pick"
                  starters={starters}
                  benchPlayers={benchPlayers}
                  captainId={captainId}
                  viceId={viceId}
                  captainMultiplier={chip === "triple_captain" ? 3 : 2}
                  activeChip={chip}
                  selectedSwapId={selectedSwapId}
                  validSwapTargets={validSwapTargets}
                  getPlayerPoints={(pid) => (isUpcomingGw ? 0 : gwPlayersMap[pid]?.points ?? 0)}
                  badgeLabel={`PICK TEAM · ${formationStr}`}
                  onPlayerPress={handlePickPitchPlayerPress}
                  fullHeight
                />
              )}
            </View>
          )}

          {/* ===============================================================
              SUB-PAGE 3: FULL-SCREEN PITCH-ONLY TRANSFERS!
              Tap ANY (+) slot -> opens 60FPS Picker Modal -> Pick -> Auto-Closes back to Pitch!
             =============================================================== */}
          {!loading && subPage === "transfers" && (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: "row-reverse", gap: 6, alignItems: "center" }}>
                <View
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    borderRadius: 12,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 9.5 }}>المتبقي</Text>
                  <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 15 }}>£{remaining.toFixed(1)}M</Text>
                </View>
                <View
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    borderRadius: 12,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 9.5 }}>القائمة</Text>
                  <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 15 }}>{playerIds.length}/15</Text>
                </View>
                <Pressable
                  onPress={autoPick}
                  style={{
                    paddingVertical: 12,
                    paddingHorizontal: 13,
                    borderRadius: 12,
                    backgroundColor: colors.neon,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 11.5 }}>⚡ تلقائي</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setPlayerIds([]);
                    setStarterIds([]);
                    setCaptainId(null);
                    setViceId(null);
                    setHasUnsavedChanges(true);
                    void persistLocalDraft([], [], null, null, null);
                  }}
                  style={{
                    paddingVertical: 12,
                    paddingHorizontal: 11,
                    borderRadius: 12,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                  }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>مسح</Text>
                </Pressable>
              </View>

              {/* FULL-SCREEN PITCH ONLY! */}
              <FantasyPitchStage
                mode="transfers"
                starters={starters}
                allChosen={chosen}
                getPlayerPoints={(pid) => seasonPointsMap[pid]?.points ?? 0}
                badgeLabel={`TRANSFERS · ${playerIds.length}/15`}
                onSlotPlusPress={openPickerForPosition}
                onPlayerPress={(item) => {
                  const full = byId.get(item.id);
                  if (full) setActionPlayer(full);
                }}
                onRemovePlayer={removePlayerById}
                fullHeight
              />

              {/* Quick Position Bar (tapping any opens Picker filtered to that position!) */}
              <View style={{ flexDirection: "row-reverse", gap: 6 }}>
                {(["GK", "DEF", "MID", "FWD"] as Position[]).map((pos) => {
                  const cnt = chosen.filter((p) => p.position === pos).length;
                  return (
                    <Pressable
                      key={pos}
                      onPress={() => openPickerForPosition(pos)}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 11,
                        backgroundColor: cnt >= QUOTAS[pos] ? colors.scoreBox : colors.card,
                        borderWidth: 1,
                        borderColor: cnt >= QUOTAS[pos] ? colors.neon : colors.cardBorder,
                        alignItems: "center",
                      }}
                    >
                      <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>+ {POS_AR[pos]}</Text>
                      <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 12 }}>
                        {cnt}/{QUOTAS[pos]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {/* ===============================================================
              SUB-PAGE 4: FPL CHIPS
             =============================================================== */}
          {!loading && subPage === "chips" && (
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
                      padding: 15,
                      borderRadius: 16,
                      backgroundColor: colors.card,
                      borderWidth: 1.5,
                      borderColor: active ? colors.gold : colors.cardBorder,
                      gap: 5,
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={{ color: active ? colors.gold : colors.ink, fontFamily: fonts.extra, fontSize: 14 }}>
                        {title}
                      </Text>
                      <Text style={{ color: active ? colors.neon : colors.muted, fontFamily: fonts.bold, fontSize: 11.5 }}>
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

      {/* =====================================================================
          60 FPS VIRTUALIZED AUTO-CLOSE PLAYER PICKER MODAL
         ===================================================================== */}
      <Modal visible={pickerOpen} animationType="slide" transparent onRequestClose={() => setPickerOpen(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.8)", justifyContent: "flex-end" }}>
          <View
            style={{
              height: "90%",
              backgroundColor: colors.modalBg,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              padding: 14,
              gap: 9,
            }}
          >
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
              <View>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16, textAlign: "right" }}>
                  {posFilter === "ALL"
                    ? `اختيار لاعب · ${activeComp.name}`
                    : `اختيار ${POS_AR[posFilter]} (${chosen.filter((x) => x.position === posFilter).length}/${QUOTAS[posFilter]})`}
                </Text>
                <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 11.5, textAlign: "right" }}>
                  المتبقي: £{remaining.toFixed(1)}M · ({marketList.length} لاعب)
                </Text>
              </View>
              <Pressable
                onPress={() => setPickerOpen(false)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: colors.surfaceStrong,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="close" size={19} color={colors.ink} />
              </Pressable>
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

            {/* Position Filter Row */}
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

            {/* Sort Pills + Club Horizontal Strip */}
            <View style={{ flexDirection: "row-reverse", gap: 6 }}>
              {(
                [
                  ["points", "الأعلى نقاطاً"],
                  ["price_asc", "الأقل سعراً"],
                  ["price_desc", "الأعلى سعراً"],
                  ["goals", "الهدافون"],
                ] as const
              ).map(([sm, lbl]) => (
                <Pressable
                  key={sm}
                  onPress={() => setSortMode(sm)}
                  style={{
                    flex: 1,
                    paddingVertical: 6,
                    borderRadius: 8,
                    backgroundColor: sortMode === sm ? colors.scoreBox : colors.surface,
                    borderWidth: 1,
                    borderColor: sortMode === sm ? colors.neon : colors.cardBorder,
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: sortMode === sm ? colors.neon : colors.muted,
                      fontFamily: fonts.bold,
                      fontSize: 10,
                    }}
                    numberOfLines={1}
                  >
                    {lbl}
                  </Text>
                </Pressable>
              ))}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ maxHeight: 34 }}
              contentContainerStyle={{ gap: 6, flexDirection: "row-reverse", alignItems: "center" }}
            >
              <Pressable
                onPress={() => setClubFilter("all")}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: clubFilter === "all" ? colors.neon : colors.card,
                  borderWidth: 1,
                  borderColor: clubFilter === "all" ? colors.neon : colors.cardBorder,
                }}
              >
                <Text style={{ color: clubFilter === "all" ? colors.onAccent : colors.ink, fontFamily: fonts.bold, fontSize: 10.5 }}>
                  كل الأندية
                </Text>
              </Pressable>
              {clubList.map(([cid, cname]) => (
                <Pressable
                  key={cid}
                  onPress={() => setClubFilter(cid)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: clubFilter === cid ? colors.neon : colors.card,
                    borderWidth: 1,
                    borderColor: clubFilter === cid ? colors.neon : colors.cardBorder,
                  }}
                >
                  <Text style={{ color: clubFilter === cid ? colors.onAccent : colors.ink, fontFamily: fonts.bold, fontSize: 10.5 }}>
                    {cname}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* 60 FPS Virtualized FlatList */}
            <FlatList
              data={marketList}
              keyExtractor={(item) => item.id}
              renderItem={renderPickerItem}
              initialNumToRender={12}
              maxToRenderPerBatch={10}
              windowSize={5}
              removeClippedSubviews
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 24 }}
              ListEmptyComponent={
                <Text style={{ color: colors.muted, fontFamily: fonts.bold, textAlign: "center", paddingVertical: 28 }}>
                  لا توجد نتائج مطابقة للبحث الحالي
                </Text>
              }
            />
          </View>
        </View>
      </Modal>

      {/* =====================================================================
          PLAYER QUICK ACTION SHEET (Swap with Bench / Captain C / Vice V / Replace / Remove)
         ===================================================================== */}
      <Modal visible={Boolean(actionPlayer)} animationType="fade" transparent onRequestClose={() => setActionPlayer(null)}>
        <Pressable
          onPress={() => setActionPlayer(null)}
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "center", padding: 20 }}
        >
          {actionPlayer ? (
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={{
                backgroundColor: colors.modalBg,
                borderRadius: 22,
                borderWidth: 1.5,
                borderColor: colors.cardBorder,
                padding: 18,
                gap: 14,
              }}
            >
              <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12 }}>
                <FantasyPlayerAvatar
                  name={actionPlayer.name}
                  playerId={actionPlayer.id}
                  club={actionPlayer.clubName}
                  photo={actionPlayer.photo}
                  clubLogo={actionPlayer.clubLogo}
                  position={actionPlayer.position}
                  size={56}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16.5, textAlign: "right" }}>
                    {actionPlayer.name}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>
                    {POS_AR[actionPlayer.position]} · {actionPlayer.clubName} · £{(actionPlayer.priceTenths / 10).toFixed(1)}M
                  </Text>
                </View>
              </View>

              <View style={{ gap: 8 }}>
                {subPage === "pick" ? (
                  <>
                    <Pressable
                      onPress={() => {
                        setSelectedSwapId(actionPlayer.id);
                        setActionPlayer(null);
                        setMsg(`اختر لاعباً مظلّلاً بالأخضر لتبديله مع ${actionPlayer.name}`);
                      }}
                      style={{ paddingVertical: 12, borderRadius: 12, backgroundColor: colors.neon, alignItems: "center" }}
                    >
                      <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 13 }}>
                        ⇄ تبديل مع {starterIds.includes(actionPlayer.id) ? "الدكة" : "الأساسيين"}
                      </Text>
                    </Pressable>

                    {starterIds.includes(actionPlayer.id) ? (
                      <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                        <Pressable
                          onPress={() => {
                            setCaptainId(actionPlayer.id);
                            if (viceId === actionPlayer.id) setViceId(null);
                            setHasUnsavedChanges(true);
                            void persistLocalDraft(
                              playerIds,
                              starterIds,
                              actionPlayer.id,
                              viceId === actionPlayer.id ? null : viceId,
                              baselineIds
                            );
                            setActionPlayer(null);
                          }}
                          style={{
                            flex: 1,
                            paddingVertical: 11,
                            borderRadius: 12,
                            backgroundColor: "rgba(241,199,102,0.2)",
                            borderWidth: 1,
                            borderColor: colors.gold,
                            alignItems: "center",
                          }}
                        >
                          <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 12.5 }}>تعيين كابتن (C)</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setViceId(actionPlayer.id);
                            if (captainId === actionPlayer.id) setCaptainId(null);
                            setHasUnsavedChanges(true);
                            void persistLocalDraft(
                              playerIds,
                              starterIds,
                              captainId === actionPlayer.id ? null : captainId,
                              actionPlayer.id,
                              baselineIds
                            );
                            setActionPlayer(null);
                          }}
                          style={{
                            flex: 1,
                            paddingVertical: 11,
                            borderRadius: 12,
                            backgroundColor: "rgba(56,189,248,0.18)",
                            borderWidth: 1,
                            borderColor: "#38BDF8",
                            alignItems: "center",
                          }}
                        >
                          <Text style={{ color: "#38BDF8", fontFamily: fonts.extra, fontSize: 12.5 }}>نائب كابتن (V)</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </>
                ) : (
                  <Pressable
                    onPress={() => {
                      const pos = actionPlayer.position;
                      removePlayerById(actionPlayer.id);
                      setActionPlayer(null);
                      openPickerForPosition(pos);
                    }}
                    style={{ paddingVertical: 12, borderRadius: 12, backgroundColor: colors.neon, alignItems: "center" }}
                  >
                    <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 13 }}>
                      ⇄ استبدال بلاعب آخر ({POS_AR[actionPlayer.position]})
                    </Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={() => {
                    removePlayerById(actionPlayer.id);
                    setActionPlayer(null);
                  }}
                  style={{ paddingVertical: 11, borderRadius: 12, backgroundColor: colors.dangerSoft, alignItems: "center" }}
                >
                  <Text style={{ color: colors.danger, fontFamily: fonts.extra, fontSize: 12.5 }}>إزالة من التشكيلة</Text>
                </Pressable>
              </View>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>

      {/* =====================================================================
          CLICKABLE TOP SQUAD / HIGHEST POINTS IN GAMEWEEK MODAL
         ===================================================================== */}
      <Modal
        visible={showTopSquadModal && Boolean(topSquad)}
        animationType="slide"
        transparent
        onRequestClose={() => setShowTopSquadModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.8)", justifyContent: "flex-end" }}>
          <View
            style={{
              maxHeight: "93%",
              backgroundColor: colors.modalBg,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              padding: 14,
            }}
          >
            {topSquad ? (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
                <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
                      أعلى تشكيلة · الجولة {gwBoard?.selectedGw ?? 1} · خطة {topSquad.formation}
                    </Text>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16.5, textAlign: "right" }}>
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

                <FantasyPitchStage
                  mode="points"
                  starters={topSquad.starters}
                  benchPlayers={topSquad.bench}
                  captainId={topSquad.captainId}
                  captainMultiplier={2}
                  getPlayerPoints={(pid) => {
                    const found = [...topSquad.starters, ...topSquad.bench].find(
                      (x: FantasyTopSquadPlayer) => x.id === pid
                    );
                    return found ? found.gwPoints : 0;
                  }}
                  badgeLabel={`HIGHEST GW${gwBoard?.selectedGw ?? 1} · ${topSquad.formation}`}
                />

                {gwBoard && gwBoard.managerScores.length > 0 ? (
                  <View
                    style={{
                      padding: 12,
                      borderRadius: 15,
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
