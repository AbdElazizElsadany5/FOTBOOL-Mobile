import React, { useState } from "react";
import { View, Text, ScrollView, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import { colors, fonts } from "@/theme/tokens";

const TRIVIA = [
  {
    q: "من هو أكثر نادي تتويجاً بدوري أبطال أفريقيا؟",
    options: ["الأهلي المصري", "الزمالك", "مازيمبي", "الترجي"],
    answer: 0,
  },
  {
    q: "من فاز بالكرة الذهبية عام 2024؟",
    options: ["فينيسيوس جونيور", "رودري", "بيلينغهام", "هالاند"],
    answer: 1,
  },
  {
    q: "أي منتخب تُوّج بكأس العالم 2022؟",
    options: ["فرنسا", "البرازيل", "الأرجنتين", "كرواتيا"],
    answer: 2,
  },
  {
    q: "من الهداف التاريخي لدوري أبطال أوروبا؟",
    options: ["ليونيل ميسي", "كريستيانو رونالدو", "ليفاندوفسكي", "بنزيما"],
    answer: 1,
  },
  {
    q: "في أي عام تأسس نادي الأهلي المصري؟",
    options: ["1907", "1911", "1914", "1920"],
    answer: 0,
  },
];

export default function GamesScreen() {
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  const cur = TRIVIA[idx % TRIVIA.length];

  const choose = (optIdx: number) => {
    if (picked !== null) return;
    setPicked(optIdx);
    if (optIdx === cur.answer) {
      setScore((s) => s + 10);
      setStreak((st) => st + 1);
    } else {
      setStreak(0);
    }
  };

  const next = () => {
    setPicked(null);
    setIdx((i) => i + 1);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title="ألعاب وتحديات" />

        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
          <View style={{ flexDirection: "row-reverse", gap: 10 }}>
            <GlassCard style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 22 }}>{score}</Text>
              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>النقاط</Text>
            </GlassCard>
            <GlassCard style={{ flex: 1, alignItems: "center" }}>
              <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 22 }}>{streak}</Text>
              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11 }}>سلسلة الفوز</Text>
            </GlassCard>
          </View>

          <GlassCard accent="neon">
            <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "right", marginBottom: 6 }}>
              سؤال {(idx % TRIVIA.length) + 1} من {TRIVIA.length}
            </Text>
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16, lineHeight: 26, textAlign: "right", marginBottom: 14 }}>
              {cur.q}
            </Text>
            <View style={{ gap: 9 }}>
              {cur.options.map((opt, i) => {
                const isSelected = picked === i;
                const isRight = i === cur.answer;
                const bg =
                  picked === null
                    ? colors.pitchSoft
                    : isRight
                      ? "rgba(57,255,136,0.22)"
                      : isSelected
                        ? "rgba(239,68,68,0.22)"
                        : colors.pitchSoft;
                const border =
                  picked === null
                    ? colors.cardBorder
                    : isRight
                      ? colors.neon
                      : isSelected
                        ? "#ef4444"
                        : colors.cardBorder;
                return (
                  <Pressable
                    key={opt}
                    onPress={() => choose(i)}
                    style={{
                      padding: 13,
                      borderRadius: 12,
                      backgroundColor: bg,
                      borderWidth: 1,
                      borderColor: border,
                    }}
                  >
                    <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13.5, textAlign: "right" }}>
                      {opt}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {picked !== null && (
              <Pressable
                onPress={next}
                style={{
                  marginTop: 14,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: colors.neon,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 14 }}>السؤال التالي ←</Text>
              </Pressable>
            )}
          </GlassCard>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
