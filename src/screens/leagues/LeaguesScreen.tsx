import React, { useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import { useMainNav } from "@/navigation/hooks";
import { colors, fonts, radius } from "@/theme/tokens";
import { WORLD_COMPETITIONS } from "@/services/api";

export default function LeaguesScreen() {
  const navigation = useMainNav();
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("الكل");

  const regions = useMemo(
    () => ["الكل", ...Array.from(new Set(WORLD_COMPETITIONS.map((c) => c.region)))],
    []
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WORLD_COMPETITIONS.filter((c) => {
      if (region !== "الكل" && c.region !== region) return false;
      if (q && !`${c.name} ${c.region} ${c.id}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, region]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title={`الدوريات العالمية (${WORLD_COMPETITIONS.length})`} />

        <View style={{ paddingHorizontal: 16, gap: 10, marginBottom: 12 }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="ابحث عن دوري: الإنجليزي، المصري، المغربي، البرازيلي..."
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
                borderColor: colors.cardBorder,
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
                    backgroundColor: "rgba(57,255,136,0.1)",
                    borderWidth: 1,
                    borderColor: "rgba(57,255,136,0.28)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ fontSize: 22 }}>{c.icon}</Text>
                </View>
                <View>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>{c.name}</Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>
                    {c.region} · موسم {c.season}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-back" size={18} color={colors.neon} />
            </Pressable>
          ))}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
