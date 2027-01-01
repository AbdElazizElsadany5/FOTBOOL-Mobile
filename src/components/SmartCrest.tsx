import React, { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getServerOrigin, resolveMobileImageUri } from "@/services/api";
import { colors, fonts } from "@/theme/tokens";

function monogram(name: string) {
  const words = String(name || "")
    .replace(/^(FC|SC|AC|CD|UD|SK|RC|US|SV|CF|AS|SS|FK|AL)\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return "FV";
  return words.length === 1 ? words[0].slice(0, 2).toUpperCase() : `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export default function SmartCrest({
  uri,
  name,
  size = 34,
  accentColor = colors.neon,
  circle = false,
  isLeague = false,
}: {
  uri?: string | null;
  name: string;
  size?: number;
  accentColor?: string;
  circle?: boolean;
  isLeague?: boolean;
}) {
  const primary = resolveMobileImageUri(uri);
  const fallback = !isLeague && name
    ? `${getServerOrigin()}/api/club-crest?name=${encodeURIComponent(name)}`
    : null;

  const [stage, setStage] = useState<0 | 1 | 2>(primary ? 0 : fallback ? 1 : 2);

  useEffect(() => {
    setStage(primary ? 0 : fallback ? 1 : 2);
  }, [primary, fallback]);

  const activeUri = stage === 0 ? primary : stage === 1 ? fallback : null;
  const radius = circle ? size / 2 : Math.round(size * 0.28);

  if (activeUri && stage < 2) {
    return (
      <Image
        source={{ uri: activeUri }}
        onError={() => setStage((s) => (s === 0 && fallback ? 1 : 2))}
        style={{
          width: size,
          height: size,
          borderRadius: circle ? size / 2 : 6,
          backgroundColor: circle ? "rgba(255,255,255,0.06)" : "transparent",
        }}
        resizeMode="contain"
      />
    );
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: "rgba(57,255,136,0.12)",
        borderWidth: 1,
        borderColor: "rgba(57,255,136,0.28)",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {isLeague ? (
        <Ionicons name="trophy-outline" size={Math.max(12, Math.round(size * 0.55))} color={accentColor} />
      ) : (
        <Text style={{ color: accentColor, fontFamily: fonts.extra, fontSize: Math.max(9, Math.round(size * 0.32)) }}>
          {monogram(name)}
        </Text>
      )}
    </View>
  );
}
