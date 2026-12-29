import React, { useState } from "react";
import { View, Text, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import StadiumGlow from "@/components/StadiumGlow";
import AuthInput from "@/components/AuthInput";
import PrimaryButton from "@/components/PrimaryButton";
import { colors, fonts, radius } from "@/theme/tokens";
import { useAppStore } from "@/store/useAppStore";
import type { AuthStackParamList } from "@/navigation/types";

type Props = NativeStackScreenProps<AuthStackParamList, "Login">;

export default function LoginScreen({ navigation }: Props) {
  const loginWithApi = useAppStore((s) => s.loginWithApi);
  const continueAsGuest = useAppStore((s) => s.continueAsGuest);
  const serverOrigin = useAppStore((s) => s.serverOrigin);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError("يرجى إدخال البريد الإلكتروني وكلمة المرور");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await loginWithApi(email, password);
    } catch (err: any) {
      setError(err?.message || "تعذر تسجيل الدخول، تأكد من البيانات واتصال السيرفر");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <StadiumGlow variant="neon" />
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: "center" }} keyboardShouldPersistTaps="handled">
          <View style={{ alignSelf: "flex-end", paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(57,255,136,0.12)", borderWidth: 1, borderColor: "rgba(57,255,136,0.3)", marginBottom: 14 }}>
            <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 11 }}>سيرفر موحّد · {serverOrigin}</Text>
          </View>

          <Text style={{ fontFamily: fonts.extra, color: colors.ink, fontSize: 30, lineHeight: 46, textAlign: "right" }}>أهلاً بيك تاني</Text>
          <Text style={{ fontFamily: fonts.regular, color: colors.muted, fontSize: 14, lineHeight: 24, textAlign: "right", marginBottom: 24 }}>
            سجّل بنفس حسابك على موقع FootballVerse لمزامنة الفانتازي وصلاحيات الإدارة
          </Text>

          {error ? (
            <View style={{ padding: 12, borderRadius: 12, backgroundColor: "rgba(239,68,68,0.14)", borderWidth: 1, borderColor: "rgba(239,68,68,0.4)", marginBottom: 16 }}>
              <Text style={{ color: "#fca5a5", fontFamily: fonts.semi, fontSize: 13, textAlign: "right" }}>{error}</Text>
            </View>
          ) : null}

          <View style={{ gap: 14 }}>
            <AuthInput
              icon="mail-outline"
              placeholder="البريد الإلكتروني"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
            />
            <AuthInput
              icon="lock-closed-outline"
              placeholder="كلمة المرور"
              isPassword
              value={password}
              onChangeText={setPassword}
            />
          </View>

          <View style={{ marginTop: 24 }}>
            {loading ? (
              <View style={{ height: 54, borderRadius: radius.pill, backgroundColor: "rgba(57,255,136,0.2)", alignItems: "center", justifyContent: "center" }}>
                <ActivityIndicator color={colors.neon} />
              </View>
            ) : (
              <PrimaryButton label="تسجيل الدخول" onPress={handleLogin} />
            )}
          </View>

          <Pressable
            onPress={continueAsGuest}
            style={{
              marginTop: 16,
              paddingVertical: 12,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: colors.cardBorder,
              backgroundColor: "rgba(255,255,255,0.03)",
              alignItems: "center",
            }}
          >
            <Text style={{ color: colors.ink, fontFamily: fonts.bold, fontSize: 13 }}>تصفح المباريات واللاعبين كزائر</Text>
          </Pressable>

          <View style={{ flexDirection: "row-reverse", justifyContent: "center", gap: 6, marginTop: 24 }}>
            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, lineHeight: 22 }}>معندكش حساب؟</Text>
            <Pressable onPress={() => navigation.navigate("Register")}>
              <Text style={{ color: colors.neon, fontFamily: fonts.bold, fontSize: 13, lineHeight: 22 }}>سجّل دلوقتي</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
