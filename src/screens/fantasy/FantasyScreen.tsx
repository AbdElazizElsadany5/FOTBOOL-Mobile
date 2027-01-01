import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  Modal,
  Image,
  Dimensions,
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
  FANTASY_LEAGUE_LOGOS,
  mobileAdminApi,
  mobileFantasyApi,
  resolveMobileImageUri,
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
const POS_COLOR: Record<Position, string> = {
  GK: "#F5D547",
  DEF: "#38BDF8",
  MID: "#22C55E",
  FWD: "#F97316",
};

type SubPage = "home" | "points" | "pick" | "transfers" | "chips";
type Chip = "none" | "bench_boost" | "triple_captain" | "wildcard" | "free_hit";

const SCREEN_H = Dimensions.get("window").height;

// Module-level player portrait cache so scrolled/revisited players load in 0ms
const mobilePhotoCache = new Map<string, string | null>();
const mobilePhotoInFlight = new Map<string, Promise<string | null>>();

function fetchMobilePlayerPhoto(name: string): Promise<string | null> {
  const key = name.trim().toLowerCase();
  if (!key) return Promise.resolve(null);
  if (mobilePhotoCache.has(key)) return Promise.resolve(mobilePhotoCache.get(key) ?? null);
  const existing = mobilePhotoInFlight.get(key);
  if (existing) return existing;

  const p = mobileFantasyApi
    .getPlayerPhoto(name)
    .then((res) => {
      const url = resolveMobileImageUri(res?.photo || null);
      mobilePhotoCache.set(key, url);
      return url;
    })
    .catch(() => null)
    .finally(() => {
      mobilePhotoInFlight.delete(key);
    });

  mobilePhotoInFlight.set(key, p);
  return p;
}

/** Real League Crest Badge (official PNG logo with white card frame for both Dark & Light mode) */
function LeagueCrestBadge({
  id,
  size = 44,
  fallbackIcon = "⚽",
}: {
  id: string;
  size?: number;
  fallbackIcon?: string;
}) {
  const [failed, setFailed] = useState(false);
  const uri = resolveMobileImageUri(FANTASY_LEAGUE_LOGOS[id] || null);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "rgba(0,0,0,0.08)",
        alignItems: "center",
        justifyContent: "center",
        padding: Math.max(4, Math.round(size * 0.11)),
        overflow: "hidden",
      }}
    >
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={{ width: "100%", height: "100%" }}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <Text style={{ fontSize: Math.round(size * 0.48) }}>{fallbackIcon}</Text>
      )}
    </View>
  );
}

/** Real Player Portrait Avatar (instant pool photo -> lazy /api/player-photo -> club crest -> position jersey) */
function MobilePlayerPortrait({
  name,
  photo,
  clubLogo,
  position,
  size = 40,
}: {
  name: string;
  photo?: string | null;
  clubLogo?: string | null;
  position: Position;
  size?: number;
}) {
  const directUri = resolveMobileImageUri(photo || null);
  const crestUri = resolveMobileImageUri(clubLogo || null);
  const [uri, setUri] = useState<string | null>(
    directUri || mobilePhotoCache.get(name.trim().toLowerCase()) || null
  );
  const [usedFallback, setUsedFallback] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    setUsedFallback(false);
    if (directUri) {
      setUri(directUri);
      return;
    }
    const key = name.trim().toLowerCase();
    if (mobilePhotoCache.has(key)) {
      const cached = mobilePhotoCache.get(key) ?? null;
      if (cached) {
        setUri(cached);
        return;
      }
      if (crestUri) {
        setUsedFallback(true);
        setUri(crestUri);
        return;
      }
      setUri(null);
      return;
    }
    let active = true;
    void fetchMobilePlayerPhoto(name).then((found) => {
      if (!active) return;
      if (found) {
        setUri(found);
      } else if (crestUri) {
        setUsedFallback(true);
        setUri(crestUri);
      }
    });
    return () => {
      active = false;
    };
  }, [name, directUri, crestUri]);

  if (uri && !failed) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          overflow: "hidden",
          backgroundColor: usedFallback ? "#FFFFFF" : "#0D1711",
          borderWidth: 1.5,
          borderColor: POS_COLOR[position],
          padding: usedFallback ? 4 : 0,
        }}
      >
        <Image
          source={{ uri }}
          style={{ width: "100%", height: "100%" }}
          resizeMode={usedFallback ? "contain" : "cover"}
          onError={() => {
            if (!usedFallback && crestUri) {
              setUsedFallback(true);
              setUri(crestUri);
            } else {
              setFailed(true);
            }
          }}
        />
      </View>
    );
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: "rgba(10, 28, 17, 0.9)",
        borderWidth: 1.5,
        borderColor: POS_COLOR[position],
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Ionicons name="shirt" size={Math.round(size * 0.48)} color={POS_COLOR[position]} />
    </View>
  );
}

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

type PitchPlayerItem = {
  id: string;
  name: string;
  clubName: string;
  position: Position;
  photo?: string | null;
  clubLogo?: string | null;
  priceTenths?: number;
};

/** Full-Screen Stadium Tactical Pitch + Single Horizontal 4-Player Bench Rectangle underneath! */
function MobileStadiumPitch({
  mode,
  starters,
  allChosen = [],
  benchPlayers = [],
  captainId,
  viceId,
  captainMultiplier = 2,
  activeChip = "none",
  selectedSwapId = null,
  validSwapTargets,
  getPlayerPoints,
  badgeLabel,
  onSlotPlusPress,
  onPlayerPress,
  onRemovePlayer,
  fullHeight = false,
}: {
  mode: "points" | "pick" | "transfers";
  starters: PitchPlayerItem[];
  allChosen?: PitchPlayerItem[];
  benchPlayers?: PitchPlayerItem[];
  captainId?: string | null;
  viceId?: string | null;
  captainMultiplier?: 2 | 3;
  activeChip?: Chip;
  selectedSwapId?: string | null;
  validSwapTargets?: Set<string>;
  getPlayerPoints: (id: string) => number;
  badgeLabel: string;
  onSlotPlusPress?: (pos: Position) => void;
  onPlayerPress?: (p: PitchPlayerItem) => void;
  onRemovePlayer?: (id: string) => void;
  fullHeight?: boolean;
}) {
  const rows: Position[] = ["GK", "DEF", "MID", "FWD"];
  const pitchMinHeight = fullHeight ? Math.max(470, Math.round(SCREEN_H * 0.62)) : 410;

  return (
    <View style={{ gap: 10 }}>
      {/* LUSH FULL-SCREEN STADIUM PITCH */}
      <View
        style={{
          minHeight: pitchMinHeight,
          borderRadius: 20,
          overflow: "hidden",
          backgroundColor: "#0B6E3B",
          borderWidth: 1.5,
          borderColor: "rgba(57,255,136,0.5)",
          paddingVertical: 12,
          paddingHorizontal: 6,
          justifyContent: "space-between",
        }}
      >
        {/* Stadium Grass Stripes + Center Line Decoration */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            inset: 0,
            justifyContent: "space-between",
          }}
        >
          {[0, 1, 2, 3, 4, 5].map((stripe) => (
            <View
              key={stripe}
              style={{
                flex: 1,
                backgroundColor: stripe % 2 === 0 ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.03)",
              }}
            />
          ))}
        </View>
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 8,
            left: 8,
            right: 8,
            bottom: 8,
            borderWidth: 1.2,
            borderColor: "rgba(255,255,255,0.34)",
            borderRadius: 12,
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: "52%",
            left: 8,
            right: 8,
            height: 1.2,
            backgroundColor: "rgba(255,255,255,0.34)",
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: "52%",
            alignSelf: "center",
            width: 72,
            height: 72,
            marginTop: -36,
            borderRadius: 36,
            borderWidth: 1.2,
            borderColor: "rgba(255,255,255,0.34)",
          }}
        />

        {/* Top Adboard Header */}
        <View
          style={{
            flexDirection: "row-reverse",
            justifyContent: "space-between",
            alignItems: "center",
            marginHorizontal: 10,
            marginBottom: 6,
            paddingHorizontal: 12,
            paddingVertical: 5,
            borderRadius: 10,
            backgroundColor: "rgba(5, 22, 13, 0.72)",
            borderWidth: 1,
            borderColor: "rgba(57,255,136,0.35)",
          }}
        >
          <Text style={{ color: "#39FF88", fontFamily: fonts.extra, fontSize: 10.5 }}>⚽ FOTBOOL</Text>
          <Text style={{ color: "#FFFFFF", fontFamily: fonts.extra, fontSize: 10.5 }}>{badgeLabel}</Text>
        </View>

        {/* 4 Tactical Formation Rows (GK -> DEF -> MID -> FWD) */}
        <View style={{ flex: 1, justifyContent: "space-evenly", gap: 8, paddingVertical: 4 }}>
          {rows.map((pos) => {
            const linePlayers =
              mode === "transfers"
                ? allChosen.filter((p) => p.position === pos)
                : starters.filter((p) => p.position === pos);
            const emptySlots = mode === "transfers" ? Math.max(0, QUOTAS[pos] - linePlayers.length) : 0;
            const totalInRow = linePlayers.length + emptySlots;
            const cardWidth = totalInRow >= 5 ? 64 : totalInRow === 4 ? 74 : 80;

            return (
              <View
                key={pos}
                style={{
                  flexDirection: "row-reverse",
                  justifyContent: "space-evenly",
                  alignItems: "center",
                  paddingHorizontal: 2,
                }}
              >
                {linePlayers.map((p) => {
                  const isCap = captainId === p.id;
                  const isVice = !isCap && viceId === p.id;
                  const isSwapSelected = selectedSwapId === p.id;
                  const isSwapTarget = Boolean(validSwapTargets?.has(p.id));
                  const rawPts = getPlayerPoints(p.id);
                  const shownPts = isCap && mode !== "transfers" ? rawPts * captainMultiplier : rawPts;
                  const shortName = p.name.trim().split(/\s+/).slice(-1)[0] || p.name;

                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => onPlayerPress?.(p)}
                      style={{
                        width: cardWidth,
                        alignItems: "center",
                        borderRadius: 11,
                        backgroundColor: "rgba(5, 21, 13, 0.9)",
                        borderWidth: isSwapSelected || isSwapTarget ? 2 : 1,
                        borderColor: isSwapSelected
                          ? "#F5D547"
                          : isSwapTarget
                            ? "#39FF88"
                            : isCap
                              ? "#F5D547"
                              : "rgba(255,255,255,0.28)",
                        overflow: "hidden",
                        paddingTop: 6,
                      }}
                    >
                      {/* Remove × button in transfers mode */}
                      {mode === "transfers" && onRemovePlayer ? (
                        <Pressable
                          onPress={() => onRemovePlayer(p.id)}
                          hitSlop={6}
                          style={{
                            position: "absolute",
                            top: 2,
                            left: 2,
                            width: 18,
                            height: 18,
                            borderRadius: 9,
                            backgroundColor: "#EF4444",
                            alignItems: "center",
                            justifyContent: "center",
                            zIndex: 4,
                          }}
                        >
                          <Text style={{ color: "#FFFFFF", fontFamily: fonts.extra, fontSize: 11, lineHeight: 13 }}>
                            ×
                          </Text>
                        </Pressable>
                      ) : null}

                      {/* C / V Armband */}
                      {mode !== "transfers" && isCap ? (
                        <View
                          style={{
                            position: "absolute",
                            top: 2,
                            right: 2,
                            width: 17,
                            height: 17,
                            borderRadius: 9,
                            backgroundColor: "#F5D547",
                            alignItems: "center",
                            justifyContent: "center",
                            zIndex: 4,
                          }}
                        >
                          <Text style={{ color: "#09130D", fontFamily: fonts.extra, fontSize: 9 }}>
                            {captainMultiplier === 3 && mode === "points" ? "3×" : "C"}
                          </Text>
                        </View>
                      ) : mode !== "transfers" && isVice ? (
                        <View
                          style={{
                            position: "absolute",
                            top: 2,
                            right: 2,
                            width: 17,
                            height: 17,
                            borderRadius: 9,
                            backgroundColor: "#38BDF8",
                            alignItems: "center",
                            justifyContent: "center",
                            zIndex: 4,
                          }}
                        >
                          <Text style={{ color: "#06141C", fontFamily: fonts.extra, fontSize: 9 }}>V</Text>
                        </View>
                      ) : null}

                      <MobilePlayerPortrait
                        name={p.name}
                        photo={p.photo}
                        clubLogo={p.clubLogo}
                        position={p.position}
                        size={totalInRow >= 5 ? 32 : 36}
                      />

                      <Text
                        style={{
                          color: "#FFFFFF",
                          fontFamily: fonts.extra,
                          fontSize: totalInRow >= 5 ? 8.5 : 9.5,
                          paddingHorizontal: 3,
                          marginTop: 3,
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
                          fontSize: 7.5,
                          paddingHorizontal: 2,
                          marginBottom: 3,
                        }}
                        numberOfLines={1}
                      >
                        {p.clubName}
                      </Text>

                      <View
                        style={{
                          width: "100%",
                          paddingVertical: 2.5,
                          backgroundColor:
                            mode === "transfers"
                              ? "#FFFFFF"
                              : shownPts > 0
                                ? "#39FF88"
                                : "rgba(255,255,255,0.18)",
                          alignItems: "center",
                        }}
                      >
                        <Text
                          style={{
                            color:
                              mode === "transfers"
                                ? "#06110A"
                                : shownPts > 0
                                  ? "#06110A"
                                  : "#E5EFE8",
                            fontFamily: fonts.extra,
                            fontSize: 9,
                          }}
                        >
                          {mode === "transfers"
                            ? `${((p.priceTenths ?? 50) / 10).toFixed(1)}M`
                            : `${shownPts} ن`}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}

                {/* Empty (+) Position Slots in Transfers Mode -> Tap to Open Auto-Close Player Picker! */}
                {Array.from({ length: emptySlots }).map((_, idx) => (
                  <Pressable
                    key={`${pos}-empty-${idx}`}
                    onPress={() => onSlotPlusPress?.(pos)}
                    style={{
                      width: cardWidth,
                      height: 82,
                      borderRadius: 11,
                      backgroundColor: "rgba(4, 24, 13, 0.72)",
                      borderWidth: 1.4,
                      borderStyle: "dashed",
                      borderColor: "rgba(57, 255, 136, 0.75)",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 5,
                    }}
                  >
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: "rgba(57,255,136,0.2)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons name="person-add" size={14} color="#39FF88" />
                    </View>
                    <Text style={{ color: "#FFFFFF", fontFamily: fonts.extra, fontSize: 9.5 }}>{POS_AR[pos]}</Text>
                  </Pressable>
                ))}

                {mode !== "transfers" && linePlayers.length === 0 ? (
                  <View
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: "rgba(0,0,0,0.35)",
                    }}
                  >
                    <Text style={{ color: "rgba(255,255,255,0.75)", fontFamily: fonts.bold, fontSize: 10.5 }}>
                      {POS_AR[pos]}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>

      {/* SINGLE HORIZONTAL 4-PLAYER BENCH RECTANGLE (مستطيل تحت في البدلاء جمب بعض مش تحت بعض!) */}
      {(mode === "points" || mode === "pick") && benchPlayers.length > 0 ? (
        <View
          style={{
            borderRadius: 16,
            backgroundColor: colors.card,
            borderWidth: 1.5,
            borderColor: activeChip === "bench_boost" && mode === "points" ? colors.neon : colors.cardBorder,
            padding: 10,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 12 }}>
              دكة البدلاء ({benchPlayers.length})
              {activeChip === "bench_boost" && mode === "points" ? " · تعزيز الدكة ✓" : ""}
            </Text>
            {mode === "pick" ? (
              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>
                اضغط على لاعب ثم بديل للتبديل ⇄
              </Text>
            ) : null}
          </View>

          {/* 4 Bench Cards SIDE-BY-SIDE in 1 horizontal row! */}
          <View style={{ flexDirection: "row-reverse", gap: 6 }}>
            {benchPlayers.slice(0, 4).map((p, idx) => {
              const isSwapSelected = selectedSwapId === p.id;
              const isSwapTarget = Boolean(validSwapTargets?.has(p.id));
              const pts = getPlayerPoints(p.id);
              const shortName = p.name.trim().split(/\s+/).slice(-1)[0] || p.name;

              return (
                <Pressable
                  key={p.id}
                  onPress={() => onPlayerPress?.(p)}
                  style={{
                    flex: 1,
                    borderRadius: 12,
                    backgroundColor: colors.surface,
                    borderWidth: isSwapSelected || isSwapTarget ? 2 : 1,
                    borderColor: isSwapSelected
                      ? colors.gold
                      : isSwapTarget
                        ? colors.neon
                        : colors.cardBorder,
                    paddingTop: 6,
                    alignItems: "center",
                    overflow: "hidden",
                    gap: 3,
                  }}
                >
                  <Text style={{ color: colors.muted, fontFamily: fonts.extra, fontSize: 8.5 }}>
                    {p.position === "GK" ? "حارس" : `بديل #${idx + 1}`}
                  </Text>
                  <MobilePlayerPortrait
                    name={p.name}
                    photo={p.photo}
                    clubLogo={p.clubLogo}
                    position={p.position}
                    size={34}
                  />
                  <Text
                    style={{
                      color: colors.ink,
                      fontFamily: fonts.extra,
                      fontSize: 9.5,
                      paddingHorizontal: 3,
                      textAlign: "center",
                    }}
                    numberOfLines={1}
                  >
                    {shortName}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 8 }} numberOfLines={1}>
                    {POS_AR[p.position]}
                  </Text>
                  <View
                    style={{
                      width: "100%",
                      paddingVertical: 3,
                      backgroundColor: colors.scoreBox,
                      alignItems: "center",
                    }}
                  >
                    <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 9.5 }}>{pts} ن</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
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

  // Isolated Per-League State
  const [activeLeagueId, setActiveLeagueId] = useState<string | null>(null);
  const [subPage, setSubPage] = useState<SubPage>("home");
  const [selectedGw, setSelectedGw] = useState<string>("current");
  const [posFilter, setPosFilter] = useState<"ALL" | Position>("ALL");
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

  // 4) Load completely isolated league data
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
      setSelectedSwapId(null);
      setActionPlayer(null);
      setPickerOpen(false);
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

  // Legal Swap Targets in Pick Team Mode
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

  // Market list sorted: real points -> minutes -> real photo -> price!
  const marketList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pool
      .filter((p) => {
        if (posFilter !== "ALL" && p.position !== posFilter) return false;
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
        return (
          ptsB - ptsA ||
          (sb?.minutes || 0) - (sa?.minutes || 0) ||
          phB - phA ||
          b.priceTenths - a.priceTenths
        );
      })
      .slice(0, 60);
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
    void persistLocalDraft(ids, xi, cap, vice, baselineIds);
    setMsg("تم اختيار 15 لاعباً + التشكيلة الأساسية + الكابتن تلقائياً ✓");
  };

  const removePlayerById = (pid: string) => {
    const nextIds = playerIds.filter((id) => id !== pid);
    const nextStarters = starterIds.filter((id) => id !== pid);
    const nextCap = captainId === pid ? null : captainId;
    const nextVice = viceId === pid ? null : viceId;
    setPlayerIds(nextIds);
    setStarterIds(nextStarters);
    setCaptainId(nextCap);
    setViceId(nextVice);
    void persistLocalDraft(nextIds, nextStarters, nextCap, nextVice, baselineIds);
  };

  // Pick a player from the Picker Modal -> returns true to AUTO-CLOSE the picker back to the Pitch!
  const pickPlayerAndClose = (p: FantasyPoolPlayer): boolean => {
    if (playerIds.includes(p.id)) {
      removePlayerById(p.id);
      return false;
    }
    if (playerIds.length >= 15) {
      setMsg("اكتمل عدد اللاعبين (15/15)");
      return false;
    }
    const posCnt = chosen.filter((x) => x.position === p.position).length;
    if (posCnt >= QUOTAS[p.position]) {
      setMsg(`اكتمل مركز ${POS_AR[p.position]}`);
      return false;
    }
    const clubCnt = chosen.filter((x) => x.clubId === p.clubId).length;
    if (clubCnt >= 3) {
      setMsg("الحد الأقصى 3 لاعبين من نفس النادي");
      return false;
    }
    if (spent + p.priceTenths > BUDGET_TENTHS) {
      setMsg("الميزانية غير كافية");
      return false;
    }

    const nextIds = [...playerIds, p.id];
    const nextSquad = nextIds.map((id) => byId.get(id)).filter((x): x is FantasyPoolPlayer => Boolean(x));
    let nextStarters = starterIds;
    if (nextSquad.length === 15 && !isLegalFormation(nextStarters, posMap)) {
      nextStarters = buildLegalXI(nextSquad);
    } else if (nextStarters.length < 11) {
      nextStarters = [...nextStarters, p.id];
    }
    const nextCap = captainId && nextStarters.includes(captainId) ? captainId : nextStarters[nextStarters.length - 1] || p.id;
    const nextVice = viceId && nextStarters.includes(viceId) && viceId !== nextCap ? viceId : nextStarters[0] !== nextCap ? nextStarters[0] || null : null;

    setPlayerIds(nextIds);
    setStarterIds(nextStarters);
    setCaptainId(nextCap);
    setViceId(nextVice);
    void persistLocalDraft(nextIds, nextStarters, nextCap, nextVice, baselineIds);
    setMsg(`تمت إضافة ${p.name} ✓`);
    setPickerOpen(false);
    return true;
  };

  // Interactive Pick Team swap / Captain-Vice modal
  const handlePickPitchPlayerPress = (item: PitchPlayerItem) => {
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
      void persistLocalDraft(playerIds, nextXI, nextCap, nextVice, baselineIds);
      setMsg("تم التبديل بنجاح ✓");
      return;
    }

    setActionPlayer(full);
  };

  const openPickerForPosition = (pos: "ALL" | Position) => {
    setPosFilter(pos);
    setQuery("");
    setPickerOpen(true);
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
                      padding: 13,
                      borderRadius: 16,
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
                      <LeagueCrestBadge id={c.id} size={40} fallbackIcon={c.icon} />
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
  // RENDER 2: STACKED VERTICAL FANTASY HUB (WITH REAL OFFICIAL LEAGUE LOGOS!)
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
                      <View style={{ position: "relative" }}>
                        <LeagueCrestBadge id={c.id} size={52} fallbackIcon={c.icon} />
                        <View
                          style={{
                            position: "absolute",
                            top: -6,
                            right: -6,
                            paddingHorizontal: 6,
                            paddingVertical: 1,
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
                        <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 17, textAlign: "right" }}>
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
                        <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>متوسط الجولة</Text>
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
  // RENDER 3: COMPLETELY ISOLATED PER-LEAGUE PAGE
  // Home Dashboard (3-Col Scoreboard ON TOP + Dedicated Section Buttons) -> Dedicated Full-Screen Pitch Pages!
  // =========================================================================
  const topSquad = gwBoard?.highestSquad || null;

  const renderScoreboardAndGwBar = () => (
    <>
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
                  borderColor: isActive ? colors.neon : g.status === "upcoming" ? colors.gold : colors.cardBorder,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: isActive ? colors.onAccent : colors.ink, fontFamily: fonts.extra, fontSize: 11.5 }}>
                  الجولة {g.gw}
                </Text>
                <Text style={{ color: isActive ? colors.onAccent : colors.muted, fontFamily: fonts.bold, fontSize: 9.5 }}>
                  {g.status === "upcoming" ? "القادمة · 0 ن" : `${g.fixturesCount} مباراة`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* 3-Column Horizontal RTL FPL Scoreboard (Right=Average | Center=My GW Points | Left=Highest Squad Clickable!) */}
      <View style={{ flexDirection: "row-reverse", gap: 7, alignItems: "stretch" }}>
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

          <View style={{ width: "100%", marginTop: 5, paddingTop: 5, borderTopWidth: 1, borderTopColor: colors.divider, gap: 2 }}>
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
            <Text style={{ color: topSquad ? colors.gold : colors.muted, fontFamily: fonts.extra, fontSize: 9 }} numberOfLines={1}>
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
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 130, gap: 11 }} showsVerticalScrollIndicator={false}>
          {/* Isolated Top Bar */}
          <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <Pressable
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
                paddingHorizontal: 11,
                paddingVertical: 8,
                borderRadius: radius.pill,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.cardBorder,
              }}
            >
              <Ionicons name="arrow-forward" size={15} color={colors.neon} />
              <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11.5 }}>
                {subPage === "home" ? "دورياتي" : "الرئيسية"}
              </Text>
            </Pressable>

            <View style={{ flex: 1, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <LeagueCrestBadge id={activeComp.id} size={30} fallbackIcon={activeComp.icon} />
              <View>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14.5, textAlign: "right" }} numberOfLines={1}>
                  فانتازي {activeComp.name}
                </Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 9.5, textAlign: "right" }}>
                  {subPage === "home"
                    ? `الجولة ${gwBoard?.selectedGw ?? 1}`
                    : subPage === "points"
                      ? "نقاط تشكيلتي"
                      : subPage === "pick"
                        ? `إدارة التشكيلة · ${formationStr}`
                        : subPage === "transfers"
                          ? `الانتقالات · ${playerIds.length}/15`
                          : "شرائح القوة"}
                </Text>
              </View>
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
              <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 11.5 }}>
                {saving ? "..." : "حفظ"}
              </Text>
            </Pressable>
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

          {/* ===============================================================
              SUB-PAGE 0: LEAGUE HOME DASHBOARD (Scoreboard ON TOP + Action Buttons!)
             =============================================================== */}
          {!loading && subPage === "home" && (
            <View style={{ gap: 12 }}>
              {renderScoreboardAndGwBar()}

              {/* Dedicated Navigation Buttons for this League */}
              <View style={{ gap: 10 }}>
                <Pressable
                  onPress={() => setSubPage("points")}
                  style={{
                    padding: 16,
                    borderRadius: 18,
                    backgroundColor: colors.card,
                    borderWidth: 1.5,
                    borderColor: colors.neon,
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    gap: 13,
                  }}
                >
                  <View
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 14,
                      backgroundColor: colors.scoreBox,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="star" size={22} color={colors.neon} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15.5, textAlign: "right" }}>
                      نقاط تشكيلتي في الجولة
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11.5, textAlign: "right" }}>
                      ملعب النقاط والدكة الأفقية · {myGwNetPoints} نقطة
                    </Text>
                  </View>
                  <Ionicons name="chevron-back" size={20} color={colors.neon} />
                </Pressable>

                <Pressable
                  onPress={() => setSubPage("pick")}
                  style={{
                    padding: 16,
                    borderRadius: 18,
                    backgroundColor: colors.card,
                    borderWidth: 1.5,
                    borderColor: colors.cardBorder,
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    gap: 13,
                  }}
                >
                  <View
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 14,
                      backgroundColor: "rgba(56,189,248,0.16)",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="shirt" size={22} color="#38BDF8" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15.5, textAlign: "right" }}>
                      إدارة التشكيلة والدكة
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11.5, textAlign: "right" }}>
                      التبديلات مع الدكة، الكابتن (C/V) · خطة {formationStr}
                    </Text>
                  </View>
                  <Ionicons name="chevron-back" size={20} color={colors.muted} />
                </Pressable>

                <Pressable
                  onPress={() => setSubPage("transfers")}
                  style={{
                    padding: 16,
                    borderRadius: 18,
                    backgroundColor: colors.card,
                    borderWidth: 1.5,
                    borderColor: colors.gold,
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    gap: 13,
                  }}
                >
                  <View
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 14,
                      backgroundColor: "rgba(241,199,102,0.16)",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="swap-horizontal" size={22} color={colors.gold} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15.5, textAlign: "right" }}>
                      اختيار اللاعبين والانتقالات
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11.5, textAlign: "right" }}>
                      خطة الملعب الكاملة · {playerIds.length}/15 لاعب · المتبقي £{remaining.toFixed(1)}M
                    </Text>
                  </View>
                  <Ionicons name="chevron-back" size={20} color={colors.gold} />
                </Pressable>

                <Pressable
                  onPress={() => setSubPage("chips")}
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
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      backgroundColor: colors.surface,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="flash" size={20} color={colors.gold} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14.5, textAlign: "right" }}>
                      شرائح القوة (FPL Chips)
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                      {chip === "none" ? "Bench Boost · Triple Captain · Wildcard · Free Hit" : `مُفعّلة الآن: ${chip}`}
                    </Text>
                  </View>
                  <Ionicons name="chevron-back" size={18} color={colors.muted} />
                </Pressable>
              </View>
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
                <MobileStadiumPitch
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
              SUB-PAGE 2: DEDICATED PICK TEAM PITCH (1-CLICK SUBS + C/V + HORIZONTAL BENCH)
             =============================================================== */}
          {!loading && subPage === "pick" && (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <Pressable
                  onPress={autoPick}
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 11,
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
                    paddingVertical: 9,
                    borderRadius: 11,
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
                <MobileStadiumPitch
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
              Tap ANY empty (+) slot -> opens Player Picker Modal -> Pick -> Auto-Closes back to Pitch!
             =============================================================== */}
          {!loading && subPage === "transfers" && (
            <View style={{ gap: 10 }}>
              {/* Compact Budget + Actions Strip */}
              <View style={{ flexDirection: "row-reverse", gap: 6, alignItems: "center" }}>
                <View
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    paddingHorizontal: 10,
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
                    paddingHorizontal: 10,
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
                    paddingVertical: 11,
                    paddingHorizontal: 12,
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
                    void persistLocalDraft([], [], null, null, null);
                  }}
                  style={{
                    paddingVertical: 11,
                    paddingHorizontal: 10,
                    borderRadius: 12,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                  }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>مسح</Text>
                </Pressable>
              </View>

              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "center" }}>
                اضغط على أي مركز فاضي (+) على الخطة لاختيار اللاعب — وبمجرد اختياره هتتقفل تلقائي وترجع للخطة
              </Text>

              {/* FULL-SCREEN PITCH ONLY! */}
              <MobileStadiumPitch
                mode="transfers"
                starters={starters}
                allChosen={chosen}
                getPlayerPoints={(pid) => seasonPointsMap[pid]?.points ?? 0}
                badgeLabel={`TRANSFERS · ${playerIds.length}/15 SQUAD`}
                onSlotPlusPress={(pos) => openPickerForPosition(pos)}
                onPlayerPress={(item) => {
                  const full = byId.get(item.id);
                  if (full) setActionPlayer(full);
                }}
                onRemovePlayer={removePlayerById}
                fullHeight
              />

              {/* Quick Position Counter Chips (also open the picker!) */}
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
          AUTO-CLOSE PLAYER PICKER MODAL (Opens when tapping any + slot on Pitch!)
         ===================================================================== */}
      <Modal
        visible={pickerOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.78)", justifyContent: "flex-end" }}>
          <View
            style={{
              height: "88%",
              backgroundColor: colors.modalBg,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              padding: 14,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
              <View>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16, textAlign: "right" }}>
                  {posFilter === "ALL" ? `اختيار لاعب · ${activeComp.name}` : `اختيار ${POS_AR[posFilter]} (${chosen.filter((x) => x.position === posFilter).length}/${QUOTAS[posFilter]})`}
                </Text>
                <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 11.5, textAlign: "right" }}>
                  المتبقي: £{remaining.toFixed(1)}M · اضغط على اللاعب ليُضاف وتعود للخطة تلقائياً
                </Text>
              </View>
              <Pressable
                onPress={() => setPickerOpen(false)}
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

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 20 }}>
              {marketList.map((p) => {
                const inSquad = playerIds.includes(p.id);
                const pts = seasonPointsMap[p.id]?.points;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => pickPlayerAndClose(p)}
                    style={{
                      padding: 11,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: inSquad ? colors.neon : colors.cardBorder,
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <MobilePlayerPortrait
                      name={p.name}
                      photo={p.photo}
                      clubLogo={p.clubLogo}
                      position={p.position}
                      size={42}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5, textAlign: "right" }} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                        {POS_AR[p.position]} · {p.clubName} · £{(p.priceTenths / 10).toFixed(1)}M ·{" "}
                        {pts != null ? `${pts} ن` : "0 ن"}
                      </Text>
                    </View>
                    <View
                      style={{
                        paddingHorizontal: 11,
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
                        {inSquad ? "إزالة" : "+ اختيار"}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* =====================================================================
          PLAYER QUICK ACTION SHEET (Swap with Bench / Set Captain C / Set Vice V / Remove)
         ===================================================================== */}
      <Modal
        visible={Boolean(actionPlayer)}
        animationType="fade"
        transparent
        onRequestClose={() => setActionPlayer(null)}
      >
        <Pressable
          onPress={() => setActionPlayer(null)}
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", padding: 20 }}
        >
          {actionPlayer ? (
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={{
                backgroundColor: colors.modalBg,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: colors.cardBorder,
                padding: 18,
                gap: 12,
              }}
            >
              <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12 }}>
                <MobilePlayerPortrait
                  name={actionPlayer.name}
                  photo={actionPlayer.photo}
                  clubLogo={actionPlayer.clubLogo}
                  position={actionPlayer.position}
                  size={52}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16, textAlign: "right" }}>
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
                      style={{
                        paddingVertical: 12,
                        borderRadius: 12,
                        backgroundColor: colors.neon,
                        alignItems: "center",
                      }}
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
                            void persistLocalDraft(playerIds, starterIds, actionPlayer.id, viceId === actionPlayer.id ? null : viceId, baselineIds);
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
                            void persistLocalDraft(playerIds, starterIds, captainId === actionPlayer.id ? null : captainId, actionPlayer.id, baselineIds);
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
                    style={{
                      paddingVertical: 12,
                      borderRadius: 12,
                      backgroundColor: colors.neon,
                      alignItems: "center",
                    }}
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
                  style={{
                    paddingVertical: 11,
                    borderRadius: 12,
                    backgroundColor: colors.dangerSoft,
                    alignItems: "center",
                  }}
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
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.78)", justifyContent: "flex-end" }}>
          <View
            style={{
              maxHeight: "92%",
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

                <MobileStadiumPitch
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
