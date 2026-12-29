import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, ActivityIndicator, RefreshControl } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import { useAppStore } from "@/store/useAppStore";
import { colors, fonts, radius } from "@/theme/tokens";
import { getServerOrigin, mobileContentApi, type ServerNotification } from "@/services/api";
import { getLastRegisteredPushToken } from "@/services/pushNotifications";
import { loadLocalFavoriteTeams, saveLocalFavoriteTeams, showLocalSystemNotification } from "@/services/backgroundAlerts";

const CLUB_ALERT_OPTIONS: Array<{ slug: string; label: string }> = [
  { slug: "al-ahly", label: "الأهلي" },
  { slug: "zamalek", label: "الزمالك" },
  { slug: "pyramids", label: "بيراميدز" },
  { slug: "al-hilal", label: "الهلال" },
  { slug: "al-nassr", label: "النصر" },
  { slug: "al-ittihad", label: "الاتحاد" },
  { slug: "real-madrid", label: "ريال مدريد" },
  { slug: "barcelona", label: "برشلونة" },
  { slug: "liverpool", label: "ليفربول" },
  { slug: "man-city", label: "مان سيتي" },
  { slug: "arsenal", label: "أرسنال" },
  { slug: "chelsea", label: "تشيلسي" },
  { slug: "tottenham", label: "توتنهام" },
  { slug: "bayern", label: "بايرن" },
  { slug: "psg", label: "باريس" },
];

const TYPE: Record<ServerNotification["type"], { icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  goal: { icon: "football", color: colors.neon },
  news: { icon: "newspaper", color: colors.ink },
  transfer: { icon: "swap-horizontal", color: colors.goldSoft },
  fantasy: { icon: "trophy", color: colors.gold },
  system: { icon: "information-circle", color: colors.muted },
};

export default function NotificationsScreen() {
  const token = useAppStore((s) => s.token);
  const [items, setItems] = useState<ServerNotification[]>([]);
  const [favClubs, setFavClubs] = useState<string[]>([]);
  const [savingFavs, setSavingFavs] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadPrefs = useCallback(async () => {
    const local = await loadLocalFavoriteTeams();
    if (local.length) setFavClubs(local);
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const pt = getLastRegisteredPushToken();
      const qs = pt ? `?token=${encodeURIComponent(pt)}` : "";
      const res = await fetch(`${getServerOrigin()}/api/notifications/preferences${qs}`, { headers });
      if (res.ok) {
        const j = await res.json();
        if (Array.isArray(j?.data?.favoriteTeams) && j.data.favoriteTeams.length) {
          setFavClubs(j.data.favoriteTeams);
          void saveLocalFavoriteTeams(j.data.favoriteTeams);
        }
      }
    } catch {}
  }, [token]);

  const toggleClub = async (slug: string) => {
    const next = favClubs.includes(slug) ? favClubs.filter((s) => s !== slug) : [...favClubs, slug];
    setFavClubs(next);
    void saveLocalFavoriteTeams(next);
    setSavingFavs(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const pt = getLastRegisteredPushToken();
      await fetch(`${getServerOrigin()}/api/notifications/preferences`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ favoriteTeams: next, ...(pt ? { token: pt } : {}) }),
      });
    } catch {
      // Keep local preference saved for zero-Firebase background alerts!
    } finally {
      setSavingFavs(false);
    }
  };

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token) {
        setItems([]);
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const list = await mobileContentApi.getNotifications();
        setItems(Array.isArray(list) ? list : []);
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void load(false);
    void loadPrefs();
    if (!token) return;
    // Auto-refresh notifications every 20 seconds while screen is mounted
    const timer = setInterval(() => void load(false), 20_000);
    return () => clearInterval(timer);
  }, [load, loadPrefs, token]);

  const unread = items.filter((n) => n.unread).length;

  const markAll = async () => {
    setItems((l) => l.map((n) => ({ ...n, unread: false })));
    if (token) void mobileContentApi.markAllNotificationsRead().catch(() => {});
  };

  const markOne = async (id: string) => {
    setItems((l) => l.map((n) => (n.id === id ? { ...n, unread: false } : n)));
    if (token) void mobileContentApi.markNotificationRead(id).catch(() => {});
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title="الإشعارات" />

        {token && (
          <View style={{ paddingHorizontal: 18, paddingBottom: 8, flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11 }}>
              ● تحديث تلقائي مباشر (20ث)
            </Text>
            {unread > 0 && (
              <Pressable onPress={() => void markAll()}>
                <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 12 }}>تحديد الكل كمقروء ({unread})</Text>
              </Pressable>
            )}
          </View>
        )}

        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 60, gap: 10 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.neon} />}
        >
          {/* Favorite Clubs Instant Match Alerts */}
          <View
            style={{
              padding: 13,
              borderRadius: radius.md,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              gap: 8,
            }}
          >
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>
              ⚽ أندية الإشعارات الفورية ({favClubs.length})
            </Text>
            <Pressable
              onPress={() =>
                void showLocalSystemNotification(
                  "تجربة إشعار أندرويد خارجي",
                  "لو ظهر الإشعار ده بصوت واهتزاز بره التطبيق يبقى نظام الإشعارات بدون Firebase شغّال 100%!"
                )
              }
              style={{
                alignSelf: "flex-end",
                paddingHorizontal: 12,
                paddingVertical: 5,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: "rgba(57,255,136,0.4)",
                backgroundColor: "rgba(57,255,136,0.1)",
              }}
            >
              <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11 }}>
                اختبار إشعار على جهازي الآن
              </Text>
            </Pressable>
            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
              اختر أنديتك المفضلة ليصلك إشعار فوري بالأهداف ونهاية المباراة:
            </Text>
            <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 6 }}>
              {CLUB_ALERT_OPTIONS.map((c) => {
                const active = favClubs.includes(c.slug);
                return (
                  <Pressable
                    key={c.slug}
                    disabled={savingFavs}
                    onPress={() => void toggleClub(c.slug)}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: active ? colors.neon : "rgba(255,255,255,0.06)",
                      borderWidth: 1,
                      borderColor: active ? colors.neon : colors.cardBorder,
                    }}
                  >
                    <Text style={{ color: active ? "#04130A" : colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>
                      {active ? "✓ " : "+ "}
                      {c.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          {loading ? (
            <ActivityIndicator size="large" color={colors.neon} style={{ marginTop: 40 }} />
          ) : !token ? (
            <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", marginTop: 40 }}>
              سجّل الدخول بحسابك لمتابعة الإشعارات والتنبيهات المباشرة.
            </Text>
          ) : items.length === 0 ? (
            <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", marginTop: 40 }}>
              لا توجد إشعارات جديدة حالياً.
            </Text>
          ) : (
            items.map((n) => {
              const t = TYPE[n.type] || TYPE.system;
              return (
                <Pressable
                  key={n.id}
                  onPress={() => void markOne(n.id)}
                  style={{
                    flexDirection: "row-reverse",
                    gap: 12,
                    padding: 14,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: n.unread ? "rgba(57,255,136,0.3)" : colors.cardBorder,
                    backgroundColor: n.unread ? "rgba(57,255,136,0.05)" : colors.card,
                  }}
                >
                  <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(243,246,243,0.06)" }}>
                    <Ionicons name={t.icon} size={19} color={t.color} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13, textAlign: "right" }}>{n.title}</Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>{n.body}</Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10, textAlign: "right" }}>{n.time}</Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
