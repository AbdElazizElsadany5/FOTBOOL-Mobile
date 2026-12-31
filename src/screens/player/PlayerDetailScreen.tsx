import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, Image, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import SectionHeader from "@/components/SectionHeader";
import { useAppStore } from "@/store/useAppStore";
import { colors, fonts, radius } from "@/theme/tokens";
import type { MainStackParamList } from "@/navigation/types";

type Props = NativeStackScreenProps<MainStackParamList, "PlayerDetail">;

export default function PlayerDetailScreen({ route }: Props) {
  const serverOrigin = useAppStore((s) => s.serverOrigin);
  const { id, name: paramName, club: paramClub, photo: paramPhoto } = route.params;
  const queryName = paramName || id.replace(/^(p|star|profile|player)-/i, "").replace(/[-_]+/g, " ").trim();

  const [details, setDetails] = useState<any>(null);
  const [career, setCareer] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetch(`${serverOrigin}/api/player-details?name=${encodeURIComponent(queryName)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`${serverOrigin}/api/player-wiki-career?name=${encodeURIComponent(queryName)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([det, car]) => {
      if (!active) return;
      setDetails(det);
      setCareer(car);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [queryName, serverOrigin]);

  const displayName = details?.name || career?.name || queryName;
  const club = details?.club || paramClub || null;
  const photo = details?.photo || career?.photo || paramPhoto || null;
  const stats = details?.stats || {};
  const seasons: any[] = Array.isArray(career?.seasons) ? [...career.seasons].reverse() : [];
  const clubs: any[] = Array.isArray(career?.clubBreakdown) ? career.clubBreakdown : [];
  const intl: any[] = Array.isArray(career?.international) ? career.international : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title={displayName} />

        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 64, gap: 16 }} showsVerticalScrollIndicator={false}>
          {/* Hero */}
          <LinearGradient
            colors={["rgba(18, 34, 24, 0.96)", "rgba(8, 14, 10, 0.98)"]}
            style={{
              borderRadius: 22,
              padding: 20,
              borderWidth: 1,
              borderColor: "rgba(57,255,136,0.28)",
              alignItems: "center",
              gap: 10,
            }}
          >
            {photo ? (
              <Image source={{ uri: photo }} style={{ width: 96, height: 96, borderRadius: 48, borderWidth: 2, borderColor: colors.neon }} />
            ) : (
              <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.pitchSoft, borderWidth: 2, borderColor: colors.neon, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 38 }}>{displayName.charAt(0)}</Text>
              </View>
            )}
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 22, textAlign: "center" }}>{displayName}</Text>
            {club ? (
              <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6 }}>
                <Ionicons name="shield-half" size={15} color={colors.neon} />
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 13.5 }}>{club}</Text>
              </View>
            ) : null}
            {career?.description ? (
              <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "center" }}>{career.description}</Text>
            ) : null}

            {/* Bio Pills */}
            <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: 4 }}>
              {career?.countries?.length ? (
                <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.06)" }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.medium, fontSize: 11 }}>{career.countries.join(" · ")}</Text>
                </View>
              ) : null}
              {career?.birth ? (
                <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.06)" }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.medium, fontSize: 11 }}>الميلاد: {career.birth}</Text>
                </View>
              ) : null}
              {career?.heightCm ? (
                <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.06)" }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.medium, fontSize: 11 }}>{career.heightCm} سم</Text>
                </View>
              ) : null}
            </View>
          </LinearGradient>

          {loading ? (
            <View style={{ paddingVertical: 28, alignItems: "center", gap: 8 }}>
              <ActivityIndicator size="small" color={colors.neon} />
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 12 }}>جاري تحميل الموسوعة وسجل المواسم من Wikipedia…</Text>
            </View>
          ) : null}

          {/* Live 2026/27 Season Stats */}
          <GlassCard accent="neon">
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14.5, textAlign: "right", marginBottom: 12 }}>
              إحصائيات الموسم الحالي (2026/27)
            </Text>
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-around" }}>
              {[
                { label: "أهداف", value: stats.goals ?? "—", accent: true },
                { label: "أسيست", value: stats.assists ?? "—" },
                { label: "مباريات", value: stats.matches ?? "—" },
                ...(stats.rating ? [{ label: "التقييم", value: stats.rating, accent: true }] : []),
              ].map((s) => (
                <View key={s.label} style={{ alignItems: "center" }}>
                  <Text style={{ color: s.accent ? colors.neon : colors.ink, fontFamily: fonts.display, fontSize: 26 }}>{s.value}</Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>{s.label}</Text>
                </View>
              ))}
            </View>
          </GlassCard>

          {/* Career Totals */}
          {career?.careerTotals ? (
            <GlassCard accent="gold">
              <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 14, textAlign: "right", marginBottom: 10 }}>
                إجمالي مسيرة الأندية (Wikipedia)
              </Text>
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-around" }}>
                <View style={{ alignItems: "center" }}>
                  <Text style={{ color: colors.gold, fontFamily: fonts.display, fontSize: 28 }}>{career.careerTotals.goals}</Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>هدف</Text>
                </View>
                <View style={{ alignItems: "center" }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 28 }}>{career.careerTotals.appearances}</Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>مباراة</Text>
                </View>
                <View style={{ alignItems: "center" }}>
                  <Text style={{ color: colors.neon, fontFamily: fonts.display, fontSize: 28 }}>{career.careerTotals.seasonsCount}</Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>موسم</Text>
                </View>
              </View>
            </GlassCard>
          ) : null}

          {/* Club Breakdown */}
          {clubs.length > 0 && (
            <View>
              <SectionHeader title="المسيرة بالأرقام حسب الأندية" />
              <View style={{ gap: 8 }}>
                {clubs.map((c: any) => (
                  <View
                    key={c.club}
                    style={{
                      flexDirection: "row-reverse",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: 13,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                    }}
                  >
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5 }}>{c.club}</Text>
                    <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12.5 }}>
                      {c.appearances} مباراة · {c.goals} هدف
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* International Career */}
          {intl.length > 0 && (
            <View>
              <SectionHeader title="مشاركات وأهداف المنتخب" />
              <View style={{ gap: 8 }}>
                {intl.map((t: any) => (
                  <View
                    key={t.team}
                    style={{
                      flexDirection: "row-reverse",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: 13,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                    }}
                  >
                    <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 13.5 }}>{t.team}</Text>
                    <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12.5 }}>
                      {t.appearances} مباراة · {t.goals} هدف
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Season by Season Table */}
          {seasons.length > 0 && (
            <View>
              <SectionHeader title={`سجل المواسم الكامل (${seasons.length})`} />
              <View style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.card, overflow: "hidden" }}>
                <View style={{ flexDirection: "row-reverse", padding: 11, backgroundColor: "rgba(255,255,255,0.05)" }}>
                  <Text style={{ flex: 1, color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>الموسم</Text>
                  <Text style={{ flex: 2, color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>النادي</Text>
                  <Text style={{ width: 52, color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "center" }}>مباريات</Text>
                  <Text style={{ width: 52, color: colors.muted, fontFamily: fonts.bold, fontSize: 11, textAlign: "center" }}>أهداف</Text>
                </View>
                {seasons.slice(0, 25).map((r: any, i: number) => (
                  <View key={i} style={{ flexDirection: "row-reverse", padding: 11, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.06)", alignItems: "center" }}>
                    <Text style={{ flex: 1, color: colors.goldSoft, fontFamily: fonts.bold, fontSize: 11.5, textAlign: "right" }}>{r.season}</Text>
                    <Text numberOfLines={1} style={{ flex: 2, color: colors.ink, fontFamily: fonts.medium, fontSize: 12, textAlign: "right" }}>{r.club}</Text>
                    <Text style={{ width: 52, color: colors.ink, fontFamily: fonts.bold, fontSize: 13, textAlign: "center" }}>{r.appearances ?? "—"}</Text>
                    <Text style={{ width: 52, color: colors.neon, fontFamily: fonts.extra, fontSize: 13, textAlign: "center" }}>{r.goals ?? "—"}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Bio */}
          {(details?.bio || career?.bio) ? (
            <GlassCard>
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14.5, textAlign: "right", marginBottom: 8 }}>نبذة تاريخية</Text>
              <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, lineHeight: 23, textAlign: "right" }}>
                {details?.bio || career?.bio}
              </Text>
            </GlassCard>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
