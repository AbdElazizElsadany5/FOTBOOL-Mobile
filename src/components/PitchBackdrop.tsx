import React from "react";
import { StyleSheet, View } from "react-native";
import { useFrame } from "@/theme/useFrame";
import Svg, { Rect, Line, Circle, Path } from "react-native-svg";

/**
 * خلفية ملعب بمنظور (Vector): خطوط الملعب بتتلاشى في الضلمة.
 * بتعوّض صورة الملعب 4K لحد ما نضيف صورة حقيقية، ومن غير وزن إضافي على التطبيق.
 */
export default function PitchBackdrop({ opacity = 0.55 }: { opacity?: number }) {
  const { width, height } = useFrame();
  const H = height * 0.62;
  const top = height - H;
  const stripe = H / 8;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <Svg width={width} height={height}>
        {Array.from({ length: 8 }).map((_, i) => (
          <Rect key={i} x={0} y={top + i * stripe} width={width} height={stripe} fill={i % 2 === 0 ? "rgba(57,255,136,0.05)" : "rgba(57,255,136,0.015)"} />
        ))}
        <Line x1={width * 0.08} y1={top + H * 0.5} x2={width * 0.92} y2={top + H * 0.5} stroke="rgba(243,246,243,0.18)" strokeWidth={1.5} />
        <Circle cx={width / 2} cy={top + H * 0.5} r={width * 0.2} stroke="rgba(243,246,243,0.18)" strokeWidth={1.5} fill="none" />
        <Circle cx={width / 2} cy={top + H * 0.5} r={3} fill="rgba(243,246,243,0.3)" />
        <Path
          d={`M ${width * 0.2} ${top + H} L ${width * 0.2} ${top + H * 0.82} L ${width * 0.8} ${top + H * 0.82} L ${width * 0.8} ${top + H}`}
          stroke="rgba(243,246,243,0.16)"
          strokeWidth={1.5}
          fill="none"
        />
        <Rect x={width * 0.08} y={top} width={width * 0.84} height={H} stroke="rgba(243,246,243,0.1)" strokeWidth={1.5} fill="none" />
      </Svg>
      {/* تدرّج يخفي أعلى الملعب في السواد */}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: height * 0.55, backgroundColor: "transparent" }} />
    </View>
  );
}
