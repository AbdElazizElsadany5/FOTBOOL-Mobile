import React, { useState } from "react";
import { View, TextInput, TextInputProps } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts, radius } from "@/theme/tokens";

type Props = TextInputProps & { icon: keyof typeof Ionicons.glyphMap; isPassword?: boolean };

export default function AuthInput({ icon, isPassword, ...rest }: Props) {
  const [secure, setSecure] = useState(!!isPassword);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.cardBorder,
        borderRadius: radius.md,
        paddingHorizontal: 16,
        height: 54,
        gap: 12,
      }}
    >
      <Ionicons name={icon} size={18} color={colors.muted} />
      <TextInput
        placeholderTextColor={colors.muted}
        secureTextEntry={secure}
        style={{ flex: 1, color: colors.ink, fontFamily: fonts.medium, fontSize: 15, textAlign: "right" }}
        {...rest}
      />
      {isPassword && <Ionicons name={secure ? "eye-off" : "eye"} size={18} color={colors.muted} onPress={() => setSecure((s) => !s)} />}
    </View>
  );
}
