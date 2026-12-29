import React, { useState } from "react";
import { View, Text, ScrollView, Pressable, Share, Linking } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import StadiumGlow from "@/components/StadiumGlow";
import ScreenTopBar from "@/components/ScreenTopBar";
import GlassCard from "@/components/GlassCard";
import { useAppStore } from "@/store/useAppStore";
import { colors, fonts, radius } from "@/theme/tokens";
import { getArticle } from "@/data/football";
import type { MainStackParamList } from "@/navigation/types";

type Props = NativeStackScreenProps<MainStackParamList, "NewsDetail">;

export default function NewsDetailScreen({ route }: Props) {
  const params = route.params;
  const fallback = getArticle(params.id);
  const title = params.title || fallback.title;
  const summary = params.summary || fallback.body.join("\n\n");
  const source = params.source || fallback.source;
  const time = params.time || fallback.time;
  const category = params.category || fallback.category;
  const url = params.url;

  const bookmarked = useAppStore((s) => s.bookmarks.includes(params.id));
  const toggleBookmark = useAppStore((s) => s.toggleBookmark);
  const [sharedMsg, setSharedMsg] = useState("");

  const handleShare = async () => {
    try {
      await Share.share({ message: url ? `${title}\n${url}` : title });
      setSharedMsg("تمت المشاركة");
    } catch {}
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.pitch }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScreenTopBar title={category || "تفاصيل الخبر"} />

        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60, gap: 16 }} showsVerticalScrollIndicator={false}>
          <GlassCard accent="gold">
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <View style={{ backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 11 }}>{category}</Text>
              </View>
              <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11 }}>{time}</Text>
            </View>
            <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 21, lineHeight: 34, textAlign: "right" }}>{title}</Text>
            <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 12, textAlign: "right", marginTop: 8 }}>{source}</Text>
          </GlassCard>

          <View style={{ padding: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, gap: 14 }}>
            <Text style={{ color: "rgba(243,246,243,0.92)", fontFamily: fonts.regular, fontSize: 15, lineHeight: 28, textAlign: "right" }}>
              {summary}
            </Text>

            <View style={{ flexDirection: "row-reverse", gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.06)" }}>
              <Pressable
                onPress={() => toggleBookmark(params.id)}
                style={{
                  flex: 1,
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: bookmarked ? "rgba(57,255,136,0.16)" : "rgba(255,255,255,0.06)",
                }}
              >
                <Ionicons name={bookmarked ? "bookmark" : "bookmark-outline"} size={16} color={bookmarked ? colors.neon : colors.ink} />
                <Text style={{ color: bookmarked ? colors.neon : colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>
                  {bookmarked ? "محفوظ ✓" : "حفظ الخبر"}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void handleShare()}
                style={{
                  flex: 1,
                  flexDirection: "row-reverse",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: "rgba(255,255,255,0.06)",
                }}
              >
                <Ionicons name="share-social-outline" size={16} color={colors.ink} />
                <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 12 }}>مشاركة</Text>
              </Pressable>
            </View>

            {url ? (
              <Pressable
                onPress={() => void Linking.openURL(url)}
                style={{
                  paddingVertical: 11,
                  borderRadius: 12,
                  backgroundColor: colors.neon,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: colors.pitch, fontFamily: fonts.extra, fontSize: 13 }}>قراءة المقال الأصلي بالمصدر ↗</Text>
              </Pressable>
            ) : null}

            {sharedMsg ? <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11, textAlign: "center" }}>{sharedMsg}</Text> : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
