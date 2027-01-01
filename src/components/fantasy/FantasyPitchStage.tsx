import React, { useMemo } from "react";
import { View, Text, Pressable, TouchableOpacity, Dimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Rect, Line, Circle, Path } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts } from "@/theme/tokens";
import { FantasyPlayerAvatar, POS_COLOR } from "./FantasyPlayerAvatar";
import type { Position } from "@/services/api";

const QUOTAS: Record<Position, number> = { GK: 2, DEF: 5, MID: 5, FWD: 3 };
const POS_AR: Record<Position, string> = { GK: "حارس", DEF: "دفاع", MID: "وسط", FWD: "هجوم" };

export type PitchPlayerItem = {
  id: string;
  name: string;
  clubName: string;
  position: Position;
  photo?: string | null;
  clubLogo?: string | null;
  priceTenths?: number;
};

type Chip = "none" | "bench_boost" | "triple_captain" | "wildcard" | "free_hit";

type Props = {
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
};

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");

/** Broadcast-Quality SVG Stadium Pitch + Official FPL Floating Portrait Tokens + Horizontal 4-Player Bench Dock */
const FantasyPitchStage = React.memo(function FantasyPitchStage({
  mode,
  starters,
  allChosen = [],
  benchPlayers = [],
  captainId = null,
  viceId = null,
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
}: Props) {
  const rows: Position[] = ["GK", "DEF", "MID", "FWD"];

  // Compute exact responsive token widths so 5 players in a row NEVER clip or overlap on any screen size!
  const pitchInnerW = Math.max(300, SCREEN_W - 36);
  const pitchHeight = fullHeight
    ? Math.max(500, Math.min(620, Math.round(SCREEN_H * 0.64)))
    : Math.max(430, Math.round(SCREEN_H * 0.54));

  const rowData = useMemo(
    () =>
      rows.map((pos) => {
        const linePlayers =
          mode === "transfers"
            ? allChosen.filter((p) => p.position === pos)
            : starters.filter((p) => p.position === pos);
        const emptySlots = mode === "transfers" ? Math.max(0, QUOTAS[pos] - linePlayers.length) : 0;
        const count = Math.max(1, linePlayers.length + emptySlots);
        return { pos, linePlayers, emptySlots, count };
      }),
    [mode, allChosen, starters]
  );

  return (
    <View style={{ gap: 10 }}>
      {/* BROADCAST STADIUM FRAME */}
      <View
        style={{
          borderRadius: 22,
          overflow: "hidden",
          backgroundColor: "#062315",
          borderWidth: 1.5,
          borderColor: "rgba(57, 255, 136, 0.42)",
          shadowColor: "#000",
          shadowOpacity: 0.45,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 8,
        }}
      >
        {/* STADIUM LED ADBOARD + GOAL NET TOP BAR */}
        <LinearGradient
          colors={["#0284C7", "#10B981", "#064E3B", "#10B981", "#4F46E5"]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{
            height: 36,
            paddingHorizontal: 14,
            flexDirection: "row-reverse",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 5 }}>
            <Ionicons name="football" size={13} color="#04150B" />
            <Text style={{ color: "#04150B", fontFamily: fonts.extra, fontSize: 11, letterSpacing: 0.6 }}>
              FOTBOOL
            </Text>
          </View>

          {/* Mini Stadium Goal Net Visual */}
          <View
            style={{
              width: 72,
              height: 24,
              borderTopWidth: 2.5,
              borderLeftWidth: 2.5,
              borderRightWidth: 2.5,
              borderColor: "#FFFFFF",
              borderTopLeftRadius: 4,
              borderTopRightRadius: 4,
              backgroundColor: "rgba(3, 18, 10, 0.45)",
              alignSelf: "flex-end",
              overflow: "hidden",
            }}
          >
            <Svg width="100%" height="100%" viewBox="0 0 72 24">
              <Line x1="12" y1="0" x2="12" y2="24" stroke="rgba(255,255,255,0.28)" strokeWidth="0.8" />
              <Line x1="24" y1="0" x2="24" y2="24" stroke="rgba(255,255,255,0.28)" strokeWidth="0.8" />
              <Line x1="36" y1="0" x2="36" y2="24" stroke="rgba(255,255,255,0.28)" strokeWidth="0.8" />
              <Line x1="48" y1="0" x2="48" y2="24" stroke="rgba(255,255,255,0.28)" strokeWidth="0.8" />
              <Line x1="60" y1="0" x2="60" y2="24" stroke="rgba(255,255,255,0.28)" strokeWidth="0.8" />
              <Line x1="0" y1="8" x2="72" y2="8" stroke="rgba(255,255,255,0.28)" strokeWidth="0.8" />
              <Line x1="0" y1="16" x2="72" y2="16" stroke="rgba(255,255,255,0.28)" strokeWidth="0.8" />
            </Svg>
          </View>

          <Text style={{ color: "#FFFFFF", fontFamily: fonts.extra, fontSize: 10.5 }} numberOfLines={1}>
            {badgeLabel}
          </Text>
        </LinearGradient>

        {/* LUSH STADIUM TURF + VECTOR SVG PITCH MARKINGS */}
        <View style={{ minHeight: pitchHeight, position: "relative", paddingVertical: 14, paddingHorizontal: 4 }}>
          {/* Alternating Mowed Grass Bands */}
          <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((band) => (
              <View
                key={band}
                style={{
                  flex: 1,
                  backgroundColor: band % 2 === 0 ? "#0F7A41" : "#138A4B",
                }}
              />
            ))}
          </View>

          {/* Subtle Floodlight Glow Vignette */}
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(57,255,136,0.12)", "transparent", "rgba(0,0,0,0.28)"]}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
          />

          {/* Crisp SVG Football Pitch Markings */}
          <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
            <Svg width="100%" height="100%" viewBox="0 0 100 138" preserveAspectRatio="none">
              {/* Outer Touchlines */}
              <Rect x="3" y="2" width="94" height="134" stroke="rgba(255,255,255,0.62)" strokeWidth="0.7" fill="none" />
              {/* Top 18-Yard Penalty Area */}
              <Rect x="21" y="2" width="58" height="22" stroke="rgba(255,255,255,0.62)" strokeWidth="0.7" fill="none" />
              {/* Top 6-Yard Goal Box */}
              <Rect x="35" y="2" width="30" height="8.5" stroke="rgba(255,255,255,0.62)" strokeWidth="0.65" fill="none" />
              {/* Top Penalty Spot & Arc */}
              <Circle cx="50" cy="16" r="0.85" fill="rgba(255,255,255,0.85)" />
              <Path d="M 38 24 A 13 9 0 0 0 62 24" stroke="rgba(255,255,255,0.62)" strokeWidth="0.7" fill="none" />
              {/* Halfway Line & Center Circle */}
              <Line x1="3" y1="69" x2="97" y2="69" stroke="rgba(255,255,255,0.62)" strokeWidth="0.7" />
              <Circle cx="50" cy="69" r="12" stroke="rgba(255,255,255,0.62)" strokeWidth="0.7" fill="none" />
              <Circle cx="50" cy="69" r="1.1" fill="#FFFFFF" />
              {/* Bottom 18-Yard Box Hint */}
              <Rect x="21" y="114" width="58" height="22" stroke="rgba(255,255,255,0.45)" strokeWidth="0.65" fill="none" />
              <Path d="M 38 114 A 13 9 0 0 1 62 114" stroke="rgba(255,255,255,0.45)" strokeWidth="0.65" fill="none" />
              {/* Corner Arcs */}
              <Path d="M 3 5.5 A 3.5 3.5 0 0 0 6.5 2" stroke="rgba(255,255,255,0.55)" strokeWidth="0.65" fill="none" />
              <Path d="M 93.5 2 A 3.5 3.5 0 0 0 97 5.5" stroke="rgba(255,255,255,0.55)" strokeWidth="0.65" fill="none" />
            </Svg>
          </View>

          {/* 4 TACTICAL FORMATION ROWS (GK -> DEF -> MID -> FWD) */}
          <View style={{ flex: 1, justifyContent: "space-between", gap: 10 }}>
            {rowData.map(({ pos, linePlayers, emptySlots, count }) => {
              const cardW = Math.min(82, Math.max(62, Math.floor((pitchInnerW - (count - 1) * 5) / count)));
              const avatarSize = count >= 5 ? 42 : 48;

              return (
                <View
                  key={pos}
                  style={{
                    flexDirection: "row-reverse",
                    justifyContent: "space-evenly",
                    alignItems: "center",
                  }}
                >
                  {linePlayers.map((p) => {
                    const isCap = captainId === p.id;
                    const isVice = !isCap && viceId === p.id;
                    const isSwapSelected = selectedSwapId === p.id;
                    const isSwapTarget = Boolean(validSwapTargets?.has(p.id));
                    const rawPts = getPlayerPoints(p.id);
                    const shownPts = isCap && mode !== "transfers" ? rawPts * captainMultiplier : rawPts;
                    const isHaul = mode !== "transfers" && shownPts >= 8;
                    const shortName = p.name.trim().split(/\s+/).slice(-1)[0] || p.name;

                    return (
                      <TouchableOpacity
                        key={p.id}
                        activeOpacity={0.85}
                        onPress={() => onPlayerPress?.(p)}
                        style={{
                          width: cardW,
                          alignItems: "center",
                          transform: [{ scale: isSwapSelected ? 1.05 : 1 }],
                        }}
                      >
                        {/* Floating Circular Player Portrait with Badges */}
                        <View style={{ position: "relative", zIndex: 2, marginBottom: -8 }}>
                          <FantasyPlayerAvatar
                            name={p.name}
                            playerId={p.id}
                            club={p.clubName}
                            photo={p.photo}
                            clubLogo={p.clubLogo}
                            position={p.position}
                            size={avatarSize}
                            ringColor={
                              isSwapSelected
                                ? "#F5D547"
                                : isSwapTarget
                                  ? "#39FF88"
                                  : isCap
                                    ? "#F5D547"
                                    : "#FFFFFF"
                            }
                          />

                          {/* Remove × badge in Transfers Mode */}
                          {mode === "transfers" && onRemovePlayer ? (
                            <Pressable
                              onPress={() => onRemovePlayer(p.id)}
                              hitSlop={8}
                              style={{
                                position: "absolute",
                                top: -3,
                                left: -4,
                                width: 19,
                                height: 19,
                                borderRadius: 10,
                                backgroundColor: "#EF4444",
                                borderWidth: 1.5,
                                borderColor: "#FFFFFF",
                                alignItems: "center",
                                justifyContent: "center",
                                zIndex: 5,
                              }}
                            >
                              <Text style={{ color: "#FFFFFF", fontFamily: fonts.extra, fontSize: 11, lineHeight: 13 }}>
                                ×
                              </Text>
                            </Pressable>
                          ) : null}

                          {/* Captain C / 3× or Vice V Armband */}
                          {mode !== "transfers" && isCap ? (
                            <View
                              style={{
                                position: "absolute",
                                top: -2,
                                right: -4,
                                width: 20,
                                height: 20,
                                borderRadius: 10,
                                backgroundColor: "#F5D547",
                                borderWidth: 1.5,
                                borderColor: "#06110A",
                                alignItems: "center",
                                justifyContent: "center",
                                zIndex: 5,
                              }}
                            >
                              <Text style={{ color: "#06110A", fontFamily: fonts.extra, fontSize: 9.5 }}>
                                {captainMultiplier === 3 && mode === "points" ? "3×" : "C"}
                              </Text>
                            </View>
                          ) : mode !== "transfers" && isVice ? (
                            <View
                              style={{
                                position: "absolute",
                                top: -2,
                                right: -4,
                                width: 20,
                                height: 20,
                                borderRadius: 10,
                                backgroundColor: "#38BDF8",
                                borderWidth: 1.5,
                                borderColor: "#05131A",
                                alignItems: "center",
                                justifyContent: "center",
                                zIndex: 5,
                              }}
                            >
                              <Text style={{ color: "#05131A", fontFamily: fonts.extra, fontSize: 9.5 }}>V</Text>
                            </View>
                          ) : null}
                        </View>

                        {/* Authentic Two-Band FPL Nameplate Pill */}
                        <View
                          style={{
                            width: "100%",
                            borderRadius: 9,
                            overflow: "hidden",
                            borderWidth: isSwapSelected || isSwapTarget ? 1.5 : 1,
                            borderColor: isSwapSelected
                              ? "#F5D547"
                              : isSwapTarget
                                ? "#39FF88"
                                : "rgba(255,255,255,0.22)",
                            backgroundColor: "rgba(5, 22, 13, 0.93)",
                            shadowColor: "#000",
                            shadowOpacity: 0.35,
                            shadowRadius: 4,
                            shadowOffset: { width: 0, height: 2 },
                            elevation: 3,
                          }}
                        >
                          <View style={{ paddingTop: 10, paddingBottom: 3, paddingHorizontal: 3, alignItems: "center" }}>
                            <Text
                              style={{
                                color: "#FFFFFF",
                                fontFamily: fonts.extra,
                                fontSize: count >= 5 ? 9 : 10,
                                textAlign: "center",
                              }}
                              numberOfLines={1}
                            >
                              {shortName}
                            </Text>
                          </View>

                          <View
                            style={{
                              width: "100%",
                              paddingVertical: 2.5,
                              backgroundColor:
                                mode === "transfers"
                                  ? "#FFFFFF"
                                  : isHaul
                                    ? "#F5D547"
                                    : shownPts > 0
                                      ? "#39FF88"
                                      : "#173324",
                              alignItems: "center",
                            }}
                          >
                            <Text
                              style={{
                                color:
                                  mode === "transfers"
                                    ? "#07180E"
                                    : isHaul || shownPts > 0
                                      ? "#05140B"
                                      : "#D2E3D8",
                                fontFamily: fonts.extra,
                                fontSize: count >= 5 ? 8.5 : 9.5,
                              }}
                            >
                              {mode === "transfers"
                                ? `${((p.priceTenths ?? 50) / 10).toFixed(1)}M`
                                : `${shownPts} ن`}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}

                  {/* Empty (+) Position Slots in Transfers Mode -> Tap opens Auto-Close Player Picker! */}
                  {Array.from({ length: emptySlots }).map((_, idx) => (
                    <TouchableOpacity
                      key={`${pos}-empty-${idx}`}
                      activeOpacity={0.78}
                      onPress={() => onSlotPlusPress?.(pos)}
                      style={{
                        width: cardW,
                        height: 86,
                        borderRadius: 13,
                        backgroundColor: "rgba(4, 24, 14, 0.72)",
                        borderWidth: 1.5,
                        borderStyle: "dashed",
                        borderColor: "rgba(57, 255, 136, 0.85)",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                      }}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          backgroundColor: "rgba(57,255,136,0.22)",
                          borderWidth: 1,
                          borderColor: "#39FF88",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Ionicons name="add" size={20} color="#39FF88" />
                      </View>
                      <Text style={{ color: "#FFFFFF", fontFamily: fonts.extra, fontSize: 10 }}>{POS_AR[pos]}</Text>
                    </TouchableOpacity>
                  ))}

                  {mode !== "transfers" && linePlayers.length === 0 ? (
                    <View
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: "rgba(4,20,12,0.55)",
                        borderWidth: 1,
                        borderColor: "rgba(255,255,255,0.25)",
                      }}
                    >
                      <Text style={{ color: "#E5F4EC", fontFamily: fonts.bold, fontSize: 10.5 }}>{POS_AR[pos]}</Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      </View>

      {/* SINGLE SLEEK HORIZONTAL 4-PLAYER BENCH RECTANGLE DIRECTLY UNDER THE PITCH! */}
      {(mode === "points" || mode === "pick") && benchPlayers.length > 0 ? (
        <View
          style={{
            borderRadius: 18,
            backgroundColor: colors.card,
            borderWidth: 1.5,
            borderColor: activeChip === "bench_boost" && mode === "points" ? colors.neon : colors.cardBorder,
            padding: 10,
            gap: 8,
            shadowColor: "#000",
            shadowOpacity: 0.14,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 3 },
            elevation: 3,
          }}
        >
          <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 2 }}>
            <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6 }}>
              <Ionicons name="people" size={14} color={colors.neon} />
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 12 }}>
                دكة البدلاء ({benchPlayers.length})
              </Text>
            </View>
            <Text style={{ color: activeChip === "bench_boost" && mode === "points" ? colors.neon : colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>
              {activeChip === "bench_boost" && mode === "points"
                ? "تعزيز الدكة مُفعّل ✓"
                : mode === "pick"
                  ? "اضغط على لاعب للتبديل ⇄"
                  : "نقاط الدكة"}
            </Text>
          </View>

          {/* 4 Bench Players SIDE-BY-SIDE in ONE Horizontal Row (جمب بعض مش تحت بعض!) */}
          <View style={{ flexDirection: "row-reverse", gap: 6 }}>
            {benchPlayers.slice(0, 4).map((p, idx) => {
              const isSwapSelected = selectedSwapId === p.id;
              const isSwapTarget = Boolean(validSwapTargets?.has(p.id));
              const pts = getPlayerPoints(p.id);
              const shortName = p.name.trim().split(/\s+/).slice(-1)[0] || p.name;

              return (
                <TouchableOpacity
                  key={p.id}
                  activeOpacity={0.82}
                  onPress={() => onPlayerPress?.(p)}
                  style={{
                    flex: 1,
                    borderRadius: 13,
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
                  <View
                    style={{
                      paddingHorizontal: 6,
                      paddingVertical: 1,
                      borderRadius: 999,
                      backgroundColor: colors.surfaceStrong,
                    }}
                  >
                    <Text style={{ color: colors.muted, fontFamily: fonts.extra, fontSize: 8 }}>
                      {p.position === "GK" ? "حارس" : `بديل ${idx + 1}`}
                    </Text>
                  </View>

                  <FantasyPlayerAvatar
                    name={p.name}
                    playerId={p.id}
                    club={p.clubName}
                    photo={p.photo}
                    clubLogo={p.clubLogo}
                    position={p.position}
                    size={38}
                    ringColor={isSwapSelected ? colors.gold : isSwapTarget ? colors.neon : POS_COLOR[p.position]}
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

                  <View
                    style={{
                      width: "100%",
                      paddingVertical: 3.5,
                      marginTop: 1,
                      backgroundColor: pts > 0 ? colors.scoreBox : colors.surfaceStrong,
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: pts > 0 ? colors.neon : colors.muted,
                        fontFamily: fonts.extra,
                        fontSize: 9.5,
                      }}
                    >
                      {pts} ن
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
});

export default FantasyPitchStage;
