import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, Image, Pressable, TouchableOpacity, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import SmartCrest from "@/components/SmartCrest";
import {
  FantasyPlayerAvatar,
  getCachedPlayerPhoto,
  prefetchFantasyPhotos,
} from "@/components/fantasy/FantasyPlayerAvatar";
import { useMainNav } from "@/navigation/hooks";
import { useAppStore } from "@/store/useAppStore";
import { colors, fonts, radius } from "@/theme/tokens";
import { mobileMatchesApi, resolveLeagueIdFromName } from "@/services/api";
import type { MainStackParamList } from "@/navigation/types";

type Props = NativeStackScreenProps<MainStackParamList, "MatchDetail">;
type TabKey = "events" | "lineups" | "stats";

function normalizePlayerMatchName(raw: string): string {
  return String(raw || "")
    .replace(/\((?:o\.?g\.?|pen\.?|p)\)/gi, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\./g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function playerNameMatches(eventName: string, rosterName: string): boolean {
  const a = normalizePlayerMatchName(eventName);
  const b = normalizePlayerMatchName(rosterName);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && (b.includes(a) || a.includes(b))) return true;
  const pa = a.split(" ");
  const pb = b.split(" ");
  const la = pa[pa.length - 1];
  const lb = pb[pb.length - 1];
  if (la.length >= 3 && la === lb) {
    if (pa.length === 1 || pb[0]?.startsWith(pa[0][0])) return true;
  }
  return false;
}

function parseMinuteNum(m: unknown): number {
  const s = String(m || "0").trim();
  const plus = s.match(/^(\d+)\s*\+\s*(\d+)/);
  if (plus) return Number(plus[1]) + Number(plus[2]) * 0.01;
  const n = parseFloat(s.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function PitchPlayerAvatar({
  name,
  playerId,
  club,
  initialPhoto,
  number,
  accentColor,
  serverOrigin,
  goals = 0,
  subOutMinute = null,
  card,
}: {
  name: string;
  playerId?: string;
  club?: string;
  initialPhoto?: string | null;
  number?: string;
  accentColor: string;
  serverOrigin: string;
  goals?: number;
  subOutMinute?: string | null;
  card?: "yellow" | "red";
}) {
  const [uri, setUri] = useState<string | null>(() => {
    if (initialPhoto && /^https?:\/\//.test(initialPhoto)) return initialPhoto;
    if (initialPhoto && initialPhoto.startsWith("/")) return `${serverOrigin}${initialPhoto}`;
    return getCachedPlayerPhoto(name, playerId) ?? null;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (initialPhoto && /^https?:\/\//.test(initialPhoto)) {
      setUri(initialPhoto);
      setFailed(false);
      return;
    }
    if (initialPhoto && initialPhoto.startsWith("/")) {
      setUri(`${serverOrigin}${initialPhoto}`);
      setFailed(false);
      return;
    }
    const cached = getCachedPlayerPhoto(name, playerId);
    if (cached) {
      setUri(cached);
      setFailed(false);
      return;
    }
    if (!name && !playerId) return;
    let active = true;
    void prefetchFantasyPhotos([{ id: playerId, name, club }]).then(() => {
      if (!active) return;
      const hit = getCachedPlayerPhoto(name, playerId);
      if (hit) {
        setUri(hit);
        setFailed(false);
      }
    });
    return () => {
      active = false;
    };
  }, [name, playerId, club, initialPhoto, serverOrigin]);

  const proxiedUri =
    uri && /^https:\/\//i.test(uri) && !uri.startsWith(serverOrigin)
      ? `${serverOrigin}/api/img-proxy?url=${encodeURIComponent(uri)}`
      : uri;
  const showingPhoto = Boolean(proxiedUri && !failed);

  return (
    <View style={{ position: "relative", width: 52, height: 52, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: "#0a1610",
          borderWidth: 2,
          borderColor: accentColor,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {showingPhoto ? (
          <Image
            source={{ uri: proxiedUri! }}
            style={{ width: 44, height: 44, borderRadius: 22 }}
            resizeMode="cover"
            onError={() => setFailed(true)}
          />
        ) : (
          <Text style={{ color: "#ffffff", fontFamily: fonts.extra, fontSize: 15 }}>
            {number || name.charAt(0)}
          </Text>
        )}
      </View>

      {/* Jersey Number Badge (Bottom-Right) */}
      {showingPhoto && number ? (
        <View
          style={{
            position: "absolute",
            bottom: -1,
            right: -1,
            minWidth: 19,
            height: 19,
            paddingHorizontal: 4,
            borderRadius: 10,
            backgroundColor: accentColor,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1.5,
            borderColor: "#07110c",
          }}
        >
          <Text style={{ color: "#05070a", fontFamily: fonts.extra, fontSize: 9.5 }}>{number}</Text>
        </View>
      ) : null}

      {/* Goal Ball Badge (Top-Left) */}
      {goals > 0 ? (
        <View
          style={{
            position: "absolute",
            top: -3,
            left: -5,
            paddingHorizontal: 4,
            height: 18,
            borderRadius: 9,
            backgroundColor: "#39FF88",
            borderWidth: 1.5,
            borderColor: "#05070a",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#05070a", fontFamily: fonts.extra, fontSize: 9.5 }}>
            ⚽{goals > 1 ? `×${goals}` : ""}
          </Text>
        </View>
      ) : null}

      {/* Subbed-Out Downward Red Arrow Badge (Bottom-Left) */}
      {subOutMinute !== null ? (
        <View
          style={{
            position: "absolute",
            bottom: -2,
            left: -8,
            paddingHorizontal: 5,
            height: 17,
            borderRadius: 9,
            backgroundColor: "#EF4444",
            borderWidth: 1.5,
            borderColor: "#05070a",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ color: "#FFFFFF", fontFamily: fonts.extra, fontSize: 9 }}>
            ↓{subOutMinute ? `${subOutMinute}'` : ""}
          </Text>
        </View>
      ) : null}

      {/* Yellow / Red Card Badge (Top-Right) */}
      {card ? (
        <View
          style={{
            position: "absolute",
            top: -2,
            right: -2,
            width: 11,
            height: 14,
            borderRadius: 2.5,
            backgroundColor: card === "red" ? "#EF4444" : "#F5D547",
            borderWidth: 1.2,
            borderColor: "#05070a",
          }}
        />
      ) : null}
    </View>
  );
}

export default function MatchDetailScreen({ route }: Props) {
  const navigation = useMainNav();
  const serverOrigin = useAppStore((s) => s.serverOrigin);
  const {
    id,
    homeName,
    awayName,
    leagueName,
    homeLogo,
    awayLogo,
    homeGoals: initHomeGoals,
    awayGoals: initAwayGoals,
    state: initState,
    clockLabel: initClock,
    kickoff: initKickoff,
    venue: initVenue,
  } = route.params;

  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<TabKey>("events");
  const [homeLogoErr, setHomeLogoErr] = useState(false);
  const [awayLogoErr, setAwayLogoErr] = useState(false);

  const loadDetail = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      if (id.startsWith("goal-")) {
        const res = await mobileMatchesApi.getGoalDetail(id).catch(() => null);
        if (res?.state === "ready" && res.data?.[0]) {
          setDetail(res.data[0]);
        }
      } else if (id.startsWith("bsd-")) {
        const res = await mobileMatchesApi.getBsdDetail(id).catch(() => null);
        if (res?.state === "ready" && res.data) {
          setDetail(res.data);
        }
      } else if (id.startsWith("espn-")) {
        const m = id.match(/^espn-([a-z0-9-]+)-(\d{4,12})$/i);
        if (m) {
          const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${m[1]}/summary?event=${m[2]}`).catch(() => null);
          if (r?.ok) {
            const j = await r.json();
            const comp = j?.header?.competitions?.[0];
            const home = comp?.competitors?.find((c: any) => c.homeAway === "home");
            const away = comp?.competitors?.find((c: any) => c.homeAway === "away");
            const homeIdStr = String(home?.team?.id || "");
            const awayIdStr = String(away?.team?.id || "");
            const rawKeyEvents: any[] = Array.isArray(j?.keyEvents) ? j.keyEvents : [];
            const espnSubs: Array<{ minute: string; side: "home" | "away"; playerIn: string; playerOut: string }> = [];
            const events: any[] = [];
            const cards: any[] = [];

            for (const ev of rawKeyEvents) {
              const typeText = String(ev?.type?.text || "");
              const min = String(ev?.clock?.displayValue || "").replace(/'/g, "");
              const tid = String(ev?.team?.id || "");
              const side: "home" | "away" = tid && tid === awayIdStr ? "away" : "home";
              const teamLabel = ev?.team?.displayName || (side === "home" ? home?.team?.displayName : away?.team?.displayName) || "";
              if (/substitution/i.test(typeText)) {
                const pIn = ev?.participants?.[0]?.athlete?.displayName || "";
                const pOut = ev?.participants?.[1]?.athlete?.displayName || "";
                if (pIn || pOut) espnSubs.push({ minute: min, side, playerIn: pIn, playerOut: pOut });
              } else if ((ev?.scoringPlay || /goal|penalty/i.test(typeText)) && !/missed/i.test(typeText)) {
                const isOwn = /own goal/i.test(typeText);
                const isPen = /penalty/i.test(typeText);
                events.push({
                  minute: min,
                  type: "GOAL",
                  player: ev?.participants?.[0]?.athlete?.displayName || ev?.shortText || "",
                  side,
                  team: teamLabel,
                  detail: isOwn ? "own goal" : isPen ? "penalty" : "",
                });
              } else if (/yellow|red/i.test(typeText)) {
                cards.push({
                  minute: min,
                  card: /red/i.test(typeText) ? "red" : "yellow",
                  player: ev?.participants?.[0]?.athlete?.displayName || "",
                  side,
                });
              }
            }

            setDetail({
              home: { name: home?.team?.displayName || homeName, photo: home?.team?.logos?.[0]?.href || homeLogo },
              away: { name: away?.team?.displayName || awayName, photo: away?.team?.logos?.[0]?.href || awayLogo },
              goals: { home: home?.score != null ? Number(home.score) : initHomeGoals, away: away?.score != null ? Number(away.score) : initAwayGoals },
              venue: j?.gameInfo?.venue?.fullName || initVenue,
              events,
              cards,
              substitutions: espnSubs,
              statistics: [],
              lineups: (j?.rosters || []).map((r: any) => {
                const rTeamId = String(r?.team?.id || "");
                const rSide: "home" | "away" = rTeamId && rTeamId === awayIdStr ? "away" : "home";
                return {
                  side: rSide,
                  team: r?.team?.displayName || "",
                  formation: r?.formation || "",
                  players: (r?.roster || []).map((p: any) => ({
                    name: p?.athlete?.displayName || "",
                    number: p?.jersey || "",
                    starter: Boolean(p?.starter),
                    subbedIn: Boolean(p?.subbedIn),
                    subbedOut: Boolean(p?.subbedOut),
                  })),
                };
              }),
            });
          }
        }
      } else if (id.startsWith("fd-")) {
        // Fallback summary from unified server matches feed if available
        const res = await fetch(`${serverOrigin}/api/matches?league=all`).catch(() => null);
        if (res?.ok) {
          const j = await res.json();
          const found = (j?.matches || []).find((x: any) => x.id === id);
          if (found) setDetail(found);
        }
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, homeName, awayName, homeLogo, awayLogo, initHomeGoals, initAwayGoals, initVenue, serverOrigin]);

  useEffect(() => {
    setHomeLogoErr(false);
    setAwayLogoErr(false);
    void loadDetail(false);
  }, [loadDetail]);

  const toSafeCrestUri = (raw?: string | null): string | null => {
    if (!raw || typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const abs = trimmed.startsWith("/") ? `${serverOrigin}${trimmed}` : trimmed;
    if (!/^https?:\/\//i.test(abs)) return null;
    if (abs.includes("wikimedia.org") || abs.includes("goal-api.com") || abs.includes("sofascore")) {
      return `${serverOrigin}/api/img-proxy?url=${encodeURIComponent(abs)}`;
    }
    return abs;
  };

  const homeTitle = detail?.home?.name || detail?.home_team || homeName || "الفريق المضيف";
  const awayTitle = detail?.away?.name || detail?.away_team || awayName || "الفريق الضيف";
  const resolvedHomeLogo = toSafeCrestUri(detail?.home?.photo || detail?.home?.logo || homeLogo);
  const resolvedAwayLogo = toSafeCrestUri(detail?.away?.photo || detail?.away?.logo || awayLogo);
  const homeGoals = detail?.goals?.home ?? detail?.home_score ?? initHomeGoals ?? null;
  const awayGoals = detail?.goals?.away ?? detail?.away_score ?? initAwayGoals ?? null;
  const title = detail?.league?.name || leagueName || "تفاصيل المباراة";
  const venue = detail?.venue || initVenue || null;
  const state = detail?.state || initState || (homeGoals !== null ? "finished" : "upcoming");
  const isLive = state === "live";

  // Auto-refresh live match score, minute & events every 45 seconds
  useEffect(() => {
    if (!isLive) return;
    const timer = setInterval(() => {
      void loadDetail(false);
    }, 45_000);
    return () => clearInterval(timer);
  }, [isLive, loadDetail]);

  // Normalize nested GOAL `detail.detail` shape + flat ESPN/BSD shapes!
  const inner = detail?.detail || detail || {};

  // Batch-prefetch ALL starters & substitutes across both teams in ONE request using the unified 10,875-photo resolver!
  useEffect(() => {
    const rawLu = inner?.lineups;
    if (!rawLu) return;
    const items: Array<{ id?: string; name: string; club?: string }> = [];
    if (Array.isArray(rawLu)) {
      for (const l of rawLu) {
        const club = String(l?.team || "").trim() || undefined;
        for (const p of Array.isArray(l?.players) ? l.players : []) {
          const pName = String(p?.name || "").trim();
          if (pName && !p?.photo) items.push({ id: p?.id ? String(p.id) : undefined, name: pName, club });
        }
      }
    } else if (typeof rawLu === "object") {
      for (const [side, club] of [
        ["home", homeTitle],
        ["away", awayTitle],
      ] as const) {
        const group = rawLu[side];
        if (!group) continue;
        const list = [
          ...(group.starting || group.startXI || []),
          ...(group.substitutes || group.subs || []),
        ];
        for (const p of list) {
          const pName = String(p?.name || p?.label || p?.player?.name || "").trim();
          if (pName && !(p?.photo || p?.player?.photo)) {
            items.push({ id: p?.id ? String(p.id) : undefined, name: pName, club });
          }
        }
      }
    }
    if (items.length > 0) {
      void prefetchFantasyPhotos(items);
    }
  }, [inner?.lineups, homeTitle, awayTitle]);
  const rawEvents: any[] = Array.isArray(inner?.events) ? inner.events : [];
  const rawCards: any[] = Array.isArray(inner?.cards) ? inner.cards : [];
  const rawSubs: any[] = Array.isArray(inner?.substitutions) ? inner.substitutions : [];

  const rawLineups = inner?.lineups;
  const lineups: Array<{
    side: "home" | "away";
    team: string;
    formation?: string;
    players: Array<{ name: string; number?: string; photo?: string | null; starter?: boolean; subbedIn?: boolean; subbedOut?: boolean }>;
  }> =
    Array.isArray(rawLineups)
      ? rawLineups.map((l: any, idx: number) => ({
          side: l?.side === "away" || idx === 1 ? "away" : "home",
          team: l?.team || (idx === 1 ? awayTitle : homeTitle),
          formation: l?.formation || "",
          players: Array.isArray(l?.players) ? l.players : [],
        }))
      : rawLineups && typeof rawLineups === "object"
        ? [
            ...(rawLineups.home
              ? [
                  {
                    side: "home" as const,
                    team: homeTitle,
                    formation: detail?.formations?.home || rawLineups.home?.formation || "",
                    players: [
                      ...((rawLineups.home.starting || rawLineups.home.startXI || []).map((p: any) => ({
                        name: p.name || p.label || p.player?.name || "",
                        number: p.number ? String(p.number) : "",
                        photo: p.photo || p.player?.photo || null,
                        starter: true,
                      }))),
                      ...((rawLineups.home.substitutes || rawLineups.home.subs || []).map((p: any) => ({
                        name: p.name || p.label || p.player?.name || "",
                        number: p.number ? String(p.number) : "",
                        photo: p.photo || p.player?.photo || null,
                        starter: false,
                      }))),
                    ].filter((p) => p.name),
                  },
                ]
              : []),
            ...(rawLineups.away
              ? [
                  {
                    side: "away" as const,
                    team: awayTitle,
                    formation: detail?.formations?.away || rawLineups.away?.formation || "",
                    players: [
                      ...((rawLineups.away.starting || rawLineups.away.startXI || []).map((p: any) => ({
                        name: p.name || p.label || p.player?.name || "",
                        number: p.number ? String(p.number) : "",
                        photo: p.photo || p.player?.photo || null,
                        starter: true,
                      }))),
                      ...((rawLineups.away.substitutes || rawLineups.away.subs || []).map((p: any) => ({
                        name: p.name || p.label || p.player?.name || "",
                        number: p.number ? String(p.number) : "",
                        photo: p.photo || p.player?.photo || null,
                        starter: false,
                      }))),
                    ].filter((p) => p.name),
                  },
                ]
              : []),
          ].filter((l) => l.players.length > 0)
        : [];

  const homeRosterNames = (lineups.find((l) => l.side === "home")?.players || []).map((p) => p.name);
  const awayRosterNames = (lineups.find((l) => l.side === "away")?.players || []).map((p) => p.name);
  const homeStarterNames = (lineups.find((l) => l.side === "home")?.players || []).filter((p) => p.starter !== false).map((p) => p.name);
  const homeBenchNames = (lineups.find((l) => l.side === "home")?.players || []).filter((p) => p.starter === false).map((p) => p.name);
  const awayStarterNames = (lineups.find((l) => l.side === "away")?.players || []).filter((p) => p.starter !== false).map((p) => p.name);
  const awayBenchNames = (lineups.find((l) => l.side === "away")?.players || []).filter((p) => p.starter === false).map((p) => p.name);

  // Extract Goal Scorers with accurate home/away attribution (displayed under club crests + on pitch/bench!)
  type GoalRecord = { id: string; player: string; minute: string; side: "home" | "away"; note?: string | null; isOwnGoal: boolean };
  const goalScorers: GoalRecord[] = [];
  let prevH = 0;
  let prevA = 0;
  const sortedRawEvents = [...rawEvents].sort((a, b) => parseMinuteNum(a.minute ?? a.time) - parseMinuteNum(b.minute ?? b.time));

  for (let idx = 0; idx < sortedRawEvents.length; idx++) {
    const ev = sortedRawEvents[idx];
    const typeUpper = String(ev?.type || "").toUpperCase();
    const isGoal = typeUpper === "GOAL" || (typeUpper.includes("GOAL") && !typeUpper.includes("MISS"));
    let side: "home" | "away" | null = ev?.side === "home" || ev?.side === "away" ? ev.side : null;
    if (!side && ev?.score) {
      const m = String(ev.score).match(/(\d+)\s*[-:]\s*(\d+)/);
      if (m) {
        const h = Number(m[1]);
        const a = Number(m[2]);
        if (h > prevH && a === prevA) side = "home";
        else if (a > prevA && h === prevH) side = "away";
        prevH = h;
        prevA = a;
      }
    }
    if (!side && ev?.team) {
      const tl = String(ev.team).toLowerCase();
      if (tl === homeTitle.toLowerCase() || homeTitle.toLowerCase().includes(tl)) side = "home";
      else if (tl === awayTitle.toLowerCase() || awayTitle.toLowerCase().includes(tl)) side = "away";
    }
    if (!side && ev?.player) {
      const inH = homeRosterNames.some((rn) => playerNameMatches(String(ev.player), rn));
      const inA = awayRosterNames.some((rn) => playerNameMatches(String(ev.player), rn));
      if (inH && !inA) side = "home";
      else if (inA && !inH) side = "away";
    }
    if (isGoal && side) {
      const pName = String(ev?.player || ev?.detail || "هدف").trim();
      const detLow = `${ev?.detail || ""} ${pName}`.toLowerCase();
      const isOwnGoal = detLow.includes("o.g") || detLow.includes("own");
      const isPen = detLow.includes("pen") || detLow.includes("(p)");
      goalScorers.push({
        id: `g-${ev?.id || idx}-${ev?.minute || ev?.time || idx}`,
        player: pName.replace(/\s*\(o\.?g\.?\)/i, "").trim(),
        minute: String(ev?.minute ?? ev?.time ?? "").replace(/'/g, ""),
        side,
        note: isOwnGoal ? "عكسي" : isPen ? "ض.ج" : null,
        isOwnGoal,
      });
    }
  }

  const homeGoalScorers = goalScorers.filter((g) => g.side === "home");
  const awayGoalScorers = goalScorers.filter((g) => g.side === "away");

  // Normalize Substitutions (direction verified against Starting XI vs Bench!)
  type SubRecord = { side: "home" | "away" | null; minute: string; playerOut: string; playerIn: string };
  const resolvedSubs: SubRecord[] = rawSubs
    .map((s) => {
      const side: "home" | "away" | null = s?.side === "home" || s?.side === "away" ? s.side : s?.team === "home" ? "home" : s?.team === "away" ? "away" : null;
      let pOut = String(s?.playerOut || "").trim();
      let pIn = String(s?.playerIn || "").trim();
      if (!pOut && !pIn && typeof s?.substitution === "string") {
        const parts = s.substitution.split("|").map((x: string) => x.trim());
        pOut = parts[0] || "";
        pIn = parts[1] || "";
      }
      const starters = side === "home" ? homeStarterNames : side === "away" ? awayStarterNames : [];
      const bench = side === "home" ? homeBenchNames : side === "away" ? awayBenchNames : [];
      if (pOut && pIn && starters.length && bench.length) {
        const inIsStarter = starters.some((rn) => playerNameMatches(pIn, rn)) && !starters.some((rn) => playerNameMatches(pOut, rn));
        const outIsBench = bench.some((rn) => playerNameMatches(pOut, rn)) && !bench.some((rn) => playerNameMatches(pIn, rn));
        if (inIsStarter && outIsBench) {
          const tmp = pOut;
          pOut = pIn;
          pIn = tmp;
        }
      }
      return { side, minute: String(s?.minute ?? s?.time ?? "").replace(/'/g, ""), playerOut: pOut, playerIn: pIn };
    })
    .filter((s) => s.playerOut || s.playerIn);

  const normalizedCards: Array<{ minute: string; card: "yellow" | "red"; player: string; side: "home" | "away" | null }> = rawCards
    .map((c) => {
      const side: "home" | "away" | null =
        c?.side === "home" || c?.side === "away" ? c.side : c?.homePlayer ? "home" : c?.awayPlayer ? "away" : null;
      const player = String(c?.player || c?.homePlayer || c?.awayPlayer || "").trim();
      const card: "yellow" | "red" = String(c?.card || c?.type || "").toLowerCase().includes("red") ? "red" : "yellow";
      return { minute: String(c?.minute ?? c?.time ?? "").replace(/'/g, ""), card, player, side };
    })
    .filter((c) => c.player);

  const getPlayerMatchBadges = (playerName: string, side: "home" | "away", pFlags?: { subbedIn?: boolean; subbedOut?: boolean }) => {
    let goals = 0;
    let card: "yellow" | "red" | undefined;
    let subOutMinute: string | null = null;
    let subInMinute: string | null = null;

    for (const g of goalScorers) {
      if (g.isOwnGoal || g.side !== side) continue;
      if (playerNameMatches(g.player, playerName)) goals += 1;
    }
    for (const c of normalizedCards) {
      if (c.side && c.side !== side) continue;
      if (!playerNameMatches(c.player, playerName)) continue;
      if (c.card === "red") card = "red";
      else if (card !== "red") card = "yellow";
    }
    for (const s of resolvedSubs) {
      if (s.side && s.side !== side) continue;
      if (s.playerOut && playerNameMatches(s.playerOut, playerName)) subOutMinute = s.minute || "";
      if (s.playerIn && playerNameMatches(s.playerIn, playerName)) subInMinute = s.minute || "";
    }
    if (subOutMinute === null && pFlags?.subbedOut) subOutMinute = "";
    if (subInMinute === null && pFlags?.subbedIn) subInMinute = "";

    return { goals, card, subOutMinute, subInMinute };
  };

  const events: any[] = [
    ...rawEvents.map((ev) => ({
      minute: String(ev.minute ?? ev.time ?? "").replace(/'/g, ""),
      type: String(ev.type || "").toUpperCase() === "GOAL" ? "⚽ هدف" : ev.type || "حدث",
      player: ev.player || ev.detail || "",
      team: ev.team || (ev.side === "home" ? homeTitle : ev.side === "away" ? awayTitle : ""),
    })),
    ...normalizedCards.map((c) => ({
      minute: c.minute,
      type: c.card === "red" ? "🟥 طرد" : "🟨 إنذار",
      player: c.player,
      team: c.side === "home" ? homeTitle : c.side === "away" ? awayTitle : "",
    })),
    ...resolvedSubs.map((s) => ({
      minute: s.minute,
      type: "🔄 تبديل",
      player: s.playerIn ? `↑ ${s.playerIn}${s.playerOut ? `  ·  ↓ ${s.playerOut}` : ""}` : `↓ ${s.playerOut}`,
      team: s.side === "home" ? homeTitle : s.side === "away" ? awayTitle : "",
    })),
  ].sort((a, b) => parseMinuteNum(a.minute) - parseMinuteNum(b.minute));

  const rawStats: any[] = Array.isArray(inner?.statistics) ? inner.statistics : [];
  const stats: any[] = rawStats
    .filter((s) => !s.half || s.half === "full")
    .map((s) => ({
      label: s.label || s.type || "إحصائية",
      home: s.home ?? s.variants?.[0]?.home ?? "—",
      away: s.away ?? s.variants?.[0]?.away ?? "—",
    }));
  const kickoffLabel = initKickoff
    ? new Date(initKickoff).toLocaleString("ar-EG", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant={isLive ? "neon" : "gold"} />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title={title} />

        <ScrollView
          contentContainerStyle={{ padding: 18, paddingBottom: 64, gap: 16 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadDetail(true)} tintColor={colors.neon} />}
        >
          {/* Broadcast Scoreboard Card */}
          <LinearGradient
            colors={[colors.heroStart, colors.heroEnd]}
            style={{
              borderRadius: 22,
              padding: 20,
              borderWidth: 1,
              borderColor: isLive ? "rgba(220,38,38,0.45)" : colors.glassBorder,
              gap: 14,
            }}
          >
            <View style={{ alignItems: "center", gap: 8 }}>
              {(() => {
                const leagueSlug = detail?.league?.slug || resolveLeagueIdFromName(title);
                if (!leagueSlug) return null;
                return (
                  <Pressable
                    onPress={() => navigation.navigate("LeagueDetail", { id: leagueSlug, name: title })}
                    style={{
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 13,
                      paddingVertical: 5,
                      borderRadius: radius.pill,
                      backgroundColor: colors.scoreBox,
                      borderWidth: 1,
                      borderColor: colors.glassBorder,
                    }}
                  >
                    <Ionicons name="trophy-outline" size={13} color={colors.neon} />
                    <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 12 }}>{title}</Text>
                    <Ionicons name="chevron-back" size={13} color={colors.neon} />
                  </Pressable>
                );
              })()}
              <View
                style={{
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 4,
                  borderRadius: radius.pill,
                  backgroundColor: isLive ? colors.dangerSoft : colors.scoreBox,
                }}
              >
                <Ionicons
                  name={isLive ? "radio" : state === "finished" ? "checkmark-circle-outline" : "time-outline"}
                  size={13}
                  color={isLive ? colors.danger : colors.neon}
                />
                <Text style={{ color: isLive ? colors.danger : colors.neon, fontFamily: fonts.extra, fontSize: 11.5 }}>
                  {isLive ? `مباشر الآن ${initClock ? `${initClock}'` : ""}` : state === "finished" ? "انتهت المباراة" : "مباراة قادمة"}
                </Text>
              </View>
            </View>

            {/* Teams + Score (LTR to keep score order accurate — tapping either club opens its TeamDetail!) */}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <Pressable
                onPress={() =>
                  navigation.navigate("TeamDetail", {
                    id: homeTitle,
                    name: homeTitle,
                    logo: resolvedHomeLogo,
                    leagueName: title,
                  })
                }
                style={{ flex: 1, alignItems: "center", gap: 8 }}
              >
                <SmartCrest uri={detail?.home?.photo || detail?.home?.logo || homeLogo} name={homeTitle} size={54} circle />
                <Text numberOfLines={2} style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5, textAlign: "center" }}>
                  {homeTitle}
                </Text>
              </Pressable>

              <View
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 16,
                  backgroundColor: colors.scoreBox,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  minWidth: 92,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: isLive ? colors.danger : colors.neon, fontFamily: fonts.display, fontSize: 28 }}>
                  {homeGoals !== null && awayGoals !== null ? `${homeGoals} - ${awayGoals}` : "VS"}
                </Text>
              </View>

              <Pressable
                onPress={() =>
                  navigation.navigate("TeamDetail", {
                    id: awayTitle,
                    name: awayTitle,
                    logo: resolvedAwayLogo,
                    leagueName: title,
                  })
                }
                style={{ flex: 1, alignItems: "center", gap: 8 }}
              >
                <SmartCrest uri={detail?.away?.photo || detail?.away?.logo || awayLogo} name={awayTitle} size={54} accentColor={colors.gold} circle />
                <Text numberOfLines={2} style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5, textAlign: "center" }}>
                  {awayTitle}
                </Text>
              </Pressable>
            </View>

            {/* Goal Scorers & Minutes Under Each Club Crest (Just like Web!) */}
            {(homeGoalScorers.length > 0 || awayGoalScorers.length > 0) && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 8,
                  paddingTop: 10,
                  borderTopWidth: 1,
                  borderTopColor: colors.divider,
                }}
              >
                {/* Home Scorers (Under Home Crest) */}
                <View style={{ flex: 1, alignItems: "center", gap: 4 }}>
                  {homeGoalScorers.map((g) => (
                    <Pressable
                      key={g.id}
                      onPress={() => navigation.navigate("PlayerDetail", { id: `p-${g.player}`, name: g.player, club: homeTitle })}
                    >
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11.5, textAlign: "center" }} numberOfLines={1}>
                        {g.player}{" "}
                        <Text style={{ color: colors.neon, fontFamily: fonts.extra }}>
                          {g.minute ? `${g.minute}'` : ""}
                          {g.note ? ` (${g.note})` : ""}
                        </Text>
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {/* Center Soccer Ball Icon */}
                <View style={{ width: 28, alignItems: "center", paddingTop: 1 }}>
                  <Text style={{ fontSize: 13 }}>⚽</Text>
                </View>

                {/* Away Scorers (Under Away Crest) */}
                <View style={{ flex: 1, alignItems: "center", gap: 4 }}>
                  {awayGoalScorers.map((g) => (
                    <Pressable
                      key={g.id}
                      onPress={() => navigation.navigate("PlayerDetail", { id: `p-${g.player}`, name: g.player, club: awayTitle })}
                    >
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11.5, textAlign: "center" }} numberOfLines={1}>
                        {g.player}{" "}
                        <Text style={{ color: colors.gold, fontFamily: fonts.extra }}>
                          {g.minute ? `${g.minute}'` : ""}
                          {g.note ? ` (${g.note})` : ""}
                        </Text>
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {/* Kickoff & Venue */}
            <View style={{ flexDirection: "row-reverse", justifyContent: "center", flexWrap: "wrap", gap: 12, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.divider }}>
              {kickoffLabel && (
                <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 5 }}>
                  <Ionicons name="time-outline" size={14} color={colors.muted} />
                  <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 11.5 }}>{kickoffLabel}</Text>
                </View>
              )}
              {venue && (
                <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 5 }}>
                  <Ionicons name="location-outline" size={14} color={colors.muted} />
                  <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 11.5 }}>{venue}</Text>
                </View>
              )}
            </View>
          </LinearGradient>

          {/* Tabs */}
          <View style={{ flexDirection: "row-reverse", gap: 8 }}>
            {[
              { k: "events" as const, label: `الأحداث (${events.length})` },
              { k: "lineups" as const, label: `التشكيلة (${lineups.length})` },
              { k: "stats" as const, label: `الإحصائيات (${stats.length})` },
            ].map((t) => {
              const active = tab === t.k;
              return (
                <Pressable
                  key={t.k}
                  onPress={() => setTab(t.k)}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: active ? colors.neon : colors.card,
                    borderWidth: 1,
                    borderColor: active ? colors.neon : colors.cardBorder,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.extra, fontSize: 12 }}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {loading ? (
            <View style={{ paddingVertical: 28, alignItems: "center", gap: 8 }}>
              <ActivityIndicator size="small" color={colors.neon} />
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 12 }}>جاري مزامنة التفاصيل الحية…</Text>
            </View>
          ) : null}

          {/* Tab 1: Events */}
          {tab === "events" && (
            <GlassCard>
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right", marginBottom: 10 }}>
                أحداث ومجريات اللقاء
              </Text>
              {events.length > 0 ? (
                events.map((ev, idx) => (
                  <Pressable
                    key={idx}
                    onPress={() => {
                      if (ev.player) navigation.navigate("PlayerDetail", { id: `p-${ev.player}`, name: ev.player });
                    }}
                    style={{
                      flexDirection: "row-reverse",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingVertical: 10,
                      borderBottomWidth: idx < events.length - 1 ? 1 : 0,
                      borderBottomColor: colors.divider,
                      gap: 10,
                    }}
                  >
                    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: "rgba(57,255,136,0.12)" }}>
                      <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 11.5 }}>{ev.minute || "—"}&apos;</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13, textAlign: "right" }}>
                        {ev.player || ev.detail || ev.type || "حدث"}
                      </Text>
                      {ev.team ? (
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>{ev.team}</Text>
                      ) : null}
                    </View>
                    <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 11 }}>{ev.type || ""}</Text>
                  </Pressable>
                ))
              ) : (
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12.5, textAlign: "right", lineHeight: 22 }}>
                  لم تُسجَّل أحداث مباشرة لهذا اللقاء حتى الآن. اسحب للأسفل لتحديث البيانات.
                </Text>
              )}
            </GlassCard>
          )}

          {/* Tab 2: Tactical Formation Pitch + Bench Below */}
          {tab === "lineups" && (
            <View style={{ gap: 16 }}>
              {lineups.length > 0 ? (
                lineups.map((lu, i) => {
                  const starters = (lu.players || []).filter((p) => p.starter !== false).slice(0, 11);
                  const subs = (lu.players || []).filter((p) => p.starter === false);
                  const accentColor = i === 0 ? colors.neon : colors.gold;

                  // Parse formation string (e.g. "4-2-3-1" -> [1, 4, 2, 3, 1]) or default 4-3-3
                  const parsedLines = (() => {
                    const f = String(lu.formation || "").trim();
                    if (/^\d(?:-\d){1,4}$/.test(f)) {
                      const nums = f.split("-").map(Number);
                      if (nums.reduce((a, b) => a + b, 0) === 10) return [1, ...nums];
                    }
                    return [1, 4, 3, 3];
                  })();

                  const rows: Array<typeof starters> = [];
                  let cursor = 0;
                  for (const count of parsedLines) {
                    const slice = starters.slice(cursor, cursor + count);
                    if (slice.length > 0) rows.push(slice);
                    cursor += count;
                  }
                  if (cursor < starters.length) {
                    rows.push(starters.slice(cursor));
                  }

                  return (
                    <View key={i} style={{ gap: 12 }}>
                      {/* Team Header */}
                      <View
                        style={{
                          flexDirection: "row-reverse",
                          justifyContent: "space-between",
                          alignItems: "center",
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                          borderRadius: 14,
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: colors.cardBorder,
                        }}
                      >
                        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
                          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: accentColor }} />
                          <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15 }}>{lu.team}</Text>
                        </View>
                        <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: "rgba(57,255,136,0.14)" }}>
                          <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 12 }}>
                            {lu.formation || "4-3-3"}
                          </Text>
                        </View>
                      </View>

                      {/* Tactical Pitch */}
                      {rows.length > 0 && (
                        <LinearGradient
                          colors={["#0e3b1f", "#14532d", "#0f3f21", "#14532d", "#0c331b"]}
                          style={{
                            borderRadius: 20,
                            paddingVertical: 18,
                            paddingHorizontal: 8,
                            borderWidth: 1.5,
                            borderColor: "rgba(57,255,136,0.38)",
                            gap: 18,
                            overflow: "hidden",
                            position: "relative",
                          }}
                        >
                          {/* Subtle Pitch Markings */}
                          <View
                            pointerEvents="none"
                            style={{
                              position: "absolute",
                              top: "50%",
                              left: 12,
                              right: 12,
                              height: 1,
                              backgroundColor: "rgba(255,255,255,0.16)",
                            }}
                          />
                          <View
                            pointerEvents="none"
                            style={{
                              position: "absolute",
                              top: "50%",
                              left: "50%",
                              width: 72,
                              height: 72,
                              marginLeft: -36,
                              marginTop: -36,
                              borderRadius: 36,
                              borderWidth: 1,
                              borderColor: "rgba(255,255,255,0.16)",
                            }}
                          />

                          {rows.map((rowPlayers, rIdx) => (
                            <View
                              key={rIdx}
                              style={{
                                flexDirection: "row",
                                justifyContent: "space-around",
                                alignItems: "flex-start",
                                gap: 4,
                              }}
                            >
                              {rowPlayers.map((p, pIdx) => {
                                const shortName = (() => {
                                  const parts = p.name.trim().split(/\s+/);
                                  if (parts.length >= 2 && p.name.length > 11) {
                                    return `${parts[0][0]}. ${parts[parts.length - 1]}`;
                                  }
                                  return p.name;
                                })();
                                const badges = getPlayerMatchBadges(p.name, lu.side, p);
                                return (
                                  <Pressable
                                    key={`${rIdx}-${pIdx}`}
                                    onPress={() => navigation.navigate("PlayerDetail", { id: `p-${p.name}`, name: p.name, club: lu.team, photo: p.photo || null })}
                                    style={{ alignItems: "center", flex: 1, maxWidth: 88, gap: 5 }}
                                  >
                                    <PitchPlayerAvatar
                                      name={p.name}
                                      club={lu.team}
                                      initialPhoto={p.photo}
                                      number={p.number}
                                      accentColor={accentColor}
                                      serverOrigin={serverOrigin}
                                      goals={badges.goals}
                                      subOutMinute={badges.subOutMinute}
                                      card={badges.card}
                                    />
                                    <View
                                      style={{
                                        paddingHorizontal: 6,
                                        paddingVertical: 2,
                                        borderRadius: 6,
                                        backgroundColor: "rgba(5, 10, 7, 0.86)",
                                        borderWidth: 1,
                                        borderColor: badges.goals > 0 ? "rgba(57,255,136,0.55)" : "rgba(255,255,255,0.14)",
                                      }}
                                    >
                                      <Text numberOfLines={1} style={{ color: "#f3f6f3", fontFamily: fonts.bold, fontSize: 10.5, textAlign: "center" }}>
                                        {badges.goals > 0 ? `⚽ ${shortName}` : shortName}
                                      </Text>
                                    </View>
                                  </Pressable>
                                );
                              })}
                            </View>
                          ))}
                        </LinearGradient>
                      )}

                      {/* Substitutes Bench Below Pitch */}
                      {subs.length > 0 && (
                        <GlassCard>
                          <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 13, textAlign: "right", marginBottom: 8 }}>
                            دكة البدلاء — {lu.team} ({subs.length})
                          </Text>
                          <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 }}>
                            {subs.map((p, sIdx) => {
                              const badges = getPlayerMatchBadges(p.name, lu.side, p);
                              return (
                                <TouchableOpacity
                                  key={sIdx}
                                  activeOpacity={0.82}
                                  onPress={() =>
                                    navigation.navigate("PlayerDetail", {
                                      id: `p-${p.name}`,
                                      name: p.name,
                                      club: lu.team,
                                      photo: p.photo || null,
                                    })
                                  }
                                  style={{
                                    flexDirection: "row-reverse",
                                    alignItems: "center",
                                    gap: 6,
                                    paddingHorizontal: 10,
                                    paddingVertical: 6,
                                    borderRadius: 10,
                                    backgroundColor: badges.subInMinute !== null ? colors.scoreBox : colors.surface,
                                    borderWidth: 1,
                                    borderColor: badges.subInMinute !== null ? colors.glassBorder : colors.cardBorder,
                                  }}
                                >
                                  <FantasyPlayerAvatar
                                    name={p.name}
                                    club={lu.team}
                                    photo={p.photo || null}
                                    position="MID"
                                    size={26}
                                    ringColor={accentColor}
                                  />
                                  {p.number ? (
                                    <View style={{ paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, backgroundColor: accentColor }}>
                                      <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 10.5 }}>{p.number}</Text>
                                    </View>
                                  ) : null}
                                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>{p.name}</Text>
                                  {badges.subInMinute !== null ? (
                                    <View
                                      style={{
                                        paddingHorizontal: 6,
                                        paddingVertical: 1.5,
                                        borderRadius: 999,
                                        backgroundColor: "rgba(34,197,94,0.18)",
                                        borderWidth: 1,
                                        borderColor: "rgba(34,197,94,0.45)",
                                      }}
                                    >
                                      <Text style={{ color: "#22C55E", fontFamily: fonts.extra, fontSize: 10.5 }}>
                                        ↑{badges.subInMinute ? ` ${badges.subInMinute}'` : ""}
                                      </Text>
                                    </View>
                                  ) : null}
                                  {badges.goals > 0 ? (
                                    <View
                                      style={{
                                        paddingHorizontal: 6,
                                        paddingVertical: 1.5,
                                        borderRadius: 999,
                                        backgroundColor: colors.scoreBox,
                                        borderWidth: 1,
                                        borderColor: colors.glassBorder,
                                      }}
                                    >
                                      <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 10.5 }}>
                                        ⚽{badges.goals > 1 ? `×${badges.goals}` : ""}
                                      </Text>
                                    </View>
                                  ) : null}
                                  {badges.card ? (
                                    <View
                                      style={{
                                        width: 10,
                                        height: 13,
                                        borderRadius: 2,
                                        backgroundColor: badges.card === "red" ? "#EF4444" : "#F5D547",
                                      }}
                                    />
                                  ) : null}
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </GlassCard>
                      )}
                    </View>
                  );
                })
              ) : (
                <GlassCard>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12.5, textAlign: "right" }}>
                    التشكيلة الرسمية تُنشر عادةً قبل صافرة البداية بساعة.
                  </Text>
                </GlassCard>
              )}
            </View>
          )}

          {/* Tab 3: Stats */}
          {tab === "stats" && (
            <GlassCard>
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right", marginBottom: 10 }}>
                إحصائيات المباراة
              </Text>
              {stats.length > 0 ? (
                stats.slice(0, 14).map((s, i) => (
                  <View
                    key={i}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingVertical: 9,
                      borderBottomWidth: i < stats.length - 1 ? 1 : 0,
                      borderBottomColor: colors.divider,
                    }}
                  >
                    <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 13, minWidth: 42 }}>{String(s.home ?? "—")}</Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 12, flex: 1, textAlign: "center" }}>
                      {s.type || s.label || "إحصائية"}
                    </Text>
                    <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 13, minWidth: 42, textAlign: "right" }}>
                      {String(s.away ?? "—")}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12.5, textAlign: "right" }}>
                  لا توجد إحصائيات تفصيلية متاحة حالياً لهذه المباراة.
                </Text>
              )}
            </GlassCard>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
