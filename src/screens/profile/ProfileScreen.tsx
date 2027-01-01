import React, { useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput, Linking, Alert, Modal, Image, ActivityIndicator, Keyboard, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import StadiumGlow from "@/components/StadiumGlow";
import GlassCard from "@/components/GlassCard";
import SecondaryButton from "@/components/SecondaryButton";
import SmartCrest from "@/components/SmartCrest";
import { useMainNav } from "@/navigation/hooks";
import { useAppStore } from "@/store/useAppStore";
import { checkAndApplyOtaUpdate } from "@/services/otaUpdates";
import { saveLocalFavoriteTeams } from "@/services/backgroundAlerts";
import { syncFavoriteTeamsToPushServer } from "@/services/pushNotifications";
import { colors, fonts, radius } from "@/theme/tokens";

const LEAGUE_FILTERS = [
  { id: "egypt", label: "الدوري المصري" },
  { id: "pl", label: "الدوري الإنجليزي" },
  { id: "laliga", label: "الدوري الإسباني" },
  { id: "serie-a", label: "الدوري الإيطالي" },
  { id: "bl1", label: "الدوري الألماني" },
  { id: "ligue1", label: "الدوري الفرنسي" },
  { id: "saudi", label: "دوري روشن السعودي" },
];

const FALLBACK_CLUBS: Record<string, string[]> = {
  egypt: ["الأهلي", "الزمالك", "بيراميدز", "المصري", "الاتحاد السكندري", "سيراميكا كليوباترا", "سموحة", "زد", "إنبي", "البنك الأهلي"],
  pl: ["Liverpool", "Arsenal", "Manchester City", "Chelsea", "Manchester United", "Tottenham Hotspur", "Newcastle United", "Aston Villa"],
  laliga: ["Real Madrid", "Barcelona", "Atletico Madrid", "Athletic Club", "Real Betis", "Sevilla", "Villarreal"],
  "serie-a": ["Inter", "AC Milan", "Juventus", "Napoli", "AS Roma", "Atalanta", "Lazio"],
  bl1: ["Bayern Munich", "Borussia Dortmund", "Bayer Leverkusen", "RB Leipzig"],
  ligue1: ["PSG", "Marseille", "Monaco", "Lyon", "Lille"],
  saudi: ["الهلال", "النصر", "الاتحاد", "الأهلي السعودي", "الشباب", "القادسية"],
};

const NATIONS = [
  { name: "مصر", code: "eg" }, { name: "السعودية", code: "sa" }, { name: "المغرب", code: "ma" },
  { name: "الجزائر", code: "dz" }, { name: "تونس", code: "tn" }, { name: "الأردن", code: "jo" },
  { name: "العراق", code: "iq" }, { name: "فلسطين", code: "ps" }, { name: "البرازيل", code: "br" },
  { name: "الأرجنتين", code: "ar" }, { name: "فرنسا", code: "fr" }, { name: "إسبانيا", code: "es" },
  { name: "إنجلترا", code: "gb-eng" }, { name: "ألمانيا", code: "de" }, { name: "البرتغال", code: "pt" },
];

type FavClub = { name: string; league?: string | null; logo?: string | null };
type FavNation = { name: string; code?: string | null };
type FavPlayer = { name: string; ar?: string | null; club?: string | null; photo?: string | null };
type PickerKind = "club" | "national" | "player" | null;

const norm = (s: string) => s.trim().toLowerCase();

export default function ProfileScreen() {
  const navigation = useMainNav();
  const insets = useSafeAreaInsets();
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const serverOrigin = useAppStore((s) => s.serverOrigin);
  const bookmarks = useAppStore((s) => s.bookmarks);
  const signOut = useAppStore((s) => s.signOut);

  const [kbHeight, setKbHeight] = useState(0);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const s1 = Keyboard.addListener(showEvent, (e) => setKbHeight(e.endCoordinates?.height || 0));
    const s2 = Keyboard.addListener(hideEvent, () => setKbHeight(0));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  const closePicker = () => {
    Keyboard.dismiss();
    setPicker(null);
  };
  const [picker, setPicker] = useState<PickerKind>(null);
  const [query, setQuery] = useState("");
  const [clubLeague, setClubLeague] = useState("egypt");
  const [leagueClubs, setLeagueClubs] = useState<Array<{ name: string; logo?: string | null }>>([]);
  const [loadingClubs, setLoadingClubs] = useState(false);

  const [playerLeague, setPlayerLeague] = useState("all");
  const [catalogPlayers, setCatalogPlayers] = useState<FavPlayer[]>([]);
  const [loadingPlayers, setLoadingPlayers] = useState(false);

  const [prefs, setPrefs] = useState<{
    favoriteClubs: FavClub[];
    favoriteNationalTeams: FavNation[];
    favoritePlayers: FavPlayer[];
    xp: number;
    streak: number;
  }>({
    favoriteClubs: [],
    favoriteNationalTeams: [],
    favoritePlayers: [],
    xp: user?.xp || 0,
    streak: 0,
  });

  const appVersion = Constants.expoConfig?.version || "0.3.3";
  const userKey = token ? user?.email || user?.name || "member" : "guest";
  const localStorageKey = `@fotbool_profile_prefs_v2:${userKey}`;

  // Load locally saved AsyncStorage favorites immediately, then merge with MongoDB Atlas!
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(localStorageKey)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          setPrefs((prev) => ({
            ...prev,
            favoriteClubs: Array.isArray(parsed.favoriteClubs) ? parsed.favoriteClubs : prev.favoriteClubs,
            favoriteNationalTeams: Array.isArray(parsed.favoriteNationalTeams) ? parsed.favoriteNationalTeams : prev.favoriteNationalTeams,
            favoritePlayers: Array.isArray(parsed.favoritePlayers) ? parsed.favoritePlayers : prev.favoritePlayers,
            xp: Math.max(prev.xp, Number(parsed.xp) || 0),
            streak: Math.max(prev.streak, Number(parsed.streak) || 0),
          }));
        }
      })
      .catch(() => {});

    if (!token || !userKey) return () => { active = false; };
    fetch(`${serverOrigin}/api/user-preferences?user=${encodeURIComponent(userKey)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((remote) => {
        if (!active || !remote) return;
        const clubs: FavClub[] = Array.isArray(remote.favoriteClubs)
          ? remote.favoriteClubs
          : remote.favoriteClub
            ? [remote.favoriteClub]
            : [];
        const nations: FavNation[] = Array.isArray(remote.favoriteNationalTeams)
          ? remote.favoriteNationalTeams
          : remote.favoriteNationalTeam
            ? [remote.favoriteNationalTeam]
            : [];
        const players: FavPlayer[] = Array.isArray(remote.favoritePlayers)
          ? remote.favoritePlayers
          : remote.favoritePlayer
            ? [remote.favoritePlayer]
            : [];
        setPrefs((prev) => {
          const merged = {
            ...prev,
            favoriteClubs: clubs.length ? clubs : prev.favoriteClubs,
            favoriteNationalTeams: nations.length ? nations : prev.favoriteNationalTeams,
            favoritePlayers: players.length ? players : prev.favoritePlayers,
            xp: Math.max(prev.xp, Number(remote.xp) || 0),
            streak: Math.max(prev.streak, Number(remote.streak) || 0),
          };
          void AsyncStorage.setItem(localStorageKey, JSON.stringify(merged)).catch(() => {});
          if (merged.favoriteClubs.length) {
            const names = merged.favoriteClubs.map((c) => c.name);
            void saveLocalFavoriteTeams(names);
            void syncFavoriteTeamsToPushServer(names, token);
          }
          return merged;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, userKey, serverOrigin, localStorageKey]);

  // Fetch clubs when League filter changes inside Club Picker
  useEffect(() => {
    if (picker !== "club") return;
    let active = true;
    setLoadingClubs(true);
    fetch(`${serverOrigin}/api/league-live?id=${encodeURIComponent(clubLeague)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return;
        const list = Array.isArray(d?.clubs) ? d.clubs : [];
        if (list.length) {
          setLeagueClubs(list.map((c: any) => ({ name: c.name, logo: c.logo || null })));
        } else {
          setLeagueClubs((FALLBACK_CLUBS[clubLeague] || []).map((name) => ({ name, logo: null })));
        }
      })
      .catch(() => {
        if (active) setLeagueClubs((FALLBACK_CLUBS[clubLeague] || []).map((name) => ({ name, logo: null })));
      })
      .finally(() => {
        if (active) setLoadingClubs(false);
      });
    return () => {
      active = false;
    };
  }, [picker, clubLeague, serverOrigin]);

  // Fetch players when searching/filtering inside Player Picker
  useEffect(() => {
    if (picker !== "player") return;
    let active = true;
    setLoadingPlayers(true);
    const t = setTimeout(() => {
      const params = new URLSearchParams({ mode: "leagues", limit: "30", sort: "stars" });
      if (query.trim()) params.set("q", query.trim());
      if (playerLeague !== "all") params.set("league", playerLeague);
      fetch(`${serverOrigin}/api/players/catalog?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!active) return;
          const items = Array.isArray(d?.items) ? d.items : [];
          setCatalogPlayers(
            items.map((p: any) => ({
              name: p.name,
              ar: p.arabicName || p.name,
              club: p.clubName || null,
              photo: p.photo || null,
            }))
          );
        })
        .catch(() => {
          if (active) setCatalogPlayers([]);
        })
        .finally(() => {
          if (active) setLoadingPlayers(false);
        });
    }, 220);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [picker, query, playerLeague, serverOrigin]);

  const persistPrefs = (patch: Partial<typeof prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void AsyncStorage.setItem(localStorageKey, JSON.stringify(next)).catch(() => {});
      if (patch.favoriteClubs) {
        const names = patch.favoriteClubs.map((c) => c.name);
        void saveLocalFavoriteTeams(names);
        void syncFavoriteTeamsToPushServer(names, token);
      }
      if (token && userKey) {
        fetch(`${serverOrigin}/api/user-preferences`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ user: userKey, ...patch }),
        }).catch(() => {});
      }
      return next;
    });
  };

  const toggleClub = (club: FavClub) => {
    const exists = prefs.favoriteClubs.some((c) => norm(c.name) === norm(club.name));
    const next = exists
      ? prefs.favoriteClubs.filter((c) => norm(c.name) !== norm(club.name))
      : [...prefs.favoriteClubs, club];
    persistPrefs({ favoriteClubs: next });
  };

  const toggleNation = (nat: FavNation) => {
    const exists = prefs.favoriteNationalTeams.some((n) => norm(n.name) === norm(nat.name));
    const next = exists
      ? prefs.favoriteNationalTeams.filter((n) => norm(n.name) !== norm(nat.name))
      : [...prefs.favoriteNationalTeams, nat];
    persistPrefs({ favoriteNationalTeams: next });
  };

  const togglePlayer = (pl: FavPlayer) => {
    const exists = prefs.favoritePlayers.some((p) => norm(p.name) === norm(pl.name));
    const next = exists
      ? prefs.favoritePlayers.filter((p) => norm(p.name) !== norm(pl.name))
      : [...prefs.favoritePlayers, pl];
    persistPrefs({ favoritePlayers: next });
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
    if (!q) return leagueClubs;
    return leagueClubs.filter((c) => c.name.toLowerCase().includes(q));
  }, [leagueClubs, query]);

  const filteredNations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NATIONS;
    return NATIONS.filter((n) => n.name.toLowerCase().includes(q));
  }, [query]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 130, gap: 16 }} showsVerticalScrollIndicator={false}>
          {/* Identity Hero */}
          <LinearGradient
            colors={[colors.heroStart, colors.heroEnd]}
            style={{
              borderRadius: 22,
              padding: 20,
              borderWidth: 1,
              borderColor: colors.glassBorder,
              alignItems: "center",
              gap: 8,
            }}
          >
            <LinearGradient colors={[colors.neon, colors.gold]} style={{ width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" }}>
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
              <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceStrong, overflow: "hidden", flexDirection: "row-reverse" }}>
                <LinearGradient colors={[colors.neon, colors.neonDim]} style={{ width: `${progress}%`, height: "100%" }} />
              </View>
            </View>
          </LinearGradient>

          {/* Theme Switcher Card (Dark / Light Mode) */}
          <GlassCard>
            <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10 }}>
                <Ionicons name={themeMode === "light" ? "sunny" : "moon"} size={20} color={themeMode === "light" ? colors.gold : colors.neon} />
                <View>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14, textAlign: "right" }}>مظهر التطبيق</Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                    {themeMode === "light" ? "الوضع النهاري مفعّل" : "الوضع الليلي مفعّل"}
                  </Text>
                </View>
              </View>
              <View
                style={{
                  flexDirection: "row-reverse",
                  backgroundColor: colors.surface,
                  borderRadius: radius.pill,
                  padding: 3,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  gap: 4,
                }}
              >
                <Pressable
                  onPress={() => setThemeMode("dark")}
                  style={{
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    gap: 5,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: radius.pill,
                    backgroundColor: themeMode === "dark" ? colors.neon : "transparent",
                  }}
                >
                  <Ionicons name="moon" size={13} color={themeMode === "dark" ? colors.onAccent : colors.muted} />
                  <Text style={{ color: themeMode === "dark" ? colors.onAccent : colors.muted, fontFamily: fonts.extra, fontSize: 11.5 }}>ليلي</Text>
                </Pressable>
                <Pressable
                  onPress={() => setThemeMode("light")}
                  style={{
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    gap: 5,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: radius.pill,
                    backgroundColor: themeMode === "light" ? colors.neon : "transparent",
                  }}
                >
                  <Ionicons name="sunny" size={13} color={themeMode === "light" ? colors.onAccent : colors.muted} />
                  <Text style={{ color: themeMode === "light" ? colors.onAccent : colors.muted, fontFamily: fonts.extra, fontSize: 11.5 }}>نهاري</Text>
                </Pressable>
              </View>
            </View>
          </GlassCard>

          {/* Multi-Select Synced Favorites */}
          <GlassCard accent="neon">
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right", marginBottom: 12 }}>
              مفضلاتي الكروية (اختيار متعدد متزامن مع الويب)
            </Text>

            <View style={{ gap: 14 }}>
              {/* Clubs */}
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5 }}>
                    أنديتي المفضلة ({prefs.favoriteClubs.length})
                  </Text>
                  <Pressable onPress={() => { setQuery(""); setPicker("club"); }}>
                    <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 12.5 }}>+ إضافة نادي</Text>
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 7 }}>
                  {prefs.favoriteClubs.length === 0 ? (
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12 }}>لم تختر أي نادي بعد</Text>
                  ) : (
                    prefs.favoriteClubs.map((c) => (
                      <Pressable
                        key={c.name}
                        onPress={() => toggleClub(c)}
                        style={{
                          flexDirection: "row-reverse",
                          alignItems: "center",
                          gap: 6,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: radius.pill,
                          backgroundColor: "rgba(57,255,136,0.12)",
                          borderWidth: 1,
                          borderColor: "rgba(57,255,136,0.35)",
                        }}
                      >
                        <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>{c.name}</Text>
                        <Ionicons name="close" size={14} color={colors.muted} />
                      </Pressable>
                    ))
                  )}
                </View>
              </View>

              {/* National Teams */}
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5 }}>
                    منتخباتي المفضلة ({prefs.favoriteNationalTeams.length})
                  </Text>
                  <Pressable onPress={() => { setQuery(""); setPicker("national"); }}>
                    <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 12.5 }}>+ إضافة منتخب</Text>
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 7 }}>
                  {prefs.favoriteNationalTeams.length === 0 ? (
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12 }}>لم تختر أي منتخب بعد</Text>
                  ) : (
                    prefs.favoriteNationalTeams.map((n) => (
                      <Pressable
                        key={n.name}
                        onPress={() => toggleNation(n)}
                        style={{
                          flexDirection: "row-reverse",
                          alignItems: "center",
                          gap: 6,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: radius.pill,
                          backgroundColor: "rgba(241,199,102,0.12)",
                          borderWidth: 1,
                          borderColor: "rgba(241,199,102,0.35)",
                        }}
                      >
                        {n.code ? <Image source={{ uri: `https://flagcdn.com/w40/${n.code}.png` }} style={{ width: 18, height: 12, borderRadius: 2 }} /> : null}
                        <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>{n.name}</Text>
                        <Ionicons name="close" size={14} color={colors.muted} />
                      </Pressable>
                    ))
                  )}
                </View>
              </View>

              {/* Players */}
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5 }}>
                    لاعبيّ المفضلون ({prefs.favoritePlayers.length})
                  </Text>
                  <Pressable onPress={() => { setQuery(""); setPicker("player"); }}>
                    <Text style={{ color: "#38BDF8", fontFamily: fonts.extra, fontSize: 12.5 }}>+ إضافة لاعب</Text>
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 7 }}>
                  {prefs.favoritePlayers.length === 0 ? (
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12 }}>لم تختر أي لاعب بعد</Text>
                  ) : (
                    prefs.favoritePlayers.map((p) => (
                      <Pressable
                        key={p.name}
                        onPress={() => togglePlayer(p)}
                        style={{
                          flexDirection: "row-reverse",
                          alignItems: "center",
                          gap: 6,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: radius.pill,
                          backgroundColor: "rgba(56,189,248,0.12)",
                          borderWidth: 1,
                          borderColor: "rgba(56,189,248,0.35)",
                        }}
                      >
                        <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>{p.ar || p.name}</Text>
                        <Ionicons name="close" size={14} color={colors.muted} />
                      </Pressable>
                    ))
                  )}
                </View>
              </View>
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
              { label: "الدوريات والبطولات (30+)", icon: "trophy-outline" as const, onPress: () => navigation.navigate("Leagues") },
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

        {/* Multi-Select Picker Modal with League Filter */}
        <Modal visible={picker !== null} transparent animationType="slide" onRequestClose={closePicker}>
          <Pressable
            onPress={closePicker}
            style={{
              flex: 1,
              backgroundColor: "rgba(0,0,0,0.75)",
              justifyContent: "flex-end",
              paddingBottom: kbHeight > 0 ? kbHeight : 0,
            }}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={{
                backgroundColor: colors.pitchSoft,
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                padding: 18,
                paddingBottom: kbHeight > 0 ? 12 : Math.max(insets.bottom, 18),
                maxHeight: kbHeight > 0 ? "72%" : "82%",
                gap: 12,
              }}
            >
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16 }}>
                  {picker === "club" ? "اختر أنديتك المفضلة" : picker === "national" ? "اختر منتخباتك المفضلة" : "اختر لاعبيك المفضلين"}
                </Text>
                <Pressable onPress={closePicker} style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10, backgroundColor: colors.neon }}>
                  <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 12 }}>تم</Text>
                </Pressable>
              </View>

              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="ابحث بالاسم..."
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

              {/* League Filter Pills for Clubs & Players */}
              {(picker === "club" || picker === "player") && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  style={{ flexGrow: 0, minHeight: 42 }}
                  contentContainerStyle={{ gap: 8, flexDirection: "row-reverse", alignItems: "center", paddingVertical: 2 }}
                >
                  {(picker === "player" ? [{ id: "all", label: "كل الدوريات" }, ...LEAGUE_FILTERS] : LEAGUE_FILTERS).map((lg) => {
                    const active = picker === "club" ? clubLeague === lg.id : playerLeague === lg.id;
                    return (
                      <Pressable
                        key={lg.id}
                        onPress={() => (picker === "club" ? setClubLeague(lg.id) : setPlayerLeague(lg.id))}
                        style={{
                          height: 36,
                          paddingHorizontal: 14,
                          borderRadius: radius.pill,
                          backgroundColor: active ? colors.neon : colors.card,
                          borderWidth: 1,
                          borderColor: active ? colors.neon : colors.cardBorder,
                          justifyContent: "center",
                          alignItems: "center",
                        }}
                      >
                        <Text style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.bold, fontSize: 12, lineHeight: 20 }}>
                          {lg.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}

              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
                {picker === "club" &&
                  (loadingClubs ? (
                    <ActivityIndicator color={colors.neon} style={{ marginVertical: 20 }} />
                  ) : (
                    filteredClubs.map((c) => {
                      const sel = prefs.favoriteClubs.some((x) => norm(x.name) === norm(c.name));
                      return (
                        <Pressable
                          key={c.name}
                          onPress={() => toggleClub({ name: c.name, league: clubLeague, logo: c.logo })}
                          style={{
                            flexDirection: "row-reverse",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: 13,
                            borderRadius: 12,
                            backgroundColor: sel ? "rgba(57,255,136,0.16)" : colors.card,
                            borderWidth: 1,
                            borderColor: sel ? colors.neon : colors.cardBorder,
                          }}
                        >
                          <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10 }}>
                            <SmartCrest uri={c.logo} name={c.name} size={24} />
                            <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14 }}>{c.name}</Text>
                          </View>
                          {sel && <Ionicons name="checkmark-circle" size={20} color={colors.neon} />}
                        </Pressable>
                      );
                    })
                  ))}

                {picker === "national" &&
                  filteredNations.map((n) => {
                    const sel = prefs.favoriteNationalTeams.some((x) => norm(x.name) === norm(n.name));
                    return (
                      <Pressable
                        key={n.name}
                        onPress={() => toggleNation({ name: n.name, code: n.code })}
                        style={{
                          flexDirection: "row-reverse",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: 13,
                          borderRadius: 12,
                          backgroundColor: sel ? "rgba(241,199,102,0.16)" : colors.card,
                          borderWidth: 1,
                          borderColor: sel ? colors.gold : colors.cardBorder,
                        }}
                      >
                        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10 }}>
                          {n.code ? <Image source={{ uri: `https://flagcdn.com/w40/${n.code}.png` }} style={{ width: 24, height: 16, borderRadius: 3 }} /> : null}
                          <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14 }}>{n.name}</Text>
                        </View>
                        {sel && <Ionicons name="checkmark-circle" size={20} color={colors.gold} />}
                      </Pressable>
                    );
                  })}

                {picker === "player" &&
                  (loadingPlayers ? (
                    <ActivityIndicator color={colors.neon} style={{ marginVertical: 20 }} />
                  ) : (
                    catalogPlayers.map((p) => {
                      const sel = prefs.favoritePlayers.some((x) => norm(x.name) === norm(p.name));
                      return (
                        <Pressable
                          key={`${p.name}-${p.club || ""}`}
                          onPress={() => togglePlayer(p)}
                          style={{
                            flexDirection: "row-reverse",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: 13,
                            borderRadius: 12,
                            backgroundColor: sel ? "rgba(56,189,248,0.16)" : colors.card,
                            borderWidth: 1,
                            borderColor: sel ? "#38BDF8" : colors.cardBorder,
                          }}
                        >
                          <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13.5 }}>
                            {p.ar || p.name} {p.club ? `· ${p.club}` : ""}
                          </Text>
                          {sel && <Ionicons name="checkmark-circle" size={20} color="#38BDF8" />}
                        </Pressable>
                      );
                    })
                  ))}
              </ScrollView>
            </Pressable>
          </Pressable>
        </Modal>
      </SafeAreaView>
    </View>
  );
}
