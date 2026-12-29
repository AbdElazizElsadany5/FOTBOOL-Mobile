import React from "react";
import { useAppStore } from "@/store/useAppStore";
import SplashScreen from "@/screens/SplashScreen";
import OnboardingScreen from "@/screens/onboarding/OnboardingScreen";
import AuthNavigator from "@/navigation/AuthNavigator";
import MainNavigator from "@/navigation/MainNavigator";

/** بيختار الشاشة حسب مرحلة التطبيق: Splash ← Onboarding ← Auth ← Main */
export default function RootNavigator() {
  const phase = useAppStore((s) => s.phase);
  const finishSplash = useAppStore((s) => s.finishSplash);
  const finishOnboarding = useAppStore((s) => s.finishOnboarding);

  if (phase === "splash") return <SplashScreen onFinish={finishSplash} />;
  if (phase === "onboarding") return <OnboardingScreen onDone={finishOnboarding} />;
  if (phase === "auth") return <AuthNavigator />;
  return <MainNavigator />;
}
