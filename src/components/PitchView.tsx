import React from "react";
import { View, Text } from "react-native";
import Svg, { Rect, Line, Circle } from "react-native-svg";
import { colors, fonts } from "@/theme/tokens";

export type PitchPlayer = { key: string; x: number; y: number; label: string; number?: number | string; color: string; badge?: string };

const LINES = "rgba(243,246,243,0.28)";

/** ملعب رأسي (SVG) بنسبة 2:3، واللاعبين متوزعين فوقه بنسب مئوية. */
export default function PitchView({ width, players }: { width: number; players: PitchPlayer[] }) {
  const height = width * 1.45;
  return (
    <View style={{ width, height, borderRadius: 20, overflow: "hidden", borderWidth: 1, borderColor: colors.cardBorder }}>
      <Svg width={width} height={height} viewBox="0 0 100 145">
        {Array.from({ length: 10 }).map((_, i) => (
          <Rect key={i} x={0} y={i * 14.5} width={100} height={14.5} fill={i % 2 === 0 ? "rgba(57,255,136,0.10)" : "rgba(57,255,136,0.04)"} />
        ))}
        <Rect x={3} y={3} width={94} height={139} stroke={LINES} strokeWidth={0.5} fill="none" />
        <Line x1={3} y1={72.5} x2={97} y2={72.5} stroke={LINES} strokeWidth={0.5} />
        <Circle cx={50} cy={72.5} r={11} stroke={LINES} strokeWidth={0.5} fill="none" />
        <Rect x={22} y={3} width={56} height={22} stroke={LINES} strokeWidth={0.5} fill="none" />
        <Rect x={36} y={3} width={28} height={8} stroke={LINES} strokeWidth={0.5} fill="none" />
        <Rect x={22} y={120} width={56} height={22} stroke={LINES} strokeWidth={0.5} fill="none" />
        <Rect x={36} y={134} width={28} height={8} stroke={LINES} strokeWidth={0.5} fill="none" />
      </Svg>
      {players.map((p) => (
        <View
          key={p.key}
          style={{
            position: "absolute",
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: 64,
            marginLeft: -32,
            marginTop: -18,
            alignItems: "center",
          }}
        >
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: p.color,
              borderWidth: 2,
              borderColor: "rgba(243,246,243,0.85)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: colors.pitch, fontFamily: fonts.display, fontSize: 16 }}>{p.number ?? ""}</Text>
            {p.badge && (
              <View
                style={{
                  position: "absolute",
                  top: -7,
                  right: -7,
                  width: 16,
                  height: 16,
                  borderRadius: 8,
                  backgroundColor: colors.gold,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: colors.pitch, fontFamily: fonts.display, fontSize: 11 }}>{p.badge}</Text>
              </View>
            )}
          </View>
          <Text
            numberOfLines={1}
            style={{ color: colors.ink, fontFamily: fonts.semi, fontSize: 9.5, lineHeight: 16, marginTop: 2, textAlign: "center" }}
          >
            {p.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** يحسب مواقع 11 لاعب (x,y بالنسبة المئوية) من اسم التشكيل. half: لو الملعب نصفين، أو full لفريق واحد على الملعب كله. */
export function formationPositions(formation: string, area: "bottom" | "top" | "full"): { x: number; y: number }[] {
  const lines = formation.split("-").map(Number);
  const [gkY, defY, fwdY] = area === "bottom" ? [94, 83, 55] : area === "top" ? [6, 17, 46] : [92, 72, 20];
  const outfield = lines.map((count, li) => {
    const t = lines.length === 1 ? 0 : li / (lines.length - 1);
    const y = defY + (fwdY - defY) * t;
    return Array.from({ length: count }).map((_, i) => ({ x: ((i + 1) / (count + 1)) * 100, y }));
  });
  return [{ x: 50, y: gkY }, ...outfield.flat()];
}
