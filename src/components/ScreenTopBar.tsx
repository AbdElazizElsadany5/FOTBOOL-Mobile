import React from "react";
import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { colors, fonts } from "@/theme/tokens";

type Action = { icon: keyof typeof Ionicons.glyphMap; onPress?: () => void; active?: boolean; activeColor?: string };

/** شريط علوي للصفحات الداخلية: رجوع + عنوان + أزرار. */
export default function ScreenTopBar({ title, actions = [], floating = false }: { title?: string; actions?: Action[]; floating?: boolean }) {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const btn = {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "rgba(5,7,10,0.55)",
    borderWidth: 1,
    borderColor: colors.cardBorder,
  };
  return (
    <View
      style={[
        { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: insets.top + 6, paddingBottom: 8 },
        floating && { position: "absolute", top: 0, left: 0, right: 0, zIndex: 10 },
      ]}
    >
      <Pressable onPress={() => nav.goBack()} style={btn} hitSlop={8}>
        <Ionicons name="arrow-back" size={20} color={colors.ink} />
      </Pressable>
      {title ? <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 16, lineHeight: 26, flex: 1, textAlign: "center", marginHorizontal: 8 }} numberOfLines={1}>{title}</Text> : <View />}
      <View style={{ flexDirection: "row", gap: 8, minWidth: 40, justifyContent: "flex-end" }}>
        {actions.map((a, i) => (
          <Pressable
            key={i}
            onPress={a.onPress}
            style={[
              btn,
              a.active && a.activeColor ? { borderColor: a.activeColor, backgroundColor: "rgba(239,68,68,0.15)" } : null,
            ]}
            hitSlop={8}
          >
            <Ionicons name={a.icon} size={20} color={a.active ? (a.activeColor || colors.gold) : colors.ink} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
