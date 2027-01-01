import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, TextInput } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import { useAppStore } from "@/store/useAppStore";
import { colors, fonts } from "@/theme/tokens";

type Post = { id: string; author: string; text: string; time: string; likes: number; liked?: boolean };

const POSTS_KEY = "@footballverse_community_v1";

const DEFAULT_POSTS: Post[] = [
  {
    id: "p1",
    author: "إدارة FootballVerse",
    text: "أهلاً بكم في مجتمع الجماهير! شاركونا توقعاتكم لأقوى مباريات الجولة الآن ⚽🔥",
    time: "الآن",
    likes: 14,
  },
];

export default function CommunityScreen() {
  const user = useAppStore((s) => s.user);
  const [posts, setPosts] = useState<Post[]>(DEFAULT_POSTS);
  const [draft, setDraft] = useState("");
  const [pollVote, setPollVote] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(POSTS_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) setPosts(parsed);
        }
      })
      .catch(() => {});
  }, []);

  const persist = (next: Post[]) => {
    setPosts(next);
    void AsyncStorage.setItem(POSTS_KEY, JSON.stringify(next.slice(0, 40))).catch(() => {});
  };

  const publish = () => {
    const t = draft.trim();
    if (!t) return;
    const item: Post = {
      id: `u-${Date.now()}`,
      author: user?.name || "مشجع FootballVerse",
      text: t,
      time: new Date().toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" }),
      likes: 0,
      liked: false,
    };
    persist([item, ...posts]);
    setDraft("");
  };

  const toggleLike = (id: string) => {
    persist(
      posts.map((p) =>
        p.id === id ? { ...p, liked: !p.liked, likes: Math.max(0, p.likes + (p.liked ? -1 : 1)) } : p
      )
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title="مجتمع الجماهير" />

        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 60 }}>
          {/* Composer */}
          <GlassCard accent="neon">
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              placeholder="شارك رأيك الكروي مع الجماهير..."
              placeholderTextColor={colors.muted}
              style={{
                minHeight: 68,
                color: colors.ink,
                fontFamily: fonts.regular,
                fontSize: 13.5,
                textAlign: "right",
                textAlignVertical: "top",
              }}
            />
            <Pressable
              onPress={publish}
              style={{ marginTop: 8, height: 40, borderRadius: 12, backgroundColor: colors.neon, alignItems: "center", justifyContent: "center" }}
            >
              <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 13 }}>نشر المشاركة</Text>
            </Pressable>
          </GlassCard>

          {/* Poll Card */}
          <GlassCard accent="gold">
            <Text style={{ color: colors.gold, fontFamily: fonts.extra, fontSize: 12, textAlign: "right", marginBottom: 6 }}>
              تصويت اليوم
            </Text>
            <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 14, textAlign: "right", marginBottom: 10 }}>
              من الأقرب للفوز بدوري أبطال أوروبا هذا الموسم؟
            </Text>
            <View style={{ gap: 6 }}>
              {["Real Madrid", "Barcelona", "Bayern Munich", "Arsenal"].map((team) => {
                const picked = pollVote === team;
                return (
                  <Pressable
                    key={team}
                    onPress={() => setPollVote(team)}
                    style={{
                      paddingVertical: 9,
                      paddingHorizontal: 12,
                      borderRadius: 10,
                      backgroundColor: picked ? "rgba(241,199,102,0.2)" : colors.pitchSoft,
                      borderWidth: 1,
                      borderColor: picked ? colors.gold : colors.cardBorder,
                    }}
                  >
                    <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12.5, textAlign: "right" }}>
                      {picked ? "✓ " : ""}
                      {team}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassCard>

          {/* Feed */}
          {posts.map((p) => (
            <GlassCard key={p.id}>
              <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", marginBottom: 6 }}>
                <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 13 }}>{p.author}</Text>
                <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>{p.time}</Text>
              </View>
              <Text style={{ color: colors.ink, fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 22, textAlign: "right" }}>
                {p.text}
              </Text>
              <Pressable
                onPress={() => toggleLike(p.id)}
                style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6, marginTop: 10, alignSelf: "flex-end" }}
              >
                <Ionicons name={p.liked ? "heart" : "heart-outline"} size={18} color={p.liked ? "#ff6b6b" : colors.muted} />
                <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 12 }}>{p.likes}</Text>
              </Pressable>
            </GlassCard>
          ))}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
