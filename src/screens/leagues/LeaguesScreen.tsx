import React, { useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import { useMainNav } from "@/navigation/hooks";
import { colors, fonts, radius } from "@/theme/tokens";
import { WORLD_COMPETITIONS } from "@/services/api";

type KindTab = "all" | "league" | "tournament";

export default function LeaguesScreen() {
  const navigation = useMainNav();
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("الكل");
  const [kindTab, setKindTab] = useState<KindTab>("all");

  const leaguesCount = useMemo(() => WORLD_COMPETITIONS.filter((c) => c.kind === "league").length, []);
  const tournamentsCount = useMemo(() => WORLD_COMPETITIONS.filter((c) => c.kind === "tournament").length, []);

  const regions = useMemo(
    () => [
      "الكل",
      ...Array.from(
        new Set(
          WORLD_COMPETITIONS.filter((c) => kindTab === "all" || c.kind === kindTab).map((c) => c.region)
        )
      ),
    ],
    [kindTab]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WORLD_COMPETITIONS.filter((c) => {
      if (kindTab !== "all" && c.kind !== kindTab) return false;
      if (region !== "الكل" && c.region !== region) return false;
      if (q && !`${c.name} ${c.region} ${c.id}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, region, kindTab]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title={`الدوريات والبطولات (${WORLD_COMPETITIONS.length})`} />

        <View style={{ paddingHorizontal: 16, gap: 10, marginBottom: 12 }}>
          {/* Leagues vs Tournaments & Cups Switcher */}
          <View style={{ flexDirection: "row-reverse", gap: 8 }}>
            {(
              [
                ["all", `الكل (${WORLD_COMPETITIONS.length})`],
                ["league", `الدوريات (${leaguesCount})`],
                ["tournament", `البطولات والكؤوس (${tournamentsCount})`],
              ] as const
            ).map(([k, label]) => {
              const active = kindTab === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => {
                    setKindTab(k);
                    setRegion("الكل");
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 12,
                    backgroundColor: active ? colors.neon : colors.card,
                    borderWidth: 1,
                    borderColor: active ? colors.neon : colors.cardBorder,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.extra, fontSize: 11.5 }}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="ابحث عن دوري أو كأس: كأس مصر، المصري، الإنجليزي..."
            placeholderTextColor={colors.muted}
            style={{
              height: 44,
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

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: "row-reverse" }}>
            {regions.map((r) => {
              const active = region === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setRegion(r)}
                  style={{
                    paddingHorizontal: 13,
                    paddingVertical: 6,
                    borderRadius: radius.pill,
                    backgroundColor: active ? colors.neon : colors.card,
                    borderWidth: 1,
                    borderColor: active ? colors.neon : colors.cardBorder,
                  }}
                >
                  <Text style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>{r}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 10 }} showsVerticalScrollIndicator={false}>
          {filtered.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => navigation.navigate("LeagueDetail", { id: c.id, name: c.name })}
              style={{
                padding: 15,
                borderRadius: 16,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: c.kind === "tournament" ? "rgba(241,199,102,0.28)" : colors.cardBorder,
                flexDirection: "row-reverse",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12 }}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: c.kind === "tournament" ? "rgba(241,199,102,0.12)" : "rgba(57,255,136,0.1)",
                    borderWidth: 1,
                    borderColor: c.kind === "tournament" ? "rgba(241,199,102,0.35)" : "rgba(57,255,136,0.28)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ fontSize: 22 }}>{c.icon}</Text>
                </View>
                <View>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>{c.name}</Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>
                    {c.region} · {c.kind === "tournament" ? "بطولة / كأس" : "دوري"} · موسم {c.season}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-back" size={18} color={c.kind === "tournament" ? colors.gold : colors.neon} />
            </Pressable>
          ))}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
