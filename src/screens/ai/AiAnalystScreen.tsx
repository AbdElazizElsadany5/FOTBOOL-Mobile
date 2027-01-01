import React, { useEffect, useRef, useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput, ActivityIndicator, Modal, Keyboard, Platform } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import { getServerOrigin } from "@/services/api";
import { colors, fonts, radius } from "@/theme/tokens";

const FAMOUS_PLAYERS = [
  { name: "Kylian Mbappé", label: "كيليان مبابي — Real Madrid" },
  { name: "Lamine Yamal", label: "لامين يامال — Barcelona" },
  { name: "Mohamed Salah", label: "محمد صلاح — Liverpool" },
  { name: "Erling Haaland", label: "إيرلينغ هالاند — Man City" },
  { name: "Vinícius Júnior", label: "فينيسيوس — Real Madrid" },
  { name: "Jude Bellingham", label: "بيلينغهام — Real Madrid" },
  { name: "Harry Kane", label: "هاري كين — Bayern" },
  { name: "Pedri", label: "بيدري — Barcelona" },
  { name: "Raphinha", label: "رافينيا — Barcelona" },
  { name: "Cole Palmer", label: "كول بالمر — Chelsea" },
  { name: "Bukayo Saka", label: "ساكا — Arsenal" },
  { name: "Omar Marmoush", label: "عمر مرموش — Man City" },
  { name: "Lautaro Martínez", label: "لاوتارو — Inter" },
  { name: "Jamal Musiala", label: "موسيالا — Bayern" },
  { name: "Florian Wirtz", label: "فيرتز — Liverpool" },
  { name: "Cristiano Ronaldo", label: "رونالدو — Al Nassr" },
  { name: "Lionel Messi", label: "ميسي — Inter Miami" },
  { name: "Karim Benzema", label: "بنزيما — Al Ittihad" },
  { name: "Zizo", label: "زيزو — Al Ahly" },
  { name: "Emam Ashour", label: "إمام عاشور — Al Ahly" },
];

type Msg = { id: string; role: "user" | "assistant"; text: string };

export default function AiAnalystScreen() {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const [kbHeight, setKbHeight] = useState(0);
  const [tab, setTab] = useState<"chat" | "compare">("chat");
  const [messages, setMessages] = useState<Msg[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "أهلاً بك في المحلل الكروي الذكي! اسألني عن مباريات اليوم، ترتيب أي دوري، أو قارن بين نجمين بالبيانات الحية.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  // H2H Comparison
  const [p1, setP1] = useState("Kylian Mbappé");
  const [p2, setP2] = useState("Lamine Yamal");
  const [pickerTarget, setPickerTarget] = useState<"p1" | "p2" | null>(null);
  const [comparing, setComparing] = useState(false);
  const [cmp, setCmp] = useState<{ a: any; b: any } | null>(null);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const s1 = Keyboard.addListener(showEvent, (e) => {
      setKbHeight(e.endCoordinates?.height || 0);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    });
    const s2 = Keyboard.addListener(hideEvent, () => setKbHeight(0));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  useEffect(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
  }, [messages.length, busy]);

  const ask = async (override?: string) => {
    const q = (override ?? input).trim();
    if (!q || busy) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text: q }]);
    if (!override) setInput("");
    setBusy(true);
    try {
      const res = await fetch(`${getServerOrigin()}/api/ai-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q, history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })) }),
      });
      const json = await res.json();
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: "assistant", text: json?.reply || "تعذر الحصول على رد حالياً." }]);
    } catch {
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: "assistant", text: "تعذر الاتصال بالمحلل الذكي حالياً." }]);
    } finally {
      setBusy(false);
    }
  };

  const runCompare = async (n1 = p1, n2 = p2) => {
    setComparing(true);
    try {
      const [a, b] = await Promise.all([
        fetch(`${getServerOrigin()}/api/player-details?name=${encodeURIComponent(n1)}`).then((r) => r.json()),
        fetch(`${getServerOrigin()}/api/player-details?name=${encodeURIComponent(n2)}`).then((r) => r.json()),
      ]);
      setCmp({ a, b });
    } catch {}
    setComparing(false);
  };

  const statRows = cmp
    ? [
        { label: "الأهداف", v1: cmp.a?.stats?.goals ?? "—", v2: cmp.b?.stats?.goals ?? "—" },
        { label: "الأسيست", v1: cmp.a?.stats?.assists ?? "—", v2: cmp.b?.stats?.assists ?? "—" },
        { label: "المباريات", v1: cmp.a?.stats?.matches ?? "—", v2: cmp.b?.stats?.matches ?? "—" },
        { label: "التقييم", v1: cmp.a?.stats?.rating ?? "—", v2: cmp.b?.stats?.rating ?? "—" },
      ]
    : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title="المحلل الذكي AI" />

        <View style={{ flexDirection: "row-reverse", gap: 8, paddingHorizontal: 16, marginBottom: 10 }}>
          {[
            { k: "chat", label: "المحادثة الذكية" },
            { k: "compare", label: "مقارنة بين نجمين" },
          ].map((t) => (
            <Pressable
              key={t.k}
              onPress={() => {
                setTab(t.k as "chat" | "compare");
                if (t.k === "compare" && !cmp) void runCompare();
              }}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: 12,
                alignItems: "center",
                backgroundColor: tab === t.k ? colors.neon : colors.card,
                borderWidth: 1,
                borderColor: tab === t.k ? colors.neon : colors.cardBorder,
              }}
            >
              <Text style={{ color: tab === t.k ? colors.onAccent : colors.ink, fontFamily: fonts.extra, fontSize: 12.5 }}>{t.label}</Text>
            </Pressable>
          ))}
        </View>

        {tab === "chat" ? (
          <View style={{ flex: 1, paddingBottom: kbHeight > 0 ? kbHeight : Math.max(insets.bottom, 6) }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0, minHeight: 44 }}
              contentContainerStyle={{ gap: 8, flexDirection: "row-reverse", paddingHorizontal: 16, alignItems: "center" }}
            >
              {[
                "حلل ترتيب الدوري المصري ومن الأقرب للتتويج؟",
                "أهم مباريات اليوم المباشرة والقادمة؟",
                "من متصدر الدوري الإسباني وهدافه؟",
              ].map((prompt) => (
                <Pressable
                  key={prompt}
                  onPress={() => {
                    Keyboard.dismiss();
                    void ask(prompt);
                  }}
                  style={{
                    height: 36,
                    paddingHorizontal: 14,
                    borderRadius: 999,
                    backgroundColor: "rgba(57,255,136,0.08)",
                    borderWidth: 1,
                    borderColor: "rgba(57,255,136,0.28)",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11.5, lineHeight: 19 }}>{prompt}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 20 }}
            >
              {messages.map((m) => (
                <View
                  key={m.id}
                  style={{
                    alignSelf: m.role === "user" ? "flex-start" : "flex-end",
                    maxWidth: "88%",
                    padding: 13,
                    borderRadius: 16,
                    backgroundColor: m.role === "user" ? "rgba(57,255,136,0.16)" : colors.card,
                    borderWidth: 1,
                    borderColor: m.role === "user" ? "rgba(57,255,136,0.4)" : colors.cardBorder,
                  }}
                >
                  <Text style={{ color: colors.ink, fontFamily: fonts.regular, fontSize: 13, lineHeight: 22, textAlign: "right" }}>
                    {m.text.replace(/\*\*/g, "")}
                  </Text>
                </View>
              ))}
              {busy && <ActivityIndicator color={colors.neon} style={{ marginVertical: 10 }} />}
            </ScrollView>

            <View
              style={{
                flexDirection: "row-reverse",
                gap: 8,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderTopWidth: 1,
                borderTopColor: colors.cardBorder,
                backgroundColor: "#070C09",
              }}
            >
              <TextInput
                value={input}
                onChangeText={setInput}
                onSubmitEditing={() => void ask()}
                returnKeyType="send"
                placeholder="اسأل المحلل الذكي..."
                placeholderTextColor={colors.muted}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.cardBorder,
                  color: colors.ink,
                  fontFamily: fonts.regular,
                  textAlign: "right",
                }}
              />
              <Pressable
                onPress={() => void ask()}
                disabled={busy}
                style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: colors.neon, alignItems: "center", justifyContent: "center" }}
              >
                <Ionicons name="send" size={18} color={colors.onAccent} />
              </Pressable>
            </View>
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
            <GlassCard accent="gold">
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => setPickerTarget("p1")}
                  style={{ flex: 1, padding: 11, borderRadius: 12, backgroundColor: colors.pitchSoft, borderWidth: 1, borderColor: colors.cardBorder }}
                >
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10, textAlign: "center" }}>النجم الأول ▾</Text>
                  <Text numberOfLines={1} style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 12.5, textAlign: "center", marginTop: 2 }}>
                    {p1}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setPickerTarget("p2")}
                  style={{ flex: 1, padding: 11, borderRadius: 12, backgroundColor: colors.pitchSoft, borderWidth: 1, borderColor: colors.cardBorder }}
                >
                  <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 10, textAlign: "center" }}>النجم الثاني ▾</Text>
                  <Text numberOfLines={1} style={{ color: "#38BDF8", fontFamily: fonts.extra, fontSize: 12.5, textAlign: "center", marginTop: 2 }}>
                    {p2}
                  </Text>
                </Pressable>
              </View>
              <Pressable
                onPress={() => void runCompare()}
                disabled={comparing}
                style={{ marginTop: 12, height: 44, borderRadius: 12, backgroundColor: colors.neon, alignItems: "center", justifyContent: "center" }}
              >
                <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 13.5 }}>
                  {comparing ? "جاري المقارنة..." : "تحديث المقارنة الحية"}
                </Text>
              </Pressable>
            </GlassCard>

            {cmp && (
              <GlassCard>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
                  <Text style={{ flex: 1, color: colors.neon, fontFamily: fonts.extra, fontSize: 14, textAlign: "left" }}>{cmp.a?.name || p1}</Text>
                  <Text style={{ flex: 1, color: colors.info, fontFamily: fonts.extra, fontSize: 14, textAlign: "right" }}>{cmp.b?.name || p2}</Text>
                </View>
                {statRows.map((r) => (
                  <View key={r.label} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.divider }}>
                    <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 15, minWidth: 50 }}>{String(r.v1)}</Text>
                    <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 12 }}>{r.label}</Text>
                    <Text style={{ color: colors.info, fontFamily: fonts.extra, fontSize: 15, minWidth: 50, textAlign: "right" }}>{String(r.v2)}</Text>
                  </View>
                ))}
              </GlassCard>
            )}
          </ScrollView>
        )}

        <Modal visible={Boolean(pickerTarget)} transparent animationType="slide" onRequestClose={() => setPickerTarget(null)}>
          <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "flex-end" }}>
            <View style={{ maxHeight: "70%", backgroundColor: colors.modalBg, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16 }}>
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16 }}>اختر نجمًا مشهورًا</Text>
                <Pressable onPress={() => setPickerTarget(null)}>
                  <Ionicons name="close" size={22} color={colors.muted} />
                </Pressable>
              </View>
              <ScrollView>
                {FAMOUS_PLAYERS.map((fp) => (
                  <Pressable
                    key={fp.name}
                    onPress={() => {
                      const next1 = pickerTarget === "p1" ? fp.name : p1;
                      const next2 = pickerTarget === "p2" ? fp.name : p2;
                      setP1(next1);
                      setP2(next2);
                      setPickerTarget(null);
                      void runCompare(next1, next2);
                    }}
                    style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.divider }}
                  >
                    <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13.5, textAlign: "right" }}>{fp.label}</Text>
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
