import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { getServerOrigin } from "./api";
import { navigateFromNotification } from "@/navigation/navigationRef";

// Show WhatsApp-style heads-up banners with sound even when the app is open!
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

let responseSub: Notifications.EventSubscription | null = null;
let handledInitialNotif = false;
let lastRegisteredPushToken: string | null = null;

export function getLastRegisteredPushToken(): string | null {
  return lastRegisteredPushToken;
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync("footballverse_alerts", {
    name: "تنبيهات المباريات والتحديثات",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 150, 250],
    lightColor: "#39FF88",
    sound: "default",
    showBadge: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });

  await Notifications.setNotificationChannelAsync("footballverse_security", {
    name: "تنبيهات الأمان (SOC)",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 350, 150, 350],
    lightColor: "#EF4444",
    sound: "default",
    showBadge: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });

  // Silent ongoing channel for un-dismissible live match scoreboard updates (updates minute/score without buzzing every minute)
  await Notifications.setNotificationChannelAsync("footballverse_live_ongoing", {
    name: "نتيجة المباراة المباشرة (مثبتة)",
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: null,
    enableVibrate: false,
    showBadge: false,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

/**
 * Syncs the user's favorite clubs to the backend PushDevice record in MongoDB
 * so server-side FCM v1 live match pushes arrive even when the app is swiped/killed.
 */
export async function syncFavoriteTeamsToPushServer(
  teams: string[],
  authToken?: string | null
): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const clean = [...new Set(teams.map((t) => String(t || "").trim()).filter(Boolean))].slice(0, 30);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    await fetch(`${getServerOrigin()}/api/notifications/preferences`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        token: lastRegisteredPushToken || undefined,
        favoriteTeams: clean,
      }),
    }).catch(() => {});
  } catch {}
}

/**
 * Requests OS notification permission, gets the Expo Push Token (FCM v1 on Android),
 * and registers the device on the unified FootballVerse backend so push notifications
 * arrive outside the app even when closed — just like WhatsApp.
 */
export async function registerForPushNotifications(authToken?: string | null): Promise<string | null> {
  if (Platform.OS === "web") return null;

  // Always wire in-app notification tap routing (even before token registration finishes)
  if (!responseSub) {
    responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response?.notification?.request?.content?.data as Record<string, any> | undefined;
      navigateFromNotification(data);
    });
  }
  if (!handledInitialNotif) {
    handledInitialNotif = true;
    Notifications.getLastNotificationResponseAsync()
      .then((last) => {
        const data = last?.notification?.request?.content?.data as Record<string, any> | undefined;
        if (data && Object.keys(data).length > 0) {
          navigateFromNotification(data);
        }
      })
      .catch(() => {});
  }

  if (!Device.isDevice) return null;

  try {
    await ensureAndroidNotificationChannels();

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== "granted") return null;

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
    if (!projectId) return null;

    const tokenRes = await Notifications.getExpoPushTokenAsync({ projectId });
    const expoPushToken = tokenRes.data;
    if (!expoPushToken) return null;
    lastRegisteredPushToken = expoPushToken;

    const appVersion = Constants?.expoConfig?.version || "0.3.3";
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    await fetch(`${getServerOrigin()}/api/notifications/push-token`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        token: expoPushToken,
        platform: Platform.OS,
        appVersion,
      }),
    }).catch(() => {});

    // Auto-sync any locally saved favorite clubs to MongoDB PushDevice so server-side FCM v1 pushes work immediately
    try {
      const { loadLocalFavoriteTeams } = await import("./backgroundAlerts");
      const savedTeams = await loadLocalFavoriteTeams();
      if (savedTeams.length > 0) {
        await syncFavoriteTeamsToPushServer(savedTeams, authToken);
      }
    } catch {}

    return expoPushToken;
  } catch {
    return null;
  }
}
