import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, Linking, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import { getServerOrigin } from "@/services/api";
import { colors, fonts } from "@/theme/tokens";

type Plan = {
  id: string;
  name: string;
  price: number;
  currency: string;
  period: string;
  badge?: string;
  featured?: boolean;
  enabled: boolean;
  features: string[];
  ctaText: string;
};

export default function PremiumScreen() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${getServerOrigin()}/api/site-settings`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const list = j?.data?.pricingPlans;
        if (Array.isArray(list)) setPlans(list.filter((p: Plan) => p.enabled !== false));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title="باقات بريميوم" />

        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }}>
          {loading ? (
            <ActivityIndicator size="large" color={colors.gold} style={{ marginTop: 40 }} />
          ) : (
            plans.map((p) => (
              <GlassCard key={p.id} accent={p.featured ? "gold" : undefined}>
                {p.badge ? (
                  <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 11, textAlign: "right", marginBottom: 4 }}>
                    ★ {p.badge}
                  </Text>
                ) : null}
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 18, textAlign: "right" }}>{p.name}</Text>
                <View style={{ flexDirection: "row-reverse", alignItems: "baseline", gap: 6, marginVertical: 8 }}>
                  <Text style={{ color: p.featured ? colors.gold : colors.neon, fontFamily: fonts.extra, fontSize: 32 }}>
                    {p.price}
                  </Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 13 }}>
                    {p.currency} / {p.period}
                  </Text>
                </View>
                <View style={{ gap: 6, marginBottom: 14 }}>
                  {(p.features || []).map((f) => (
                    <View key={f} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
                      <Ionicons name="checkmark-circle" size={16} color={colors.neon} />
                      <Text style={{ color: colors.ink, fontFamily: fonts.regular, fontSize: 12.5, flex: 1, textAlign: "right" }}>
                        {f}
                      </Text>
                    </View>
                  ))}
                </View>
                <Pressable
                  onPress={() => void Linking.openURL(`${getServerOrigin()}/app/premium`)}
                  style={{
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: p.featured ? colors.gold : colors.neon,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 13.5 }}>{p.ctaText || "اشترك الآن"}</Text>
                </Pressable>
              </GlassCard>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
