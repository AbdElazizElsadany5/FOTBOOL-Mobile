import "react-native-gesture-handler";
import "./global.css";
import React, { useEffect, useMemo, useRef } from "react";
import { AppState, Platform, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NavigationContainer, DarkTheme, DefaultTheme, type NavigationState } from "@react-navigation/native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RootNavigator from "@/navigation/RootNavigator";
import { navigationRef, flushPendingNavigation } from "@/navigation/navigationRef";
import LiveNotificationBanner from "@/components/LiveNotificationBanner";
import AppUpdatePrompt from "@/components/AppUpdatePrompt";
import { registerForPushNotifications } from "@/services/pushNotifications";
import { registerBackgroundAlertsTask, runAlertsCheck } from "@/services/backgroundAlerts";
import { enforceStickyNotificationsPresent, syncPinnedLiveNotifications } from "@/services/liveScoreNotification";
import { checkAndApplyOtaUpdate } from "@/services/otaUpdates";
import { useAppStore } from "@/store/useAppStore";
import { useAppFonts } from "@/theme/fonts";
import { applyThemePalette, colors } from "@/theme/tokens";
import { MAX_FRAME_WIDTH } from "@/theme/useFrame";

const queryClient = new QueryClient();

export default function App() {
  const fontsLoaded = useAppFonts();
  const token = useAppStore((s) => s.token);
  const hydrated = useAppStore((s) => s.hydrated);
  const themeMode = useAppStore((s) => s.themeMode);
  const hydrateSession = useAppStore((s) => s.hydrateSession);
  const savedNavStateRef = useRef<NavigationState | undefined>(undefined);

  // Synchronize mutable palette synchronously BEFORE rendering any child tree!
  applyThemePalette(themeMode);

  const navTheme = useMemo(() => {
    const base = themeMode === "light" ? DefaultTheme : DarkTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: colors.pitch,
        card: colors.pitch,
        primary: colors.neon,
        text: colors.ink,
        border: colors.cardBorder,
      },
    };
  }, [themeMode]);

  useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  useEffect(() => {
    if (hydrated) {
      void registerForPushNotifications(token);
      void registerBackgroundAlertsTask();
      void runAlertsCheck();
      void syncPinnedLiveNotifications();
      void checkAndApplyOtaUpdate(false);
    }
  }, [token, hydrated]);

  // Live Scoreboard Ongoing Notification Ticker (updates minute & score every 45s) + 2.5s anti-swipe watchdog
  useEffect(() => {
    if (!hydrated || Platform.OS === "web") return;
    const ticker = setInterval(() => {
      void syncPinnedLiveNotifications();
    }, 45_000);
    const guard = setInterval(() => {
      void enforceStickyNotificationsPresent();
    }, 2_500);
    return () => {
      clearInterval(ticker);
      clearInterval(guard);
    };
  }, [hydrated]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void enforceStickyNotificationsPresent();
        void syncPinnedLiveNotifications();
        void checkAndApplyOtaUpdate(false);
      } else if (state === "background") {
        void enforceStickyNotificationsPresent();
      }
    });
    return () => sub.remove();
  }, []);

  if (!fontsLoaded || !hydrated) return <View style={{ flex: 1, backgroundColor: colors.pitch }} />;

  const app = (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.pitch }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <NavigationContainer
            key={`nav-${themeMode}`}
            ref={navigationRef}
            initialState={savedNavStateRef.current}
            onStateChange={(state) => {
              if (state) savedNavStateRef.current = state;
            }}
            onReady={flushPendingNavigation}
            theme={navTheme}
          >
            <StatusBar style={themeMode === "light" ? "dark" : "light"} />
            <RootNavigator />
            <LiveNotificationBanner />
            <AppUpdatePrompt />
          </NavigationContainer>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );

  // على الويب: التطبيق بيتعرض كإطار موبايل متوسّط بدل ما يتمدد على عرض الديسكتوب
  if (Platform.OS === "web") {
    return (
      <View style={{ flex: 1, alignItems: "center", backgroundColor: themeMode === "light" ? "#DFE8E2" : "#020304" }}>
        <View style={{ flex: 1, width: "100%", maxWidth: MAX_FRAME_WIDTH, overflow: "hidden", backgroundColor: colors.pitch }}>{app}</View>
      </View>
    );
  }
  return app;
}
