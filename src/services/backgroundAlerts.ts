import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as TaskManager from "expo-task-manager";
import * as BackgroundTask from "expo-background-task";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { getServerOrigin, cairoDateOffset } from "./api";
import { ensureAndroidNotificationChannels } from "./pushNotifications";

export const BACKGROUND_ALERTS_TASK = "FOTBOOL_BACKGROUND_ALERTS";

const SESSION_KEY = "@footballverse_session_v1";
const FAV_TEAMS_KEY = "@footballverse_fav_teams_v1";
const SEEN_NOTIFS_KEY = "@footballverse_seen_notifs_v1";
const SEEN_MATCH_ALERTS_KEY = "@footballverse_seen_match_alerts_v1";
const NOTIFIED_VERSION_KEY = "@footballverse_notified_version_v1";

const CLUB_SYNONYMS: Record<string, string[]> = {
  "al-ahly": ["al ahly", "الأهلي", "ahly"],
  zamalek: ["zamalek", "الزمالك"],
  pyramids: ["pyramids", "بيراميدز"],
  "al-hilal": ["al hilal", "الهلال"],
  "al-nassr": ["al nassr", "النصر"],
  "al-ittihad": ["al ittihad", "الاتحاد"],
  "real-madrid": ["real madrid", "ريال مدريد"],
  barcelona: ["barcelona", "fc barcelona", "برشلونة"],
  liverpool: ["liverpool", "ليفربول"],
  "man-city": ["manchester city", "man city", "مانشستر سيتي"],
  "man-utd": ["manchester united", "man utd", "مانشستر يونايتد"],
  arsenal: ["arsenal", "أرسنال"],
  chelsea: ["chelsea", "تشيلسي"],
  tottenham: ["tottenham", "spurs", "توتنهام"],
  bayern: ["bayern", "بايرن"],
  psg: ["paris saint-germain", "psg", "باريس"],
};

function matchesFavorite(name: string, slug: string): boolean {
  const n = String(name || "").toLowerCase();
  const s = String(slug || "").toLowerCase();
  if (!n || !s) return false;
  const list = CLUB_SYNONYMS[s] || [s.replace(/-/g, " ")];
  return list.some((k) => n.includes(k));
}

function isNewerSemver(remote: string, local: string): boolean {
  const a = String(remote || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const b = String(local || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) > (b[i] || 0)) return true;
    if ((a[i] || 0) < (b[i] || 0)) return false;
  }
  return false;
}

export async function showLocalSystemNotification(
  title: string,
  body: string,
  opts?: { channelId?: string; url?: string; isApkDownload?: boolean; data?: Record<string, any> }
): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await ensureAndroidNotificationChannels();
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: "default",
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: {
          ...(opts?.data || {}),
          ...(opts?.url ? { url: opts.url } : {}),
          ...(opts?.isApkDownload ? { isApkDownload: true } : {}),
        },
      },
      trigger: null, // Immediate OS heads-up notification outside the app!
    });
  } catch {}
}

export async function saveLocalFavoriteTeams(teams: string[]): Promise<void> {
  try {
    await AsyncStorage.setItem(FAV_TEAMS_KEY, JSON.stringify(teams));
  } catch {}
}

export async function loadLocalFavoriteTeams(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(FAV_TEAMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Zero-Firebase background checker:
 * 1) Checks /api/notifications for new unread Admin/SOC/Test/Broadcast alerts
 * 2) Checks /api/matches for live goals & full-time results of user's favorite clubs
 * 3) Checks /api/site-settings for newer APK versions published by Admin
 * Fires real Android system notifications (sound, vibration, lockscreen banner) outside the app!
 */
export async function runAlertsCheck(): Promise<number> {
  let fired = 0;
  const origin = getServerOrigin();

  // 1. Account Notifications (Broadcast, Admin Test, SOC Alerts)
  try {
    const sessionRaw = await AsyncStorage.getItem(SESSION_KEY);
    const session = sessionRaw ? JSON.parse(sessionRaw) : null;
    const token: string | null = session?.token || null;

    if (token) {
      const res = await fetch(`${origin}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      if (res.ok) {
        const json = await res.json();
        const list: any[] = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
        const unread = list.filter((n) => n?.unread && n?.id);
        const seenRaw = await AsyncStorage.getItem(SEEN_NOTIFS_KEY);
        const seenArr: string[] = seenRaw ? JSON.parse(seenRaw) : [];
        const isFirstRun = !seenRaw;
        const seen = new Set(seenArr);

        for (const n of unread.slice(0, 5)) {
          if (!isFirstRun && !seen.has(n.id)) {
            const isSec = /أمني|soc|حظر|اختراق|🚨/i.test(`${n.title} ${n.body}`);
            await showLocalSystemNotification(String(n.title || "FootballVerse"), String(n.body || ""), {
              channelId: isSec ? "footballverse_security" : "footballverse_alerts",
            });
            fired++;
          }
          seen.add(n.id);
        }
        await AsyncStorage.setItem(SEEN_NOTIFS_KEY, JSON.stringify([...seen].slice(-80)));
      }
    }
  } catch {}

  // 2. Favorite Clubs Live Goals & Full-Time Results
  try {
    const favs = await loadLocalFavoriteTeams();
    if (favs.length > 0) {
      const today = cairoDateOffset(0);
      const res = await fetch(`${origin}/api/matches?date=${today}`, {
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const json = await res.json();
        const matches: any[] = Array.isArray(json?.matches) ? json.matches : [];
        const seenMatchRaw = await AsyncStorage.getItem(SEEN_MATCH_ALERTS_KEY);
        const seenMatch = new Set<string>(seenMatchRaw ? JSON.parse(seenMatchRaw) : []);

        for (const m of matches) {
          if (!m?.id || (m.state !== "live" && m.state !== "finished")) continue;
          const isFav = favs.some(
            (slug) => matchesFavorite(m.home?.name, slug) || matchesFavorite(m.away?.name, slug)
          );
          if (!isFav) continue;

          const h = m.goals?.home ?? 0;
          const a = m.goals?.away ?? 0;
          const key = `${m.id}|${m.state}|${h}-${a}`;
          if (seenMatch.has(key)) continue;

          const title =
            m.state === "finished"
              ? `انتهت المباراة: ${m.home.name} ${h} - ${a} ${m.away.name}`
              : `تحديث مباشر: ${m.home.name} ${h} - ${a} ${m.away.name}`;
          const body = `${m.league?.name || "FOTBOOL"} — اضغط لعرض التفاصيل داخل التطبيق.`;
          await showLocalSystemNotification(title, body, {
            data: {
              screen: "MatchDetail",
              matchId: String(m.id),
              homeName: m.home?.name,
              awayName: m.away?.name,
              leagueName: m.league?.name,
              homeGoals: h,
              awayGoals: a,
              state: m.state,
            },
          });
          seenMatch.add(key);
          fired++;
        }
        await AsyncStorage.setItem(SEEN_MATCH_ALERTS_KEY, JSON.stringify([...seenMatch].slice(-120)));
      }
    }
  } catch {}

  // 3. New App Version Alert
  try {
    const currentVersion = Constants.expoConfig?.version || "0.3.0";
    const res = await fetch(`${origin}/api/site-settings`, { headers: { Accept: "application/json" } });
    if (res.ok) {
      const json = await res.json();
      const remoteVersion = String(json?.data?.apkVersion || "").trim();
      const url = String(json?.data?.apkDownloadUrl || "").trim();
      const lastNotified = await AsyncStorage.getItem(NOTIFIED_VERSION_KEY);
      if (remoteVersion && isNewerSemver(remoteVersion, currentVersion) && lastNotified !== remoteVersion && /^https?:\/\//i.test(url)) {
        await showLocalSystemNotification(
          `تحديث جديد متاح v${remoteVersion}`,
          String(json?.data?.apkReleaseNotes || "اضغط لتحميل أحدث نسخة من FOTBOOL الآن."),
          { url, isApkDownload: true }
        );
        await AsyncStorage.setItem(NOTIFIED_VERSION_KEY, remoteVersion);
        fired++;
      }
    }
  } catch {}

  return fired;
}

if (Platform.OS !== "web" && !TaskManager.isTaskDefined(BACKGROUND_ALERTS_TASK)) {
  TaskManager.defineTask(BACKGROUND_ALERTS_TASK, async () => {
    try {
      await runAlertsCheck();
      const { syncPinnedLiveNotifications } = await import("./liveScoreNotification");
      await syncPinnedLiveNotifications();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function registerBackgroundAlertsTask(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_ALERTS_TASK);
    if (!isRegistered) {
      await BackgroundTask.registerTaskAsync(BACKGROUND_ALERTS_TASK, {
        minimumInterval: 15, // 15 minutes (Android OS minimum for background tasks)
      });
    }
  } catch {}
}
