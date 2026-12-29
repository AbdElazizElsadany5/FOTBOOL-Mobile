import React, { useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput, Linking, Alert } from "react-native";
import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import StadiumGlow from "@/components/StadiumGlow";
import GlassCard from "@/components/GlassCard";
import SecondaryButton from "@/components/SecondaryButton";
import { useMainNav } from "@/navigation/hooks";
import { useAppStore } from "@/store/useAppStore";
import { checkAndApplyOtaUpdate } from "@/services/otaUpdates";
import { colors, fonts, radius } from "@/theme/tokens";

export default function ProfileScreen() {
  const navigation = useMainNav();
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const serverOrigin = useAppStore((s) => s.serverOrigin);
  const bookmarks = useAppStore((s) => s.bookmarks);
  const signOut = useAppStore((s) => s.signOut);
  const updateServerOrigin = useAppStore((s) => s.updateServerOrigin);

  const isDev = typeof __DEV__ !== "undefined" && __DEV__;
  const [editingServer, setEditingServer] = useState(false);
  const [serverDraft, setServerDraft] = useState(serverOrigin);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const appVersion = Constants.expoConfig?.version || "0.3.0";

  const handleManualUpdateCheck = async () => {
    setCheckingUpdate(true);
    try {
      // 1. Check fast ~1-2 MB OTA update first
      const otaApplied = await checkAndApplyOtaUpdate(false);
      if (otaApplied) return;

      // 2. Otherwise check full APK version on /api/site-settings
      const res = await fetch(`${serverOrigin}/api/site-settings`, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error();
      const json = await res.json();
      const latest = String(json?.data?.apkVersion || "").trim();
      const url = String(json?.data?.apkDownloadUrl || "").trim();
      const notes = String(json?.data?.apkReleaseNotes || "").trim();
      const isNewer = (a: string, b: string) => {
        const pa = a.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
        const pb = b.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
        for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
          if ((pa[i] || 0) > (pb[i] || 0)) return true;
          if ((pa[i] || 0) < (pb[i] || 0)) return false;
        }
        return false;
      };
      if (latest && isNewer(latest, appVersion) && /^https?:\/\//i.test(url)) {
        Alert.alert(
          `تحديث جديد متاح (v${latest})`,
          notes || "يوجد إصدار أحدث جاهز للتحميل الآن.",
          [
            { text: "لاحقاً", style: "cancel" },
            { text: "تحديث الآن", onPress: () => void Linking.openURL(url) },
          ]
        );
      } else {
        Alert.alert("التطبيق محدّث ✓", `أنت تستخدم أحدث إصدار حالياً (v${appVersion}).`);
      }
    } catch {
      Alert.alert("تعذر التحقق", "تأكد من الاتصال بالإنترنت وحاول مرة أخرى.");
    } finally {
      setCheckingUpdate(false);
    }
  };

  const name = user?.name || "زائر";
  const handle = user?.handle || (token ? user?.email || "@member" : "وضع التصفح بدون حساب");
  const isAdmin = Boolean(token && user?.role === "admin");
  const level = user?.level || 1;
  const xp = user?.xp || 100;
  const xpNext = user?.xpNext || 500;
  const progress = Math.min(xp / Math.max(xpNext, 1), 1);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 130, gap: 16 }} showsVerticalScrollIndicator={false}>
          {/* Identity */}
          <View style={{ alignItems: "center", marginTop: 6 }}>
            <LinearGradient colors={[colors.neon, colors.gold]} style={{ width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.pitchSoft, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 38 }}>{name.charAt(0)}</Text>
              </View>
            </LinearGradient>
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 22, marginTop: 10 }}>{name}</Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13 }}>{handle}</Text>
            {user?.role ? (
              <View
                style={{
                  marginTop: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 3,
                  borderRadius: radius.pill,
                  backgroundColor: isAdmin ? "rgba(241,199,102,0.18)" : "rgba(57,255,136,0.12)",
                  borderWidth: 1,
                  borderColor: isAdmin ? colors.gold : "rgba(57,255,136,0.35)",
                }}
              >
                <Text style={{ color: isAdmin ? colors.gold : colors.neon, fontFamily: fonts.bold, fontSize: 11 }}>
                  {isAdmin ? "مدير النظام · Admin" : `عضو · ${user.plan || "free"}`}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Admin Dashboard & Live API Monitor Card (Prominent for Admins!) */}
          {isAdmin && (
            <Pressable onPress={() => navigation.navigate("Admin")}>
              <GlassCard accent="gold">
                <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12, flex: 1 }}>
                    <View
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 14,
                        backgroundColor: "rgba(241,199,102,0.18)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons name="shield-checkmark" size={24} color={colors.gold} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>
                        لوحة الإدارة ومراقبة الـ APIs
                      </Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>
                        فحص الـ APIs الشغالة والمربوطة، المستخدمين، الأخبار والسجلات
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-back" size={20} color={colors.gold} />
                </View>
              </GlassCard>
            </Pressable>
          )}

          {/* XP Card */}
          <GlassCard accent="neon">
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", marginBottom: 8 }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15 }}>المستوى {level}</Text>
              <Text style={{ color: colors.neon, fontFamily: fonts.display, fontSize: 18 }}>
                {xp} / {xpNext} XP
              </Text>
            </View>
            <View style={{ height: 9, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden", flexDirection: "row-reverse" }}>
              <LinearGradient colors={[colors.neon, colors.neonDim]} style={{ width: `${progress * 100}%`, height: "100%" }} />
            </View>
          </GlassCard>

          {/* Quick Shortcuts */}
          <View style={{ gap: 9 }}>
            {[
              { label: "الدوريات العالمية (30+ دوري)", icon: "trophy-outline" as const, onPress: () => navigation.navigate("Leagues") },
              { label: "الإشعارات والتنبيهات", icon: "notifications-outline" as const, onPress: () => navigation.navigate("Notifications") },
              { label: `المحفوظات (${bookmarks.length})`, icon: "bookmark-outline" as const, onPress: () => navigation.navigate("Search") },
            ].map((row) => (
              <Pressable
                key={row.label}
                onPress={row.onPress}
                style={{
                  padding: 14,
                  borderRadius: 14,
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10 }}>
                  <Ionicons name={row.icon} size={19} color={colors.neon} />
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14 }}>{row.label}</Text>
                </View>
                <Ionicons name="chevron-back" size={18} color={colors.muted} />
              </Pressable>
            ))}
          </View>

          {/* Unified Server Connection Card */}
          <GlassCard>
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13 }}>السيرفر الموحّد (ويب + موبايل)</Text>
              {isDev && (
                <Pressable onPress={() => setEditingServer((v) => !v)}>
                  <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12 }}>
                    {editingServer ? "إلغاء" : "تعديل الرابط"}
                  </Text>
                </Pressable>
              )}
            </View>
            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>
              {serverOrigin}
            </Text>

            {isDev && editingServer && (
              <View style={{ marginTop: 10, gap: 8 }}>
                <TextInput
                  value={serverDraft}
                  onChangeText={setServerDraft}
                  placeholder="https://fotbool.vercel.app"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  style={{
                    height: 40,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    backgroundColor: "rgba(0,0,0,0.4)",
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    color: colors.ink,
                  }}
                />
                <Pressable
                  onPress={() => {
                    updateServerOrigin(serverDraft.trim() || null);
                    setEditingServer(false);
                  }}
                  style={{ height: 38, borderRadius: 10, backgroundColor: colors.neon, alignItems: "center", justifyContent: "center" }}
                >
                  <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 12 }}>حفظ عنوان السيرفر</Text>
                </Pressable>
              </View>
            )}
          </GlassCard>

          <SecondaryButton label={token ? "تسجيل الخروج" : "تسجيل الدخول بحسابك"} onPress={signOut} />

          {/* App Version & Manual Update Check */}
          <Pressable
            onPress={() => void handleManualUpdateCheck()}
            disabled={checkingUpdate}
            style={{
              padding: 13,
              borderRadius: 14,
              backgroundColor: "rgba(57,255,136,0.06)",
              borderWidth: 1,
              borderColor: "rgba(57,255,136,0.22)",
              flexDirection: "row-reverse",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12.5 }}>
              {checkingUpdate ? "جاري التحقق من التحديثات..." : "التحقق من وجود تحديث الآن"}
            </Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.semi, fontSize: 12 }}>v{appVersion}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
