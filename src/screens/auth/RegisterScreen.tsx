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

type Props = NativeStackScreenProps<AuthStackParamList, "Register">;

export default function RegisterScreen({ navigation }: Props) {
  const registerWithApi = useAppStore((s) => s.registerWithApi);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || password.length < 6) {
      setError("يرجى إدخال الاسم والبريد وكلمة مرور من 6 أحرف على الأقل");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await registerWithApi(name, email, password);
    } catch (err: any) {
      setError(err?.message || "تعذر إنشاء الحساب حالياً");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <StadiumGlow variant="gold" />
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1, justifyContent: "center" }} keyboardShouldPersistTaps="handled">
          <Text style={{ fontFamily: fonts.extra, color: colors.ink, fontSize: 30, lineHeight: 46, textAlign: "right" }}>ابدأ رحلتك دلوقتي</Text>
          <Text style={{ fontFamily: fonts.regular, color: colors.muted, fontSize: 14, lineHeight: 24, textAlign: "right", marginBottom: 24 }}>
            حساب واحد مشترك بين الموقع وتطبيق الموبايل
          </Text>

          {error ? (
            <View style={{ padding: 12, borderRadius: 12, backgroundColor: "rgba(239,68,68,0.14)", borderWidth: 1, borderColor: "rgba(239,68,68,0.4)", marginBottom: 16 }}>
              <Text style={{ color: colors.danger, fontFamily: fonts.semi, fontSize: 13, textAlign: "right" }}>{error}</Text>
            </View>
          ) : null}

          <View style={{ gap: 14 }}>
            <AuthInput icon="person-outline" placeholder="الاسم بالكامل" value={name} onChangeText={setName} />
            <AuthInput
              icon="mail-outline"
              placeholder="البريد الإلكتروني"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
            />
            <AuthInput icon="lock-closed-outline" placeholder="كلمة المرور (6 أحرف على الأقل)" isPassword value={password} onChangeText={setPassword} />
          </View>

          <View style={{ marginTop: 22 }}>
            {loading ? (
              <View style={{ height: 54, borderRadius: radius.pill, backgroundColor: "rgba(57,255,136,0.2)", alignItems: "center", justifyContent: "center" }}>
                <ActivityIndicator color={colors.neon} />
              </View>
            ) : (
              <PrimaryButton label="إنشاء حساب جديد" onPress={handleRegister} />
            )}
          </View>

          <View style={{ flexDirection: "row-reverse", justifyContent: "center", gap: 6, marginTop: 24 }}>
            <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 13, lineHeight: 22 }}>عندك حساب بالفعل؟</Text>
            <Pressable onPress={() => navigation.navigate("Login")}>
              <Text style={{ color: colors.gold, fontFamily: fonts.bold, fontSize: 13, lineHeight: 22 }}>تسجيل الدخول</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
