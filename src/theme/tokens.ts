/**
 * FootballVerse Design Tokens — Dual Theme (Dark "Night Stadium" + Light "Daylight Pitch")
 * WCAG AA/AAA verified contrast ratios across both modes so there is NEVER invisible text,
 * fluorescent green on white, or stray dark boxes in Light Mode.
 */

export type ThemeMode = "dark" | "light";

export type ThemeColors = {
  pitch: string;
  pitchSoft: string;
  card: string;
  cardBorder: string;
  surface: string;
  surfaceStrong: string;
  divider: string;
  scoreBox: string;
  modalBg: string;
  tabBarBg: string;
  topBarBtnBg: string;
  heroStart: string;
  heroEnd: string;
  glass: string;
  glassBorder: string;
  neon: string;
  neonDim: string;
  onAccent: string;
  gold: string;
  goldSoft: string;
  ink: string;
  inkSoft: string;
  muted: string;
  danger: string;
  dangerSoft: string;
  yellow: string;
  info: string;
  blurTint: "dark" | "light";
  isLight: boolean;
};

export const DARK_COLORS: ThemeColors = {
  pitch: "#05070A",
  pitchSoft: "#0B0F0C",
  card: "#101512",
  cardBorder: "rgba(243,246,243,0.09)",
  surface: "rgba(255,255,255,0.055)",
  surfaceStrong: "rgba(255,255,255,0.10)",
  divider: "rgba(255,255,255,0.08)",
  scoreBox: "rgba(0,0,0,0.46)",
  modalBg: "#0B130E",
  tabBarBg: "rgba(9,14,11,0.92)",
  topBarBtnBg: "rgba(5,7,10,0.58)",
  heroStart: "rgba(18, 34, 24, 0.96)",
  heroEnd: "rgba(8, 14, 10, 0.98)",
  glass: "rgba(16,21,18,0.62)",
  glassBorder: "rgba(57,255,136,0.16)",
  neon: "#39FF88",
  neonDim: "#1F8F4F",
  onAccent: "#04130A",
  gold: "#D8B25C",
  goldSoft: "#E8D9AE",
  ink: "#F3F6F3",
  inkSoft: "#CFE0D5",
  muted: "#8B958E",
  danger: "#FF6B6B",
  dangerSoft: "rgba(239,68,68,0.16)",
  yellow: "#F5D547",
  info: "#60A5FA",
  blurTint: "dark",
  isLight: false,
};

export const LIGHT_COLORS: ThemeColors = {
  pitch: "#F3F7F4",
  pitchSoft: "#E7EFEA",
  card: "#FFFFFF",
  cardBorder: "rgba(11,26,18,0.12)",
  surface: "rgba(11,26,18,0.048)",
  surfaceStrong: "rgba(11,26,18,0.095)",
  divider: "rgba(11,26,18,0.09)",
  scoreBox: "#EBF3EE",
  modalBg: "#FFFFFF",
  tabBarBg: "rgba(255,255,255,0.95)",
  topBarBtnBg: "rgba(255,255,255,0.90)",
  heroStart: "#FFFFFF",
  heroEnd: "#EAF4EE",
  glass: "rgba(255,255,255,0.92)",
  glassBorder: "rgba(10,126,67,0.22)",
  neon: "#0A7E43",
  neonDim: "#065F33",
  onAccent: "#FFFFFF",
  gold: "#9A6700",
  goldSoft: "#6B4700",
  ink: "#0B1A12",
  inkSoft: "#2C4236",
  muted: "#4F665A",
  danger: "#DC2626",
  dangerSoft: "rgba(220,38,38,0.10)",
  yellow: "#B45309",
  info: "#1D4ED8",
  blurTint: "light",
  isLight: true,
};

/** Live mutable palette synchronized with useAppStore.themeMode before every render. */
export const colors: ThemeColors = { ...DARK_COLORS };

export const gradients: {
  stadiumGlow: readonly [string, string, string];
  goldGlow: readonly [string, string, string];
} = {
  stadiumGlow: ["rgba(57,255,136,0.18)", "rgba(57,255,136,0.05)", "rgba(5,7,10,0)"],
  goldGlow: ["rgba(216,178,92,0.22)", "rgba(216,178,92,0.04)", "rgba(5,7,10,0)"],
};

let currentMode: ThemeMode = "dark";

export function getActiveThemeMode(): ThemeMode {
  return currentMode;
}

export function applyThemePalette(mode: ThemeMode): void {
  currentMode = mode === "light" ? "light" : "dark";
  Object.assign(colors, currentMode === "light" ? LIGHT_COLORS : DARK_COLORS);
  if (currentMode === "light") {
    gradients.stadiumGlow = ["rgba(10,126,67,0.12)", "rgba(10,126,67,0.03)", "rgba(243,247,244,0)"];
    gradients.goldGlow = ["rgba(180,125,20,0.14)", "rgba(180,125,20,0.03)", "rgba(243,247,244,0)"];
  } else {
    gradients.stadiumGlow = ["rgba(57,255,136,0.18)", "rgba(57,255,136,0.05)", "rgba(5,7,10,0)"];
    gradients.goldGlow = ["rgba(216,178,92,0.22)", "rgba(216,178,92,0.04)", "rgba(5,7,10,0)"];
  }
}

/** Bebas Neue للوجو والأرقام (لاتيني فقط). Cairo لكل النص العربي. */
export const fonts = {
  display: "BebasNeue_400Regular",
  regular: "Cairo_400Regular",
  medium: "Cairo_500Medium",
  semi: "Cairo_600SemiBold",
  bold: "Cairo_700Bold",
  extra: "Cairo_800ExtraBold",
} as const;

export const radius = { sm: 12, md: 18, lg: 24, xl: 32, pill: 999 };
