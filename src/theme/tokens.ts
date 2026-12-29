/**
 * FootballVerse Design Tokens
 * الهوية: "استاد ليلي فخم". أسود عميق مائل للأخضر، نيون أخضر للحالة الحية (لايف)،
 * وذهبي للإنجاز/البريميوم بحرص شديد.
 */
export const colors = {
  pitch: "#05070A",
  pitchSoft: "#0B0F0C",
  card: "#101512",
  cardBorder: "rgba(243,246,243,0.08)",
  glass: "rgba(16,21,18,0.55)",
  glassBorder: "rgba(57,255,136,0.14)",
  neon: "#39FF88",
  neonDim: "#1F8F4F",
  gold: "#D8B25C",
  goldSoft: "#E8D9AE",
  ink: "#F3F6F3",
  muted: "#8B958E",
  danger: "#FF5A5A",
  yellow: "#F5D547",
} as const;

/** Bebas Neue للوجو والأرقام (لاتيني فقط). Cairo لكل النص العربي. */
export const fonts = {
  display: "BebasNeue_400Regular",
  regular: "Cairo_400Regular",
  medium: "Cairo_500Medium",
  semi: "Cairo_600SemiBold",
  bold: "Cairo_700Bold",
  extra: "Cairo_800ExtraBold",
} as const;

export const gradients = {
  stadiumGlow: ["rgba(57,255,136,0.18)", "rgba(57,255,136,0.05)", "rgba(5,7,10,0)"] as const,
  goldGlow: ["rgba(216,178,92,0.22)", "rgba(216,178,92,0.04)", "rgba(5,7,10,0)"] as const,
};

export const radius = { sm: 12, md: 18, lg: 24, xl: 32, pill: 999 };
