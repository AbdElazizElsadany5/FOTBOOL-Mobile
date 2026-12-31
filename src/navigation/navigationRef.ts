import { Linking } from "react-native";
import { createNavigationContainerRef } from "@react-navigation/native";
import type { MainStackParamList } from "./types";

export const navigationRef = createNavigationContainerRef<MainStackParamList>();

let pendingNav: { name: keyof MainStackParamList; params?: any } | null = null;

export function flushPendingNavigation(): void {
  if (!pendingNav || !navigationRef.isReady()) return;
  const target = pendingNav;
  pendingNav = null;
  try {
    (navigationRef.navigate as any)(target.name, target.params);
  } catch {}
}

export function navigateFromNotification(rawData: Record<string, any> | undefined | null): void {
  const data = rawData || {};
  const url = typeof data.url === "string" ? data.url.trim() : "";

  // Only open external browser when explicitly downloading an APK release
  if (data.isApkDownload === true || (url && /\.apk(\?|$)/i.test(url))) {
    if (url && /^https?:\/\//i.test(url)) {
      void Linking.openURL(url).catch(() => {});
    }
    return;
  }

  // Extract Match ID from structured data or from any /app/matches/<id> URL
  let matchId = typeof data.matchId === "string" ? data.matchId.trim() : "";
  if (!matchId && url) {
    const m = url.match(/\/app\/matches\/([^/?#]+)/i);
    if (m?.[1]) {
      try {
        matchId = decodeURIComponent(m[1]);
      } catch {
        matchId = m[1];
      }
    }
  }

  let target: { name: keyof MainStackParamList; params?: any };
  if (matchId) {
    target = {
      name: "MatchDetail",
      params: {
        id: matchId,
        homeName: typeof data.homeName === "string" ? data.homeName : undefined,
        awayName: typeof data.awayName === "string" ? data.awayName : undefined,
        leagueName: typeof data.leagueName === "string" ? data.leagueName : undefined,
        homeGoals: typeof data.homeGoals === "number" ? data.homeGoals : undefined,
        awayGoals: typeof data.awayGoals === "number" ? data.awayGoals : undefined,
        state: typeof data.state === "string" ? data.state : undefined,
      },
    };
  } else if (data.screen === "Matches") {
    target = { name: "Tabs", params: { screen: "Matches" } };
  } else {
    target = { name: "Notifications" };
  }

  if (navigationRef.isReady()) {
    try {
      (navigationRef.navigate as any)(target.name, target.params);
    } catch {}
  } else {
    pendingNav = target;
  }
}
