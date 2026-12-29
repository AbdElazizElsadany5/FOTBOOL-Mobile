import { Linking, Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { getServerOrigin } from "./api";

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
}

/**
 * Requests OS notification permission, gets the Expo Push Token (FCM v1 on Android),
 * and registers the device on the unified FootballVerse backend so push notifications
 * arrive outside the app even when closed — just like WhatsApp.
 */
export async function registerForPushNotifications(authToken?: string | null): Promise<string | null> {
  if (Platform.OS === "web" || !Device.isDevice) return null;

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

    const appVersion = Constants?.expoConfig?.version || "0.2.0";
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

    if (!responseSub) {
      responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
        const url = response?.notification?.request?.content?.data?.url;
        if (typeof url === "string" && /^https?:\/\//i.test(url)) {
          void Linking.openURL(url).catch(() => {});
        }
      });
    }

    return expoPushToken;
  } catch {
    return null;
  }
}
