import { Ionicons } from "@expo/vector-icons";

export type OnboardingSlide = {
  key: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: "neon" | "gold";
};

export const onboardingSlides: OnboardingSlide[] = [
  { key: "live", title: "المباريات لايف\nلحظة بلحظة", subtitle: "نتايج، إحصائيات، وتعليق حي لكل دوريات العالم من غير تأخير.", icon: "football", accent: "neon" },
  { key: "fantasy", title: "فانتازي\nيليق بيك", subtitle: "كوّن فريقك، نافس أصحابك، واصعد في الترتيب العالمي.", icon: "trophy", accent: "gold" },
  { key: "community", title: "مجتمع\nمن عشاق الكورة", subtitle: "شارك رأيك، تابع ناديك المفضل، وعيش الأجواء مع الجماهير.", icon: "people", accent: "neon" },
];
