import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import GlassCard from "@/components/GlassCard";
import ScreenTopBar from "@/components/ScreenTopBar";
import { colors, fonts, radius } from "@/theme/tokens";
import { useAppStore } from "@/store/useAppStore";
import { mobileAdminApi, type ApiHealthSnapshot } from "@/services/api";
import { showLocalSystemNotification } from "@/services/backgroundAlerts";

type AdminTab = "soc" | "apis" | "swot" | "users" | "news" | "logs";

const SWOT_BLOCKS = [
  {
    title: "نقاط القوة (S)",
    color: "#39FF88",
    items: [
      "منصة موحّدة (ويب + موبايل + MongoDB Atlas مشترك).",
      "دمج عدة APIs حية (GOAL / Football-Data / ESPN / BSD).",
      "مركز أمان SOC وتحديثات OTA سريعة بدون إعادة تحميل APK.",
    ],
  },
  {
    title: "نقاط الضعف (W)",
    color: "#F1C766",
    items: [
      "حدود الطلبات المجانية لبعض مصادر البيانات الخارجية.",
      "إشعارات الخلفية بدون Firebase محدودة بفاصل أندرويد ~15 دقيقة.",
    ],
  },
  {
    title: "الفرص (O)",
    color: "#38BDF8",
    items: [
      "رفع نسخة AAB خفيفة (~35 ميجا) على Google Play.",
      "توسيع المحتوى الذكي مع Gemini AI ومجتمع الجماهير.",
    ],
  },
  {
    title: "التهديدات (T)",
    color: "#FF7B7B",
    items: [
      "تغيّر سياسات الـ APIs أو ارتفاع تكلفة الباقات عند النمو.",
      "حقوق الصور التجارية للأندية والأخبار — الاعتماد على مصادر مرخّصة.",
    ],
  },
];

const STATUS_META: Record<string, { label: string; color: string; bg: string; border: string }> = {
  online: { label: "شغّال", color: "#39FF88", bg: "rgba(57,255,136,0.14)", border: "rgba(57,255,136,0.38)" },
  degraded: { label: "تحذير", color: "#F1C766", bg: "rgba(241,199,102,0.16)", border: "rgba(241,199,102,0.42)" },
  offline: { label: "متوقف", color: "#FF7B7B", bg: "rgba(239,68,68,0.16)", border: "rgba(239,68,68,0.42)" },
  unconfigured: { label: "غير مربوط", color: "#CBD5E1", bg: "rgba(148,163,184,0.14)", border: "rgba(148,163,184,0.3)" },
};

export default function AdminScreen() {
  const user = useAppStore((s) => s.user);
  const token = useAppStore((s) => s.token);
  const serverOrigin = useAppStore((s) => s.serverOrigin);

  const [tab, setTab] = useState<AdminTab>("soc");
  const [socOverview, setSocOverview] = useState<any>(null);
  const [socAudit, setSocAudit] = useState<any>(null);
  const [testingNotif, setTestingNotif] = useState(false);
  const [health, setHealth] = useState<ApiHealthSnapshot | null>(null);
  const [stats, setStats] = useState<{ totalUsers: number; activeMatches: number; totalNews: number; totalRevenue: number } | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [news, setNews] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [newsTitle, setNewsTitle] = useState("");
  const [newsSummary, setNewsSummary] = useState("");

  const [loading, setLoading] = useState(true);
  const [checkingApis, setCheckingApis] = useState(false);
  const [fantasyEnabled, setFantasyEnabled] = useState(true);
  const [togglingFantasy, setTogglingFantasy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const isAdmin = Boolean(token && user?.role === "admin");

  const loadAll = useCallback(
    async (refreshApis = false) => {
      if (!isAdmin) {
        setLoading(false);
        return;
      }
      if (refreshApis) setCheckingApis(true);
      else setLoading(true);
      setError("");
      try {
        const [h, st, us, nw, lg, siteCfg, socOv, socAu] = await Promise.all([
          mobileAdminApi.getApiHealth(refreshApis).catch(() => null),
          mobileAdminApi.getStats().catch(() => null),
          mobileAdminApi.getUsers(search).catch(() => []),
          mobileAdminApi.getNews().catch(() => []),
          mobileAdminApi.getLogs().catch(() => []),
          mobileAdminApi.getSiteSettings().catch(() => null),
          token
            ? fetch(`${serverOrigin}/api/admin/soc/overview`, { headers: { Authorization: `Bearer ${token}` } })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null),
          token
            ? fetch(`${serverOrigin}/api/admin/soc-audit`, { headers: { Authorization: `Bearer ${token}` } })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null),
        ]);
        if (socOv) setSocOverview(socOv?.data ?? socOv);
        if (socAu) setSocAudit(socAu);
        if (h) setHealth(h);
        if (st) setStats(st);
        if (siteCfg) setFantasyEnabled(siteCfg.fantasyEnabled);
        setUsers(Array.isArray(us) ? us : []);
        setNews(Array.isArray(nw) ? nw : []);
        setLogs(Array.isArray(lg) ? lg : []);
        if (refreshApis) setNotice("تم تحديث فحص جميع الـ APIs بنجاح ✓");
      } catch (err: any) {
        setError(err?.message || "تعذر تحميل بيانات الإدارة");
      } finally {
        setLoading(false);
        setCheckingApis(false);
      }
    },
    [isAdmin, search]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const handleToggleFantasy = async () => {
    setTogglingFantasy(true);
    setError("");
    setNotice("");
    try {
      const updated = await mobileAdminApi.updateSiteSettings({ fantasyEnabled: !fantasyEnabled });
      setFantasyEnabled(updated.fantasyEnabled);
      setNotice(updated.fantasyEnabled ? "تم تفعيل الفانتازي للجمهور ✓" : "تم إيقاف الفانتازي (Coming Soon) ✓");
    } catch (err: any) {
      setError(err?.message || "تعذر تحديث حالة الفانتازي");
    } finally {
      setTogglingFantasy(false);
    }
  };

  const handleToggleBan = async (u: any) => {
    try {
      const updated = await mobileAdminApi.updateUserStatus(u._id, { banned: !u.banned });
      setUsers((prev) => prev.map((x) => (x._id === u._id ? updated : x)));
      setNotice(u.banned ? `تم فك الحظر عن ${u.name}` : `تم حظر ${u.name}`);
    } catch (err: any) {
      setError(err?.message || "فشل تحديث المستخدم");
    }
  };

  const handleToggleRole = async (u: any) => {
    try {
      const nextRole = u.role === "admin" ? "user" : "admin";
      const updated = await mobileAdminApi.updateUserStatus(u._id, { role: nextRole });
      setUsers((prev) => prev.map((x) => (x._id === u._id ? updated : x)));
      setNotice(`تم تغيير صلاحية ${u.name} إلى ${nextRole}`);
    } catch (err: any) {
      setError(err?.message || "فشل تحديث الصلاحية");
    }
  };

  const handlePublishNews = async () => {
    if (!newsTitle.trim() || !newsSummary.trim()) return;
    try {
      const created = await mobileAdminApi.createNews({
        title: newsTitle.trim(),
        summary: newsSummary.trim(),
        category: "أخبار عالمية",
      });
      setNews((prev) => [created, ...prev]);
      setNewsTitle("");
      setNewsSummary("");
      setNotice("تم نشر الخبر في الويب والموبايل بنجاح ✓");
    } catch (err: any) {
      setError(err?.message || "فشل نشر الخبر");
    }
  };

  const handleDeleteNews = async (id: string) => {
    try {
      await mobileAdminApi.deleteNews(id);
      setNews((prev) => prev.filter((n) => (n._id || n.id) !== id));
      setNotice("تم حذف الخبر.");
    } catch (err: any) {
      setError(err?.message || "فشل حذف الخبر");
    }
  };

  if (!isAdmin) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pitch }}>
        <StadiumGlow variant="gold" />
        <SafeAreaView style={{ flex: 1 }}>
          <ScreenTopBar title="لوحة الإدارة" />
          <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 28, gap: 12 }}>
            <Ionicons name="shield-outline" size={48} color={colors.gold} />
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 20, textAlign: "center" }}>
              منطقة مخصصة لمديري النظام
            </Text>
            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, textAlign: "center", lineHeight: 22 }}>
              يرجى تسجيل الدخول بحساب يحمل صلاحية مدير النظام (admin) لعرض حالة الـ APIs وإدارة المنصة.
            </Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title="لوحة الإدارة ومراقبة الـ APIs" />

        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={checkingApis} onRefresh={() => void loadAll(true)} tintColor={colors.neon} />}
        >
          {/* Top KPI Summary */}
          <GlassCard accent="neon">
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <View>
                <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, textAlign: "right" }}>
                  السيرفر الموحّد (ويب + موبايل)
                </Text>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 14, textAlign: "right" }}>
                  {health?.serverOrigin || serverOrigin}
                </Text>
              </View>
              <Pressable
                onPress={() => void loadAll(true)}
                disabled={checkingApis}
                style={{
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  gap: 6,
                  backgroundColor: colors.neon,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: radius.pill,
                }}
              >
                {checkingApis ? (
                  <ActivityIndicator size="small" color={colors.pitch} />
                ) : (
                  <Ionicons name="pulse" size={16} color={colors.pitch} />
                )}
                <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 12 }}>فحص الـ APIs</Text>
              </Pressable>
            </View>

            <View style={{ flexDirection: "row-reverse", gap: 8 }}>
              <View style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center" }}>
                <Text style={{ color: colors.neon, fontFamily: fonts.display, fontSize: 24 }}>
                  {health ? `${health.summary.online}/${health.summary.total}` : "—"}
                </Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>APIs شغالة</Text>
              </View>
              <View style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center" }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 24 }}>{stats?.totalUsers ?? "—"}</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>مستخدم</Text>
              </View>
              <View style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center" }}>
                <Text style={{ color: colors.gold, fontFamily: fonts.display, fontSize: 24 }}>{stats?.totalNews ?? "—"}</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>خبر</Text>
              </View>
            </View>
          </GlassCard>

          {/* Fantasy Coming Soon Toggle */}
          <GlassCard>
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5, textAlign: "right" }}>
                  حالة الفانتازي (الويب + الموبايل)
                </Text>
                <Text style={{ color: fantasyEnabled ? colors.neon : colors.gold, fontFamily: fonts.bold, fontSize: 11, textAlign: "right", marginTop: 2 }}>
                  {fantasyEnabled ? "● مفعّل للجمهور حالياً" : "● متوقف مؤقتاً (Coming Soon)"}
                </Text>
              </View>
              <Pressable
                onPress={() => void handleToggleFantasy()}
                disabled={togglingFantasy}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: radius.pill,
                  backgroundColor: fantasyEnabled ? "rgba(241,199,102,0.18)" : colors.neon,
                  borderWidth: 1,
                  borderColor: fantasyEnabled ? "rgba(241,199,102,0.45)" : colors.neon,
                }}
              >
                <Text style={{ color: fantasyEnabled ? colors.gold : colors.pitch, fontFamily: fonts.extra, fontSize: 11.5 }}>
                  {togglingFantasy ? "..." : fantasyEnabled ? "إيقاف (Coming Soon)" : "تفعيل الفانتازي"}
                </Text>
              </Pressable>
            </View>
          </GlassCard>

          {/* Admin Sub-Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: "row-reverse" }}>
            {(
              [
                ["soc", "الأمان SOC", "shield-outline"],
                ["apis", "حالة الـ APIs", "pulse-outline"],
                ["swot", "تحليل SWOT", "pie-chart-outline"],
                ["users", `المستخدمون (${users.length})`, "people-outline"],
                ["news", `الأخبار (${news.length})`, "newspaper-outline"],
                ["logs", "سجل النشاط", "list-outline"],
              ] as const
            ).map(([k, label, icon]) => {
              const active = tab === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setTab(k)}
                  style={{
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 14,
                    paddingVertical: 9,
                    borderRadius: radius.pill,
                    backgroundColor: active ? colors.neon : colors.card,
                    borderWidth: 1,
                    borderColor: active ? colors.neon : colors.cardBorder,
                  }}
                >
                  <Ionicons name={icon} size={15} color={active ? colors.pitch : colors.muted} />
                  <Text style={{ color: active ? colors.pitch : colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>{label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {error ? (
            <View style={{ padding: 11, borderRadius: 12, backgroundColor: "rgba(239,68,68,0.16)", borderWidth: 1, borderColor: "rgba(239,68,68,0.4)" }}>
              <Text style={{ color: "#fca5a5", fontFamily: fonts.semi, fontSize: 12, textAlign: "right" }}>{error}</Text>
            </View>
          ) : null}
          {notice ? (
            <View style={{ padding: 11, borderRadius: 12, backgroundColor: "rgba(57,255,136,0.12)", borderWidth: 1, borderColor: "rgba(57,255,136,0.35)" }}>
              <Text style={{ color: colors.neon, fontFamily: fonts.semi, fontSize: 12, textAlign: "right" }}>{notice}</Text>
            </View>
          ) : null}

          {loading ? (
            <View style={{ paddingVertical: 40, alignItems: "center", gap: 10 }}>
              <ActivityIndicator size="large" color={colors.neon} />
              <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 13 }}>جاري فحص الـ APIs وتحميل البيانات...</Text>
            </View>
          ) : null}

          {/* ── TAB 1: LIVE API HEALTH MONITOR ── */}
          {!loading && tab === "apis" && (
            <View style={{ gap: 10 }}>
              {health && (
                <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                  {[
                    { lbl: "شغّال", val: health.summary.online, color: "#39FF88" },
                    { lbl: "تحذير", val: health.summary.degraded, color: "#F1C766" },
                    { lbl: "متوقف", val: health.summary.offline, color: "#FF7B7B" },
                    { lbl: "غير مربوط", val: health.summary.unconfigured, color: "#CBD5E1" },
                  ].map((s) => (
                    <View
                      key={s.lbl}
                      style={{
                        flex: 1,
                        paddingVertical: 9,
                        borderRadius: 12,
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.cardBorder,
                        alignItems: "center",
                      }}
                    >
                      <Text style={{ color: s.color, fontFamily: fonts.display, fontSize: 22 }}>{s.val}</Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10 }}>{s.lbl}</Text>
                    </View>
                  ))}
                </View>
              )}

              {(health?.providers || []).map((p) => {
                const st = STATUS_META[p.status] || STATUS_META.unconfigured;
                return (
                  <View
                    key={p.id}
                    style={{
                      padding: 14,
                      borderRadius: 16,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: st.border,
                      gap: 8,
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 15, textAlign: "right" }}>{p.name}</Text>
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                          {p.envVar ? `${p.envVar} · ${p.configured ? "مربوط ✓" : "غير مضبوط ✕"}` : "مفتوح مجاناً بدون مفتاح API"}
                        </Text>
                      </View>
                      <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: st.bg, borderWidth: 1, borderColor: st.border }}>
                        <Text style={{ color: st.color, fontFamily: fonts.extra, fontSize: 11 }}>{st.label}</Text>
                      </View>
                    </View>

                    <Text style={{ color: "#C5D8CC", fontFamily: fonts.regular, fontSize: 12, textAlign: "right", lineHeight: 20 }}>
                      {p.role}
                    </Text>

                    <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 6 }}>
                      {p.httpStatus !== null && (
                        <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.06)" }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>HTTP {p.httpStatus}</Text>
                        </View>
                      )}
                      {p.latencyMs !== null && (
                        <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: "rgba(255,255,255,0.06)" }}>
                          <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 11 }}>{p.latencyMs} ms</Text>
                        </View>
                      )}
                      {p.quota && (
                        <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: "rgba(241,199,102,0.12)" }}>
                          <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 11 }}>{p.quota}</Text>
                        </View>
                      )}
                    </View>

                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right" }}>
                      {p.message}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          {/* ── TAB 2: USERS ── */}
          {!loading && tab === "users" && (
            <View style={{ gap: 10 }}>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="ابحث بالاسم أو البريد..."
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
              {users.map((u) => {
                const isSelf = u._id === user?.id;
                return (
                  <View
                    key={u._id}
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      gap: 10,
                    }}
                  >
                    <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
                      <View>
                        <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14, textAlign: "right" }}>{u.name}</Text>
                        <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "right" }}>{u.email}</Text>
                      </View>
                      <View
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 3,
                          borderRadius: radius.pill,
                          backgroundColor: u.role === "admin" ? "rgba(241,199,102,0.16)" : "rgba(57,255,136,0.12)",
                        }}
                      >
                        <Text style={{ color: u.role === "admin" ? colors.gold : colors.neon, fontFamily: fonts.bold, fontSize: 11 }}>
                          {u.role === "admin" ? "مدير" : "مستخدم"} · {u.banned ? "محظور" : "نشط"}
                        </Text>
                      </View>
                    </View>
                    {!isSelf && (
                      <View style={{ flexDirection: "row-reverse", gap: 8 }}>
                        <Pressable
                          onPress={() => void handleToggleRole(u)}
                          style={{ flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.06)", alignItems: "center" }}
                        >
                          <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>
                            {u.role === "admin" ? "تحويل لمستخدم" : "ترقية لمدير"}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void handleToggleBan(u)}
                          style={{
                            flex: 1,
                            paddingVertical: 8,
                            borderRadius: 10,
                            backgroundColor: u.banned ? "rgba(57,255,136,0.14)" : "rgba(239,68,68,0.16)",
                            alignItems: "center",
                          }}
                        >
                          <Text style={{ color: u.banned ? colors.neon : "#ff8585", fontFamily: fonts.bold, fontSize: 12 }}>
                            {u.banned ? "فك الحظر" : "حظر الحساب"}
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}

          {/* ── TAB 3: NEWS ── */}
          {!loading && tab === "news" && (
            <View style={{ gap: 10 }}>
              <GlassCard>
                <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14, textAlign: "right", marginBottom: 8 }}>
                  نشر خبر جديد (يظهر في الويب والموبايل)
                </Text>
                <TextInput
                  value={newsTitle}
                  onChangeText={setNewsTitle}
                  placeholder="عنوان الخبر..."
                  placeholderTextColor={colors.muted}
                  style={{
                    height: 42,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    backgroundColor: "rgba(0,0,0,0.35)",
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    color: colors.ink,
                    fontFamily: fonts.regular,
                    textAlign: "right",
                    marginBottom: 8,
                  }}
                />
                <TextInput
                  value={newsSummary}
                  onChangeText={setNewsSummary}
                  placeholder="ملخص وتفاصيل الخبر..."
                  placeholderTextColor={colors.muted}
                  multiline
                  style={{
                    minHeight: 68,
                    borderRadius: 10,
                    padding: 12,
                    backgroundColor: "rgba(0,0,0,0.35)",
                    borderWidth: 1,
                    borderColor: colors.cardBorder,
                    color: colors.ink,
                    fontFamily: fonts.regular,
                    textAlign: "right",
                    marginBottom: 10,
                  }}
                />
                <Pressable
                  onPress={() => void handlePublishNews()}
                  style={{ height: 42, borderRadius: 10, backgroundColor: colors.neon, alignItems: "center", justifyContent: "center" }}
                >
                  <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 13 }}>+ نشر الخبر الآن</Text>
                </Pressable>
              </GlassCard>

              {news.slice(0, 20).map((n) => {
                const nid = n._id || n.id;
                return (
                  <View
                    key={nid}
                    style={{
                      padding: 13,
                      borderRadius: 14,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      flexDirection: "row-reverse",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13, textAlign: "right" }} numberOfLines={2}>
                        {n.title}
                      </Text>
                      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right", marginTop: 2 }}>
                        {n.category || "أخبار"} · {n.time || ""}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => void handleDeleteNews(nid)}
                      style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: "rgba(239,68,68,0.16)" }}
                    >
                      <Text style={{ color: "#ff8585", fontFamily: fonts.bold, fontSize: 11 }}>حذف</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}

          {/* ── TAB SOC: LIVE SECURITY & TEST NOTIFICATION ── */}
          {!loading && tab === "soc" && (
            <View style={{ gap: 12 }}>
              <GlassCard accent="neon">
                <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 15, textAlign: "right", marginBottom: 8 }}>
                  مركز العمليات الأمنية (SOC)
                </Text>
                <View style={{ flexDirection: "row-reverse", gap: 8, marginBottom: 10 }}>
                  <View style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: colors.pitchSoft, alignItems: "center" }}>
                    <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 20 }}>
                      {socAudit?.score ?? "—"}
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>الجاهزية /100</Text>
                  </View>
                  <View style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: colors.pitchSoft, alignItems: "center" }}>
                    <Text style={{ color: "#ff7b7b", fontFamily: fonts.extra, fontSize: 20 }}>
                      {socOverview?.summary?.threatCount ?? 0}
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>تهديدات 24س</Text>
                  </View>
                  <View style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: colors.pitchSoft, alignItems: "center" }}>
                    <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 20 }}>
                      {socOverview?.summary?.blockedCount ?? 0}
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 10 }}>IP محظور</Text>
                  </View>
                </View>

                <Pressable
                  disabled={testingNotif}
                  onPress={async () => {
                    setTestingNotif(true);
                    try {
                      await showLocalSystemNotification(
                        "اختبار إشعارات FootballVerse",
                        "إشعار أندرويد خارجي شغّال بصوت واهتزاز بنجاح!"
                      );
                      await fetch(`${serverOrigin}/api/admin/notifications/test`, {
                        method: "POST",
                        headers: { Authorization: `Bearer ${token}` },
                      }).catch(() => {});
                      setNotice("تم إرسال الإشعار التجريبي بنجاح ✓");
                    } finally {
                      setTestingNotif(false);
                    }
                  }}
                  style={{ height: 42, borderRadius: 12, backgroundColor: colors.neon, alignItems: "center", justifyContent: "center" }}
                >
                  <Text style={{ color: "#04130A", fontFamily: fonts.extra, fontSize: 13 }}>
                    {testingNotif ? "جاري الاختبار..." : "اختبار الإشعارات الآن"}
                  </Text>
                </Pressable>
              </GlassCard>

              <GlassCard>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13.5, textAlign: "right", marginBottom: 8 }}>
                  آخر الحركات والتهديدات ({(socOverview?.recentEvents || []).length})
                </Text>
                {(socOverview?.recentEvents || []).slice(0, 15).map((ev: any) => (
                  <View key={ev._id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.06)" }}>
                    <Text style={{ color: ev.severity === "info" ? colors.ink : "#ff8585", fontFamily: fonts.bold, fontSize: 12.5, textAlign: "right" }}>
                      {ev.summary}
                    </Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10.5, textAlign: "right" }}>
                      {ev.ip} · {ev.method} {ev.path} → {ev.statusCode}
                    </Text>
                  </View>
                ))}
                {!(socOverview?.recentEvents || []).length && (
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 12, textAlign: "center" }}>
                    لا توجد تهديدات أو أحداث مسجلة بعد.
                  </Text>
                )}
              </GlassCard>
            </View>
          )}

          {/* ── TAB SWOT: STRATEGIC ANALYSIS (ADMIN ONLY) ── */}
          {!loading && tab === "swot" && (
            <View style={{ gap: 10 }}>
              {SWOT_BLOCKS.map((b) => (
                <GlassCard key={b.title}>
                  <Text style={{ color: b.color, fontFamily: fonts.extra, fontSize: 14.5, textAlign: "right", marginBottom: 6 }}>
                    {b.title}
                  </Text>
                  {b.items.map((it) => (
                    <Text key={it} style={{ color: colors.ink, fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 21, textAlign: "right" }}>
                      • {it}
                    </Text>
                  ))}
                </GlassCard>
              ))}
            </View>
          )}

          {/* ── TAB 4: LOGS ── */}
          {!loading && tab === "logs" && (
            <View style={{ gap: 8 }}>
              {logs.map((l, idx) => (
                <View
                  key={l._id || idx}
                  style={{ padding: 12, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13, textAlign: "right" }}>{l.text}</Text>
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11, textAlign: "right", marginTop: 2 }}>
                    {l.actor || "مدير النظام"} · {l.t || ""}
                  </Text>
                </View>
              ))}
              {!logs.length && (
                <Text style={{ color: colors.muted, fontFamily: fonts.medium, textAlign: "center", paddingVertical: 24 }}>
                  لا توجد سجلات نشاط حتى الآن.
                </Text>
              )}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
