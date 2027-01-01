import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { requireOptionalNativeModule } from "expo-modules-core";
import { cairoDateOffset, getServerOrigin, type UnifiedMatch } from "./api";
import { ensureAndroidNotificationChannels } from "./pushNotifications";
import { loadLocalFavoriteTeams } from "./backgroundAlerts";

type NativeLiveScoreStickyModule = {
  isAvailable?: () => boolean;
  startOrUpdate?: (matchesJson: string, favTeamsJson: string, apiOrigin: string) => Promise<void>;
  stop?: () => Promise<void>;
};

function getNativeLiveScoreModule(): NativeLiveScoreStickyModule | null {
  if (Platform.OS !== "android") return null;
  try {
    return requireOptionalNativeModule<NativeLiveScoreStickyModule>("LiveScoreSticky");
  } catch {
    return null;
  }
}

const PINNED_IDS_KEY = "@fotbool_pinned_live_ids_v1";
const LAST_SCORES_KEY = "@fotbool_live_scores_state_v1";
const ACTIVE_STICKY_IDS_KEY = "@fotbool_active_sticky_ids_v1";
const ACTIVE_STICKY_CARDS_KEY = "@fotbool_active_sticky_cards_v1";

type StickyCardSnapshot = {
  id: string;
  notifId: string;
  title: string;
  body: string;
  data: Record<string, any>;
};

let cachedStickyCards: StickyCardSnapshot[] = [];
let enforcingSticky = false;

const CLUB_SYNONYMS: Record<string, string[]> = {
  "al-ahly": ["al ahly", "الأهلي", "ahly"],
  zamalek: ["zamalek", "الزمالك"],
  pyramids: ["pyramids", "بيراميدز"],
  "al-hilal": ["al hilal", "الهلال"],
  "al-nassr": ["al nassr", "النصر"],
  "al-ittihad": ["al ittihad", "الاتحاد"],
  "real-madrid": ["real madrid", "ريال مدريد"],
  barcelona: ["barcelona", "برشلونة"],
  liverpool: ["liverpool", "ليفربول"],
  "man-city": ["manchester city", "man city", "مانشستر سيتي"],
  "man-utd": ["manchester united", "man utd", "مانشستر يونايتد"],
  arsenal: ["arsenal", "أرسنال"],
  chelsea: ["chelsea", "تشيلسي"],
};

function teamMatchesFav(teamName: string, fav: string): boolean {
  const n = String(teamName || "").toLowerCase().trim();
  const f = String(fav || "").toLowerCase().trim();
  if (!n || !f) return false;
  if (n.includes(f) || f.includes(n)) return true;
  for (const [slug, syns] of Object.entries(CLUB_SYNONYMS)) {
    const group = [slug, slug.replace(/-/g, " "), ...syns];
    if (group.some((g) => f.includes(g) || g.includes(f))) {
      if (group.some((g) => n.includes(g))) return true;
    }
  }
  return false;
}

export async function getPinnedLiveMatchIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(PINNED_IDS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function isLiveMatchPinned(matchId: string): Promise<boolean> {
  const ids = await getPinnedLiveMatchIds();
  return ids.includes(matchId);
}

export async function pinLiveMatch(matchId: string): Promise<void> {
  const ids = await getPinnedLiveMatchIds();
  if (!ids.includes(matchId)) {
    await AsyncStorage.setItem(PINNED_IDS_KEY, JSON.stringify([...ids, matchId].slice(-12)));
  }
  void syncPinnedLiveNotifications();
}

export async function unpinLiveMatch(matchId: string): Promise<void> {
  const ids = await getPinnedLiveMatchIds();
  await AsyncStorage.setItem(PINNED_IDS_KEY, JSON.stringify(ids.filter((x) => x !== matchId)));
  if (Platform.OS !== "web") {
    await Notifications.dismissNotificationAsync(`live-scoreboard-${matchId}`).catch(() => {});
  }
}

async function fetchGoalScorerDetails(
  origin: string,
  matchId: string,
  homeName: string,
  awayName: string
): Promise<{ scorer?: string; minute?: string; assist?: string; team?: string } | null> {
  try {
    if (matchId.startsWith("goal-")) {
      const cleanId = matchId.replace(/^goal-/, "");
      const res = await fetch(`${origin}/api/football/goal-fixture?id=${encodeURIComponent(cleanId)}`);
      if (!res.ok) return null;
      const json = await res.json();
      const evs: any[] = Array.isArray(json?.data?.[0]?.detail?.events) ? json.data[0].detail.events : [];
      const goals = evs.filter((e) => String(e?.type || "").toUpperCase().includes("GOAL"));
      const latest = goals[goals.length - 1];
      if (!latest) return null;
      return {
        scorer: String(latest.player || latest.scorer || "").trim() || undefined,
        minute: String(latest.minute || latest.time || "").replace(/[^0-9+]/g, "") || undefined,
        assist: String(latest.assist || latest.secondaryPlayer || latest.assistPlayer || "").trim() || undefined,
        team:
          latest.side === "home"
            ? homeName
            : latest.side === "away"
              ? awayName
              : String(latest.team || "").trim() || undefined,
      };
    }
    if (matchId.startsWith("espn-")) {
      const m = matchId.match(/^espn-([a-z0-9.-]+)-(\d{4,12})$/i);
      if (!m) return null;
      const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${m[1]}/summary?event=${m[2]}`);
      if (!res.ok) return null;
      const j = await res.json();
      const goals = (Array.isArray(j?.keyEvents) ? j.keyEvents : []).filter((ev: any) =>
        /goal/i.test(String(ev?.type?.text || ""))
      );
      const latest = goals[goals.length - 1];
      if (!latest) return null;
      return {
        scorer: String(latest?.participants?.[0]?.athlete?.displayName || "").trim() || undefined,
        assist: String(latest?.participants?.[1]?.athlete?.displayName || "").trim() || undefined,
        minute: String(latest?.clock?.displayValue || "").replace(/[^0-9+]/g, "") || undefined,
        team: String(latest?.team?.displayName || "").trim() || undefined,
      };
    }
  } catch {}
  return null;
}

async function loadAllFavoriteClubNames(): Promise<string[]> {
  const out = new Set<string>();
  try {
    const legacy = await loadLocalFavoriteTeams();
    legacy.forEach((t) => { if (t) out.add(t); });
  } catch {}
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const prefKeys = allKeys.filter((k) => k.startsWith("@fotbool_profile_prefs_v2:"));
    for (const k of prefKeys) {
      const raw = await AsyncStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.favoriteClubs)) {
        parsed.favoriteClubs.forEach((c: any) => {
          if (c?.name) out.add(String(c.name));
        });
      }
    }
  } catch {}
  return [...out];
}

/**
 * Zero-network anti-swipe watchdog (Android 14+ allows manual swipe of regular sticky notifications):
 * Checks OS presented notifications every ~2.5s; if any currently LIVE scoreboard notification was
 * swiped away by the user, immediately re-pins it silently until the match ends!
 */
export async function enforceStickyNotificationsPresent(): Promise<void> {
  if (Platform.OS !== "android" || enforcingSticky) return;
  // When the native Android ForegroundService + deleteIntent BroadcastReceiver (v0.3.4+) is installed,
  // Android handles instant <250ms re-post natively even when the app is completely closed.
  const nativeMod = getNativeLiveScoreModule();
  if (nativeMod?.startOrUpdate) return;

  enforcingSticky = true;
  try {
    let cards = cachedStickyCards;
    if (!cards.length) {
      const raw = await AsyncStorage.getItem(ACTIVE_STICKY_CARDS_KEY).catch(() => null);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          cards = parsed;
          cachedStickyCards = parsed;
        }
      }
    }
    if (!cards.length) return;

    const presented = await Notifications.getPresentedNotificationsAsync().catch(() => []);
    const presentedIds = new Set(presented.map((n) => n?.request?.identifier).filter(Boolean));

    for (const c of cards) {
      if (!presentedIds.has(c.notifId)) {
        await Notifications.scheduleNotificationAsync({
          identifier: c.notifId,
          content: {
            title: c.title,
            body: c.body,
            sticky: true,
            autoDismiss: false,
            sound: false,
            priority: Notifications.AndroidNotificationPriority.HIGH,
            data: c.data,
          },
          trigger: { channelId: "footballverse_live_ongoing" } as any,
        }).catch(() => {});
      }
    }
  } catch {
  } finally {
    enforcingSticky = false;
  }
}

/**
 * Automatically pins persistent un-dismissible live match scoreboard notifications:
 * - On Android v0.3.4+ (native LiveScoreSticky ForegroundService + deleteIntent BroadcastReceiver):
 *   truly un-dismissible even on Android 14/15/16 and even when the app is completely closed!
 * - On v0.3.3 OTA fallback: pins sticky notification + 2.5s active anti-swipe watchdog.
 * - Updates minute & score in-place silently; fires SEPARATE loud goal notification with
 *   scorer name, minute, team & assist; auto-removes the moment the match finishes.
 */
export async function syncPinnedLiveNotifications(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await ensureAndroidNotificationChannels();
    const origin = getServerOrigin();
    const [pinnedIds, favTeams, scoresRaw, activeStickyRaw] = await Promise.all([
      getPinnedLiveMatchIds(),
      loadAllFavoriteClubNames(),
      AsyncStorage.getItem(LAST_SCORES_KEY).catch(() => null),
      AsyncStorage.getItem(ACTIVE_STICKY_IDS_KEY).catch(() => null),
    ]);

    const prevScores: Record<string, { h: number; a: number; state: string }> = scoresRaw ? JSON.parse(scoresRaw) : {};
    const activeSticky = new Set<string>(activeStickyRaw ? JSON.parse(activeStickyRaw) : []);

    const today = cairoDateOffset(0);
    const res = await fetch(`${origin}/api/matches?date=${today}`, { headers: { Accept: "application/json" } });
    if (!res.ok) return;
    const json = await res.json();
    const matches: UnifiedMatch[] = Array.isArray(json?.matches) ? json.matches : [];

    // Identify target matches automatically: favorite clubs first; if user has no favorite clubs playing live, auto-pin top Tier-1 live match
    const favLiveMatches = matches.filter(
      (m) => m.state === "live" && favTeams.some((f) => teamMatchesFav(m.home.name, f) || teamMatchesFav(m.away.name, f))
    );
    const fallbackAutoLiveId =
      favLiveMatches.length === 0 && favTeams.length === 0
        ? matches.find((m) => m.state === "live" && (m.league?.tier ?? 4) === 1)?.id || null
        : null;

    const nativeMod = getNativeLiveScoreModule();
    const hasNativeSticky = Boolean(nativeMod?.startOrUpdate);

    const nextActiveSticky = new Set<string>();
    const nextStickyCards: StickyCardSnapshot[] = [];
    const nativeLivePayload: Array<{
      id: string;
      home: string;
      away: string;
      homeGoals: number;
      awayGoals: number;
      minute: string;
      league: string;
      homeLogo?: string | null;
      awayLogo?: string | null;
    }> = [];
    const matchById = new Map<string, UnifiedMatch>();
    matches.forEach((m) => matchById.set(m.id, m));

    for (const m of matches) {
      const isPinned = pinnedIds.includes(m.id);
      const isFav = favTeams.some((f) => teamMatchesFav(m.home.name, f) || teamMatchesFav(m.away.name, f));
      const isAutoFeatured = fallbackAutoLiveId === m.id;
      if (!isPinned && !isFav && !isAutoFeatured && !activeSticky.has(m.id)) continue;

      const h = m.goals?.home ?? 0;
      const a = m.goals?.away ?? 0;
      const prev = prevScores[m.id];
      const notifId = `live-scoreboard-${m.id}`;

      if (m.state === "live") {
        nextActiveSticky.add(m.id);
        const minuteStr =
          m.status === "HT" || m.clockLabel === "HT"
            ? "استراحة"
            : m.clockLabel
              ? `${m.clockLabel}'`
              : m.elapsed != null
                ? `${m.elapsed}'`
                : "مباشر";

        const title = `⚽ ${m.home.name} ${h} - ${a} ${m.away.name}  (${minuteStr})`;
        const body = `${m.league?.name || "FOTBOOL"} · مباشر الآن`;
        const data = {
          screen: "MatchDetail",
          matchId: m.id,
          homeName: m.home.name,
          awayName: m.away.name,
          leagueName: m.league?.name,
          homeGoals: h,
          awayGoals: a,
          state: m.state,
        };

        nativeLivePayload.push({
          id: m.id,
          home: m.home.name,
          away: m.away.name,
          homeGoals: h,
          awayGoals: a,
          minute: minuteStr,
          league: m.league?.name || "FOTBOOL",
          homeLogo: m.home.photo || null,
          awayLogo: m.away.photo || null,
        });

        nextStickyCards.push({ id: m.id, notifId, title, body, data });

        // 1) If native ForegroundService module isn't installed yet (v0.3.3), post sticky JS notification
        if (!hasNativeSticky) {
          await Notifications.scheduleNotificationAsync({
            identifier: notifId,
            content: {
              title,
              body,
              sticky: true,
              autoDismiss: false,
              sound: false,
              priority: Notifications.AndroidNotificationPriority.HIGH,
              data,
            },
            trigger: { channelId: "footballverse_live_ongoing" } as any,
          }).catch(() => {});
        } else {
          // Ensure no duplicate Expo JS sticky notification lingers alongside native ForegroundService
          await Notifications.dismissNotificationAsync(notifId).catch(() => {});
        }

        // 2) If a GOAL was just scored, fire a SEPARATE loud alert with Scorer Name, Team, Minute & Assist!
        if (prev && (h > prev.h || a > prev.a)) {
          const scoringTeamFallback = h > prev.h ? m.home.name : m.away.name;
          const gInfo = await fetchGoalScorerDetails(origin, m.id, m.home.name, m.away.name);
          const minLabel = gInfo?.minute || m.clockLabel || (m.elapsed != null ? String(m.elapsed) : "");
          const scoringTeam = gInfo?.team || scoringTeamFallback;
          const goalTitle = gInfo?.scorer
            ? `⚽ هدف! ${gInfo.scorer}${minLabel ? ` (${minLabel}')` : ""} — ${scoringTeam}`
            : `⚽ هدف لصالح ${scoringTeam}!${minLabel ? ` (${minLabel}')` : ""}`;
          const goalBody = `${m.home.name} ${h} - ${a} ${m.away.name}${gInfo?.assist ? ` · أسيست: ${gInfo.assist}` : ""} · ${m.league?.name || "FOTBOOL"}`;

          await Notifications.scheduleNotificationAsync({
            content: {
              title: goalTitle,
              body: goalBody,
              sound: "default",
              priority: Notifications.AndroidNotificationPriority.MAX,
              data,
            },
            trigger: { channelId: "footballverse_alerts" } as any,
          }).catch(() => {});
        }

        prevScores[m.id] = { h, a, state: m.state };
      } else if (m.state === "finished" && (activeSticky.has(m.id) || (prev && prev.state === "live"))) {
        // Match ENDED — unlock and dismiss the sticky notification immediately & send dismissible Full-Time alert!
        await Notifications.dismissNotificationAsync(notifId).catch(() => {});
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `🏆 انتهت المباراة: ${m.home.name} ${h} - ${a} ${m.away.name}`,
            body: `${m.league?.name || "FOTBOOL"} — اضغط لعرض الإحصائيات والملخص الكامل.`,
            sound: "default",
            priority: Notifications.AndroidNotificationPriority.HIGH,
            data: {
              screen: "MatchDetail",
              matchId: m.id,
              homeName: m.home.name,
              awayName: m.away.name,
              leagueName: m.league?.name,
              homeGoals: h,
              awayGoals: a,
              state: "finished",
            },
          },
          trigger: { channelId: "footballverse_alerts" } as any,
        }).catch(() => {});
        prevScores[m.id] = { h, a, state: "finished" };
      }
    }

    // Hand off to Native Android ForegroundService + deleteIntent RestoreReceiver on v0.3.4+
    if (hasNativeSticky) {
      if (nativeLivePayload.length > 0) {
        await nativeMod!.startOrUpdate!(
          JSON.stringify(nativeLivePayload),
          JSON.stringify(favTeams),
          origin
        ).catch(() => {});
      } else {
        await nativeMod!.stop?.().catch(() => {});
      }
    }

    // Dismiss any stale sticky notifications for matches no longer live in today's feed
    for (const oldId of activeSticky) {
      if (!nextActiveSticky.has(oldId)) {
        const found = matchById.get(oldId);
        if (!found || found.state !== "live") {
          await Notifications.dismissNotificationAsync(`live-scoreboard-${oldId}`).catch(() => {});
        }
      }
    }

    cachedStickyCards = nextStickyCards;
    await AsyncStorage.setItem(LAST_SCORES_KEY, JSON.stringify(prevScores)).catch(() => {});
    await AsyncStorage.setItem(ACTIVE_STICKY_IDS_KEY, JSON.stringify([...nextActiveSticky])).catch(() => {});
    await AsyncStorage.setItem(ACTIVE_STICKY_CARDS_KEY, JSON.stringify(nextStickyCards)).catch(() => {});
  } catch {}
}
