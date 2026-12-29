import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, ActivityIndicator, RefreshControl } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import { useAppStore } from "@/store/useAppStore";
import { colors, fonts, radius } from "@/theme/tokens";
import { mobileContentApi, type ServerNotification } from "@/services/api";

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
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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
    if (!token) return;
    // Auto-refresh notifications every 20 seconds while screen is mounted
    const timer = setInterval(() => void load(false), 20_000);
    return () => clearInterval(timer);
  }, [load, token]);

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
