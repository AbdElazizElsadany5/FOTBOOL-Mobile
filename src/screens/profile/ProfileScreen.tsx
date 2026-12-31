import React, { useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput, Linking, Alert, Modal, Image } from "react-native";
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

const CLUBS = [
  "الأهلي", "الزمالك", "بيراميدز", "المصري", "الاتحاد السكندري", "سيراميكا كليوباترا",
  "Real Madrid", "Barcelona", "Liverpool", "Manchester City", "Arsenal", "Chelsea",
  "Manchester United", "Tottenham Hotspur", "Bayern Munich", "PSG", "Inter", "AC Milan",
  "Juventus", "Napoli", "الهلال", "النصر", "الاتحاد", "الأهلي السعودي",
];

const NATIONS = [
  { name: "مصر", code: "eg" }, { name: "السعودية", code: "sa" }, { name: "المغرب", code: "ma" },
  { name: "الجزائر", code: "dz" }, { name: "تونس", code: "tn" }, { name: "الأردن", code: "jo" },
  { name: "العراق", code: "iq" }, { name: "فلسطين", code: "ps" }, { name: "البرازيل", code: "br" },
  { name: "الأرجنتين", code: "ar" }, { name: "فرنسا", code: "fr" }, { name: "إسبانيا", code: "es" },
  { name: "إنجلترا", code: "gb-eng" }, { name: "ألمانيا", code: "de" }, { name: "البرتغال", code: "pt" },
];

const PLAYERS = [
  { name: "Mohamed Salah", ar: "محمد صلاح", club: "Liverpool" },
  { name: "Omar Marmoush", ar: "عمر مرموش", club: "Tottenham Hotspur" },
  { name: "Kylian Mbappé", ar: "كيليان مبابي", club: "Real Madrid" },
  { name: "Lamine Yamal", ar: "لامين يامال", club: "Barcelona" },
  { name: "Lionel Messi", ar: "ليونيل ميسي", club: "Inter Miami" },
  { name: "Cristiano Ronaldo", ar: "كريستيانو رونالدو", club: "Al Nassr" },
  { name: "Erling Haaland", ar: "إيرلينغ هالاند", club: "Manchester City" },
  { name: "Vinícius Júnior", ar: "فينيسيوس جونيور", club: "Real Madrid" },
  { name: "Jude Bellingham", ar: "جود بيلينغهام", club: "Real Madrid" },
  { name: "Pedri", ar: "بيدري", club: "Barcelona" },
  { name: "Harry Kane", ar: "هاري كين", club: "Bayern Munich" },
  { name: "Emam Ashour", ar: "إمام عاشور", club: "Al Ahly" },
  { name: "Zizo", ar: "زيزو", club: "Al Ahly" },
];

type PickerKind = "club" | "national" | "player" | null;

export default function ProfileScreen() {
  const navigation = useMainNav();
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const serverOrigin = useAppStore((s) => s.serverOrigin);
  const bookmarks = useAppStore((s) => s.bookmarks);
  const signOut = useAppStore((s) => s.signOut);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [picker, setPicker] = useState<PickerKind>(null);
  const [query, setQuery] = useState("");
  const [prefs, setPrefs] = useState<{
    favoriteClub: { name: string } | null;
    favoriteNationalTeam: { name: string; code?: string | null } | null;
    favoritePlayer: { name: string; club?: string | null } | null;
    xp: number;
    streak: number;
  }>({
    favoriteClub: null,
    favoriteNationalTeam: null,
    favoritePlayer: null,
    xp: user?.xp || 0,
    streak: 0,
  });

  const appVersion = Constants.expoConfig?.version || "0.3.2";
  const userKey = token ? user?.email || user?.name || "member" : "guest";

  // Sync favorites & XP with the exact same MongoDB Atlas endpoint as Web!
  useEffect(() => {
    if (!token || !userKey) return;
    fetch(`${serverOrigin}/api/user-preferences?user=${encodeURIComponent(userKey)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((remote) => {
        if (!remote) return;
        setPrefs((prev) => ({
          ...prev,
          favoriteClub: remote.favoriteClub ?? prev.favoriteClub,
          favoriteNationalTeam: remote.favoriteNationalTeam ?? prev.favoriteNationalTeam,
          favoritePlayer: remote.favoritePlayer ?? prev.favoritePlayer,
          xp: Math.max(prev.xp, Number(remote.xp) || 0),
          streak: Math.max(prev.streak, Number(remote.streak) || 0),
        }));
      })
      .catch(() => {});
  }, [token, userKey, serverOrigin]);

  const savePref = async (patch: Partial<typeof prefs>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
    setPicker(null);
    setQuery("");
    if (token && userKey) {
      fetch(`${serverOrigin}/api/user-preferences`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: userKey, ...patch }),
      }).catch(() => {});
    }
  };

  const handleManualUpdateCheck = async () => {
    setCheckingUpdate(true);
    try {
      const otaApplied = await checkAndApplyOtaUpdate(false);
      if (otaApplied) return;
      const res = await fetch(`${serverOrigin}/api/site-settings`, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error();
      const json = await res.json();
      const latest = String(json?.data?.apkVersion || "").trim();
      const url = String(json?.data?.apkDownloadUrl || "").trim();
      if (latest && latest !== appVersion && /^https?:\/\//i.test(url)) {
        Alert.alert(`تحديث جديد متاح (v${latest})`, "يوجد إصدار أحدث جاهز للتحميل الآن.", [
          { text: "لاحقاً", style: "cancel" },
          { text: "تحديث الآن", onPress: () => void Linking.openURL(url) },
        ]);
      } else {
        Alert.alert("التطبيق محدّث ✓", `أنت تستخدم أحدث إصدار حالياً (v${appVersion}).`);
      }
    } catch {
      Alert.alert("تعذر التحقق", "تأكد من الاتصال بالإنترنت وحاول مرة أخرى.");
    } finally {
      setCheckingUpdate(false);
    }
  };

  const name = user?.name || "زائر FOTBOOL";
  const handle = user?.email || (token ? "@member" : "سجّل الدخول لمزامنة حسابك");
  const isAdmin = Boolean(token && (user?.role === "admin" || user?.email === "zizoelsadany5@gmail.com"));
  const xp = Math.max(prefs.xp, user?.xp || 0);
  const level = Math.floor(xp / 250) + 1;
  const progress = Math.min(((xp % 250) / 250) * 100, 100);

  const filteredClubs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CLUBS;
    const hits = CLUBS.filter((c) => c.toLowerCase().includes(q));
    return hits.length ? hits : [query.trim()];
  }, [query]);

  const filteredNations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NATIONS;
    const hits = NATIONS.filter((n) => n.name.toLowerCase().includes(q));
    return hits.length ? hits : [{ name: query.trim(), code: "" }];
  }, [query]);

  const filteredPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PLAYERS;
    const hits = PLAYERS.filter((p) => p.name.toLowerCase().includes(q) || p.ar.toLowerCase().includes(q));
    return hits.length ? hits : [{ name: query.trim(), ar: query.trim(), club: "" }];
  }, [query]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 130, gap: 16 }} showsVerticalScrollIndicator={false}>
          {/* Identity Hero */}
          <LinearGradient
            colors={["rgba(18, 34, 24, 0.96)", "rgba(9, 14, 11, 0.98)"]}
            style={{
              borderRadius: 22,
              padding: 20,
              borderWidth: 1,
              borderColor: "rgba(57,255,136,0.24)",
              alignItems: "center",
              gap: 8,
            }}
          >
            <LinearGradient colors={[colors.neon, colors.gold]} style={{ width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: colors.pitchSoft, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 34 }}>{name.charAt(0).toUpperCase()}</Text>
              </View>
            </LinearGradient>
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 21 }}>{name}</Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12.5 }}>{handle}</Text>

            <View style={{ width: "100%", marginTop: 8, gap: 6 }}>
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-between" }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13 }}>المستوى {level}</Text>
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 13 }}>{xp} XP</Text>
              </View>
              <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden", flexDirection: "row-reverse" }}>
                <LinearGradient colors={[colors.neon, colors.neonDim]} style={{ width: `${progress}%`, height: "100%" }} />
              </View>
            </View>
          </LinearGradient>

          {/* Synced Favorites Section */}
          <GlassCard accent="neon">
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right", marginBottom: 12 }}>
              مفضلاتي الكروية (متزامنة مع الويب)
            </Text>
            <View style={{ gap: 10 }}>
              {/* Favorite Club */}
              <Pressable
                onPress={() => setPicker("club")}
                style={{
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: "rgba(255,255,255,0.04)",
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                }}
              >
                <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10 }}>
                  <Ionicons name="shield-half" size={20} color={colors.neon} />
                  <View>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>النادي المفضل</Text>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14, textAlign: "right" }}>
                      {prefs.favoriteClub?.name || "اضغط للاختيار"}
                    </Text>
                  </View>
                </View>
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12 }}>تغيير</Text>
              </Pressable>

              {/* Favorite National Team */}
              <Pressable
                onPress={() => setPicker("national")}
                style={{
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: "rgba(255,255,255,0.04)",
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                }}
              >
                <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10 }}>
                  {prefs.favoriteNationalTeam?.code ? (
                    <Image
                      source={{ uri: `https://flagcdn.com/w80/${prefs.favoriteNationalTeam.code}.png` }}
                      style={{ width: 26, height: 18, borderRadius: 4 }}
                    />
                  ) : (
                    <Ionicons name="flag" size={20} color={colors.gold} />
                  )}
                  <View>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>المنتخب المفضل</Text>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14, textAlign: "right" }}>
                      {prefs.favoriteNationalTeam?.name || "اضغط للاختيار"}
                    </Text>
                  </View>
                </View>
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12 }}>تغيير</Text>
              </Pressable>

              {/* Favorite Player */}
              <Pressable
                onPress={() => setPicker("player")}
                style={{
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: "rgba(255,255,255,0.04)",
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                }}
              >
                <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10 }}>
                  <Ionicons name="person" size={20} color="#38BDF8" />
                  <View>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>اللاعب المفضل</Text>
                    <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14, textAlign: "right" }}>
                      {prefs.favoritePlayer?.name || "اضغط للاختيار"}
                    </Text>
                  </View>
                </View>
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12 }}>تغيير</Text>
              </Pressable>
            </View>
          </GlassCard>

          {isAdmin && (
            <Pressable onPress={() => navigation.navigate("Admin")}>
              <GlassCard accent="gold">
                <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
                  <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12 }}>
                    <Ionicons name="shield-checkmark" size={24} color={colors.gold} />
                    <View>
                      <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 14.5, textAlign: "right" }}>لوحة الإدارة ومراقبة الـ APIs</Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11.5, textAlign: "right" }}>إدارة المنصة والتطبيق والإشعارات</Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-back" size={19} color={colors.gold} />
                </View>
              </GlassCard>
            </Pressable>
          )}

          {/* Quick Shortcuts */}
          <View style={{ gap: 9 }}>
            {[
              { label: "المحلل الذكي AI", icon: "sparkles-outline" as const, onPress: () => navigation.navigate("AiAnalyst") },
              { label: "مركز التوقعات", icon: "locate-outline" as const, onPress: () => navigation.navigate("Predictions") },
              { label: "ألعاب وتحديات (+76 ألف سؤال)", icon: "game-controller-outline" as const, onPress: () => navigation.navigate("Games") },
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
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13.5 }}>{row.label}</Text>
                </View>
                <Ionicons name="chevron-back" size={18} color={colors.muted} />
              </Pressable>
            ))}
          </View>

          <SecondaryButton label={token ? "تسجيل الخروج" : "تسجيل الدخول بحسابك"} onPress={signOut} />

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

        {/* Favorites Picker Modal */}
        <Modal visible={picker !== null} transparent animationType="slide" onRequestClose={() => setPicker(null)}>
          <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" }}>
            <View style={{ backgroundColor: colors.pitchSoft, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: "75%", gap: 12 }}>
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16 }}>
                  {picker === "club" ? "اختر ناديك المفضل" : picker === "national" ? "اختر منتخبك المفضل" : "اختر لاعبك المفضل"}
                </Text>
                <Pressable onPress={() => setPicker(null)}>
                  <Ionicons name="close" size={24} color={colors.muted} />
                </Pressable>
              </View>

              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="ابحث هنا..."
                placeholderTextColor={colors.muted}
                style={{
                  height: 44,
                  borderRadius: 12,
                  paddingHorizontal: 14,
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  color: colors.ink,
                  textAlign: "right",
                  fontFamily: fonts.medium,
                }}
              />

              <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 20 }}>
                {picker === "club" &&
                  filteredClubs.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => void savePref({ favoriteClub: { name: c } })}
                      style={{ padding: 13, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder }}
                    >
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14, textAlign: "right" }}>{c}</Text>
                    </Pressable>
                  ))}

                {picker === "national" &&
                  filteredNations.map((n) => (
                    <Pressable
                      key={n.name}
                      onPress={() => void savePref({ favoriteNationalTeam: { name: n.name, code: n.code || null } })}
                      style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10, padding: 13, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder }}
                    >
                      {n.code ? <Image source={{ uri: `https://flagcdn.com/w40/${n.code}.png` }} style={{ width: 24, height: 16, borderRadius: 3 }} /> : null}
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14 }}>{n.name}</Text>
                    </Pressable>
                  ))}

                {picker === "player" &&
                  filteredPlayers.map((p) => (
                    <Pressable
                      key={p.name}
                      onPress={() => void savePref({ favoritePlayer: { name: p.name, club: p.club || null } })}
                      style={{ padding: 13, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder }}
                    >
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14, textAlign: "right" }}>
                        {p.ar} {p.club ? `· ${p.club}` : ""}
                      </Text>
                    </Pressable>
                  ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </View>
  );
}
