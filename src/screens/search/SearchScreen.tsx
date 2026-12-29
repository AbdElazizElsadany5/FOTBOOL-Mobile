import React, { useEffect, useMemo, useState } from "react";
import { View, Text, TextInput, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import StadiumGlow from "@/components/StadiumGlow";
import { useMainNav } from "@/navigation/hooks";
import { colors, fonts, radius } from "@/theme/tokens";
import { WORLD_COMPETITIONS, mobilePlayersApi, type ActivePlayerItem } from "@/services/api";

export default function SearchScreen() {
  const navigation = useMainNav();
  const [query, setQuery] = useState("");
  const [players, setPlayers] = useState<ActivePlayerItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setPlayers([]);
      return;
    }
    const t = setTimeout(() => {
      setLoading(true);
      mobilePlayersApi
        .getCatalog({ mode: "leagues", q, limit: 18 })
        .then((res) => setPlayers((res?.items || []) as ActivePlayerItem[]))
        .catch(() => setPlayers([]))
        .finally(() => setLoading(false));
    }, 260);
    return () => clearTimeout(t);
  }, [query]);

  const matchedLeagues = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WORLD_COMPETITIONS.slice(0, 8);
    return WORLD_COMPETITIONS.filter((c) => `${c.name} ${c.region} ${c.id}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10, padding: 16 }}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
            <Ionicons name="arrow-forward" size={24} color={colors.ink} />
          </Pressable>
          <View style={{ flex: 1, flexDirection: "row-reverse", alignItems: "center", gap: 8, height: 46, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(57,255,136,0.32)", backgroundColor: colors.card }}>
            <Ionicons name="search" size={18} color={colors.neon} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder="ابحث عن أي لاعب عالمي أو دوري..."
              placeholderTextColor={colors.muted}
              style={{ flex: 1, color: colors.ink, fontFamily: fonts.medium, fontSize: 14, textAlign: "right" }}
            />
            {query.length > 0 && <Ionicons name="close-circle" size={18} color={colors.muted} onPress={() => setQuery("")} />}
          </View>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 12 }} showsVerticalScrollIndicator={false}>
          {matchedLeagues.length > 0 && (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 12, textAlign: "right" }}>
                الدوريات ({matchedLeagues.length})
              </Text>
              {matchedLeagues.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => navigation.navigate("LeagueDetail", { id: c.id, name: c.name })}
                  style={{
                    padding: 13,
                    borderRadius: 13,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13 }}>
                    {c.icon}  {c.name}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>{c.region}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {loading ? <ActivityIndicator color={colors.neon} style={{ marginTop: 18 }} /> : null}

          {players.length > 0 && (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12, textAlign: "right" }}>
                اللاعبون ({players.length})
              </Text>
              {players.map((p) => (
                <View
                  key={`${p.competitionId}-${p.id}`}
                  style={{
                    padding: 13,
                    borderRadius: 13,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    flexDirection: "row-reverse",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>
                      {p.arabicName || p.name}
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                      {p.clubName} · {p.competitionName}
                    </Text>
                  </View>
                  <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 13 }}>
                    {p.points !== null ? `${p.points} نقطة` : `£${(p.priceTenths / 10).toFixed(1)}m`}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
