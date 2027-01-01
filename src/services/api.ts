import { NativeModules, Platform } from "react-native";

export type Position = "GK" | "DEF" | "MID" | "FWD";

export type MobileUser = {
  id: string;
  name: string;
  email: string;
  handle: string;
  role?: string;
  plan?: string;
  level: number;
  xp: number;
  xpNext: number;
  followers: number;
  following: number;
  badges: string[];
  favoriteTeamId?: string;
  favoritePlayerId?: string;
  bookmarks?: string[];
};

export type UnifiedMatch = {
  id: string;
  source: "goal" | "bsd" | "espn" | "football-data";
  kickoff: string;
  status: string;
  state: "live" | "finished" | "upcoming" | "other";
  elapsed: number | null;
  clockLabel: string | null;
  league: {
    id: string;
    slug: string | null;
    name: string;
    country: string | null;
    logo?: string | null;
    tier?: 1 | 2 | 3 | 4;
  };
  home: { id: string; name: string; photo: string | null };
  away: { id: string; name: string; photo: string | null };
  goals: { home: number | null; away: number | null };
  venue: string | null;
  detailHref?: string;
};

export type ApiProviderCheck = {
  id: string;
  name: string;
  category: string;
  configured: boolean;
  envVar: string | null;
  status: "online" | "degraded" | "offline" | "unconfigured";
  httpStatus: number | null;
  latencyMs: number | null;
  quota: string | null;
  role: string;
  message: string;
  docsUrl?: string;
};

export type ApiHealthSnapshot = {
  checkedAt: string;
  serverOrigin: string;
  summary: {
    total: number;
    online: number;
    degraded: number;
    offline: number;
    unconfigured: number;
  };
  providers: ApiProviderCheck[];
};

export type MatchesApiResponse = {
  state: string;
  date: string;
  league: string;
  total: number;
  liveCount: number;
  sources: Record<string, { state: string; count: number }>;
  matches: UnifiedMatch[];
  fetchedAt: string;
};

export type ActivePlayerItem = {
  id: string;
  name: string;
  arabicName: string | null;
  clubId: string;
  clubName: string;
  position: Position;
  competitionId: string;
  competitionName: string;
  region: string;
  priceTenths: number;
  photo: string | null;
  fullPhoto: string | null;
  profileHref: string | null;
  hasStats: boolean;
  points: number | null;
  goals: number | null;
  assists: number | null;
  minutes: number | null;
  matches: number | null;
  cleanSheets: number | null;
  saves: number | null;
  yellow: number | null;
  red: number | null;
  ratingAvg: number | null;
  stats: {
    points: number | null;
    minutes: number;
    matches: number;
    goals: number;
    assists: number;
    cleanSheets: number;
    saves: number;
    yellow: number;
    red: number;
    ratingAvg: number | null;
    breakdown?: Record<string, number>;
    recentMatches?: Array<{
      fixtureId: string;
      date: string;
      opponent: string;
      homeAway: "H" | "A";
      score: string;
      minutes: number;
      goals: number;
      assists: number;
      points: number | null;
    }>;
  } | null;
};

export type GlobalPlayerItem = {
  id: string;
  wikidataId: string;
  name: string;
  arabicName: string | null;
  articleTitle: string;
  countries: string[];
  continents: string[];
  hasCareer: boolean;
  photo: string | null;
  fullPhoto: string | null;
  profileHref: string;
};

export type PlayersCatalogResponse = {
  mode: "leagues" | "global";
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  items: ActivePlayerItem[] | GlobalPlayerItem[];
  overview: {
    activePlayers: number;
    activeWithStats: number;
    activeClubs: number;
    leaguesCount: number;
    globalPlayers: number;
    globalWithPhoto: number;
  };
  leagues: Array<{ id: string; name: string; region: string; count: number; withStats: number; clubs: number }>;
};

export type FantasyPoolPlayer = {
  id: string;
  name: string;
  clubId: string;
  clubName: string;
  position: Position;
  priceTenths: number;
  photo?: string | null;
  clubLogo?: string | null;
  sourceUrl: string;
};

export type FantasyPoolResponse = {
  competition: string;
  count: number;
  coveredClubs: number;
  clubOptions: [string, string][];
  players: FantasyPoolPlayer[];
};

export type GoalPointsResponse = {
  state: string;
  competition?: string;
  fixturesUsed: number;
  fixturesExcluded: number;
  from: string | null;
  to: string | null;
  matchedPlayers: number;
  players: Record<
    string,
    {
      points: number | null;
      minutes: number;
      matches: number;
      goals: number;
      assists: number;
      cleanSheets: number;
      saves: number;
      yellow: number;
      red: number;
      ratingAvg: number | null;
      breakdown: Record<string, number>;
      recentMatches: Array<{
        fixtureId: string;
        date: string;
        opponent: string;
        homeAway: "H" | "A";
        score: string;
        minutes: number;
        goals: number;
        assists: number;
        points: number | null;
      }>;
    }
  >;
};

export type LiveNewsItem = {
  id: string;
  title: string;
  summary?: string;
  category: string;
  source: string;
  author?: string;
  time: string;
  url?: string;
  image?: string | null;
  body?: string[];
  readMinutes?: number;
};

export type EspnLeagueResponse = {
  id: string;
  nameAr: string;
  countryAr: string;
  table: Array<{
    id: string;
    rank: number;
    name: string;
    logo: string;
    points: number;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    goalsFor: number;
    goalsAgainst: number;
    diff: number;
  }>;
  clubs: Array<{ id: string; name: string; logo: string; shortName: string }>;
  fixtures: Array<{
    id: string;
    date: string;
    venue: string;
    status: string;
    completed: boolean;
    homeName: string;
    homeLogo: string;
    homeScore: string | number | null;
    awayName: string;
    awayLogo: string;
    awayScore: string | number | null;
  }>;
};

export type ServerNotification = {
  id: string;
  type: "goal" | "news" | "transfer" | "fantasy" | "system";
  title: string;
  body: string;
  time: string;
  unread: boolean;
};

// Runtime auth token & optional server override synced from Zustand store
let activeToken: string | null = null;
let customServerOrigin: string | null = null;

export function setApiAuthToken(token: string | null) {
  activeToken = token;
}

const PRODUCTION_API_ORIGIN = "https://fotbool.vercel.app";

export function setCustomServerOrigin(origin: string | null) {
  const isDev = typeof __DEV__ !== "undefined" && __DEV__;
  if (!isDev) {
    customServerOrigin = null;
    return;
  }
  customServerOrigin = origin ? origin.replace(/\/+$/, "") : null;
}

/**
 * Resolves the unified FootballVerse server origin:
 * - Production builds (!__DEV__): ALWAYS target EXPO_PUBLIC_API_URL or https://fotbool.vercel.app.
 *   Never falls back to LAN IPs, localhost, or emulator addresses.
 * - Development builds (__DEV__): supports explicit override, Metro LAN IP, emulator, or localhost.
 */
export function getServerOrigin(): string {
  const isDev = typeof __DEV__ !== "undefined" && __DEV__;
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

  if (!isDev) {
    if (envUrl && /^https:\/\//i.test(envUrl)) {
      return envUrl.replace(/\/+$/, "");
    }
    return PRODUCTION_API_ORIGIN;
  }

  if (customServerOrigin) return customServerOrigin;
  if (envUrl) return envUrl.replace(/\/+$/, "");

  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.location?.hostname) {
      const host = window.location.hostname;
      if (host === "localhost" || host === "127.0.0.1") return `http://${host}:3000`;
      return `${window.location.protocol}//${host}:3000`;
    }
    return "http://localhost:3000";
  }

  // On Expo Go / React Native dev client, extract the PC LAN IP from Metro bundle URL
  try {
    const scriptURL: string | undefined = NativeModules?.SourceCode?.scriptURL;
    if (scriptURL) {
      const match = scriptURL.match(/^https?:\/\/([^:/]+)/i);
      if (match?.[1] && match[1] !== "localhost" && match[1] !== "127.0.0.1") {
        return `http://${match[1]}:3000`;
      }
    }
  } catch {}

  if (Platform.OS === "android") return "http://10.0.2.2:3000";
  return "http://localhost:3000";
}

export function resolveMediaUrl(pathOrUrl?: string | null): string | null {
  if (!pathOrUrl) return null;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  if (pathOrUrl.startsWith("/")) return `${getServerOrigin()}${pathOrUrl}`;
  return `${getServerOrigin()}/${pathOrUrl}`;
}

export function cairoDateOffset(daysOffset = 0): string {
  const now = new Date(Date.now() + daysOffset * 86_400_000);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {}
  return now.toISOString().slice(0, 10);
}

async function rawFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${getServerOrigin()}${path}`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers as Record<string, string>),
  };
  if (activeToken) {
    headers.Authorization = `Bearer ${activeToken}`;
  }

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    throw new Error(`تعذر الاتصال بسيرفر FootballVerse (${getServerOrigin()}). تأكد من تشغيل السيرفر.`);
  }

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new Error("رد غير متوقع من السيرفر");
  }

  if (!res.ok || json?.success === false) {
    const msg = json?.message || json?.error || `خطأ من الخادم (${res.status})`;
    throw new Error(msg);
  }
  return json as T;
}

/** Express backend routes wrap payloads in { success, data, message } */
async function backendRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const json = await rawFetch<{ success?: boolean; data: T; message?: string }>(`/api${endpoint}`, options);
  return (json && typeof json === "object" && "data" in json ? json.data : json) as T;
}

// ───────────── Unified World Competitions Catalog (same 14 as Web!) ─────────────
export const WORLD_COMPETITIONS = [
  { id: "pl", name: "الدوري الإنجليزي", region: "إنجلترا", icon: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "egypt", name: "الدوري المصري", region: "مصر", icon: "🇪🇬", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "egypt-cup", name: "كأس مصر", region: "مصر", icon: "🏆", season: "2026/27", fantasy: false, kind: "tournament" as const },
  { id: "laliga", name: "الدوري الإسباني", region: "إسبانيا", icon: "🇪🇸", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "serie-a", name: "الدوري الإيطالي", region: "إيطاليا", icon: "🇮🇹", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "bl1", name: "الدوري الألماني", region: "ألمانيا", icon: "🇩🇪", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "ligue1", name: "الدوري الفرنسي", region: "فرنسا", icon: "🇫🇷", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "ucl", name: "دوري أبطال أوروبا", region: "أوروبا", icon: "🏆", season: "2026/27", fantasy: true, kind: "tournament" as const },
  { id: "caf-cl", name: "دوري أبطال أفريقيا", region: "أفريقيا", icon: "🌍", season: "2026/27", fantasy: false, kind: "tournament" as const },
  { id: "caf-cc", name: "كأس الكونفدرالية الأفريقية", region: "أفريقيا", icon: "🏆", season: "2026/27", fantasy: false, kind: "tournament" as const },
  { id: "saudi", name: "دوري روشن السعودي", region: "السعودية", icon: "🇸🇦", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "mls", name: "الدوري الأمريكي MLS", region: "أمريكا", icon: "🇺🇸", season: "2026", fantasy: true, kind: "league" as const },
  { id: "eredivisie", name: "الدوري الهولندي", region: "هولندا", icon: "🇳🇱", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "portugal", name: "الدوري البرتغالي", region: "البرتغال", icon: "🇵🇹", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "turkey", name: "الدوري التركي", region: "تركيا", icon: "🇹🇷", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "belgium", name: "الدوري البلجيكي", region: "بلجيكا", icon: "🇧🇪", season: "2026/27", fantasy: true, kind: "league" as const },
  { id: "uel", name: "الدوري الأوروبي", region: "أوروبا", icon: "🌍", season: "2026/27", fantasy: false, kind: "tournament" as const },
  { id: "uecl", name: "دوري المؤتمر الأوروبي", region: "أوروبا", icon: "🌐", season: "2026/27", fantasy: false, kind: "tournament" as const },
  { id: "world-cup", name: "كأس العالم", region: "دولي", icon: "🌎", season: "2026", fantasy: false, kind: "tournament" as const },
  { id: "afcon", name: "كأس أمم أفريقيا", region: "أفريقيا", icon: "🌍", season: "2026/27", fantasy: false, kind: "tournament" as const },
  { id: "championship", name: "التشامبيونشيب الإنجليزي", region: "إنجلترا", icon: "⚽", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "bl2", name: "الدوري الألماني الدرجة 2", region: "ألمانيا", icon: "🇩🇪", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "segunda", name: "الدوري الإسباني الدرجة 2", region: "إسبانيا", icon: "🇪🇸", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "ligue2", name: "الدوري الفرنسي الدرجة 2", region: "فرنسا", icon: "🇫🇷", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "morocco", name: "البطولة المغربية الاحترافية", region: "المغرب", icon: "🇲🇦", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "brazil", name: "الدوري البرازيلي الممتاز", region: "البرازيل", icon: "🇧🇷", season: "2026", fantasy: false, kind: "league" as const },
  { id: "argentina", name: "الدوري الأرجنتيني الممتاز", region: "الأرجنتين", icon: "🇦🇷", season: "2026", fantasy: false, kind: "league" as const },
  { id: "liga-mx", name: "الدوري المكسيكي الممتاز", region: "المكسيك", icon: "🇲🇽", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "scottish", name: "الدوري الاسكتلندي", region: "اسكتلندا", icon: "🏴󠁧󠁢󠁳󠁣󠁴󠁿", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "austria", name: "الدوري النمساوي", region: "النمسا", icon: "🇦🇹", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "switzerland", name: "الدوري السويسري", region: "سويسرا", icon: "🇨🇭", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "greece", name: "الدوري اليوناني", region: "اليونان", icon: "🇬🇷", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "poland", name: "الدوري البولندي", region: "بولندا", icon: "🇵🇱", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "a-league", name: "الدوري الأسترالي", region: "أستراليا", icon: "🇦🇺", season: "2026/27", fantasy: false, kind: "league" as const },
  { id: "eerste-divisie", name: "الدوري الهولندي الدرجة 2", region: "هولندا", icon: "🇳🇱", season: "2026/27", fantasy: false, kind: "league" as const },
] as const;

export function resolveLeagueIdFromName(leagueName?: string | null): string | null {
  const n = String(leagueName || "").toLowerCase().trim();
  if (!n) return null;
  if (n.includes("المصري") || n.includes("egyptian premier")) return "egypt";
  if (n.includes("كأس مصر") || n.includes("egypt cup")) return "egypt-cup";
  if (n.includes("السعودي") || n.includes("روشن") || n.includes("saudi")) return "saudi";
  if (n.includes("الإنجليزي") || n.includes("البريميرليج") || n.includes("premier league")) return "pl";
  if (n.includes("الإسباني") || n.includes("الليجا") || n.includes("la liga") || n.includes("laliga")) return "laliga";
  if (n.includes("الإيطالي") || n.includes("serie a")) return "serie-a";
  if (n.includes("الألماني") || n.includes("bundesliga")) return "bl1";
  if (n.includes("الفرنسي") || n.includes("ligue 1")) return "ligue1";
  if (n.includes("أبطال أوروبا") || n.includes("champions league")) {
    if (n.includes("أفريقيا") || n.includes("إفريقيا") || n.includes("caf")) return "caf-cl";
    return "ucl";
  }
  if (n.includes("الكونفدرالية") || n.includes("confederation")) return "caf-cc";
  if (n.includes("الدوري الأوروبي") || n.includes("europa league")) return "uel";
  if (n.includes("المؤتمر") || n.includes("conference")) return "uecl";
  if (n.includes("التركي") || n.includes("super lig") || n.includes("süper lig")) return "turkey";
  if (n.includes("الهولندي") || n.includes("eredivisie")) return "eredivisie";
  if (n.includes("البرتغالي") || n.includes("primeira")) return "portugal";
  if (n.includes("الأمريكي") || n.includes("mls")) return "mls";
  if (n.includes("المغربي") || n.includes("المغربية") || n.includes("botola")) return "morocco";
  if (n.includes("البرازيلي") || n.includes("brasileir")) return "brazil";
  if (n.includes("الأرجنتيني") || n.includes("argentina")) return "argentina";
  if (n.includes("أمم أفريقيا") || n.includes("afcon")) return "afcon";
  if (n.includes("كأس العالم") || n.includes("world cup")) return "world-cup";
  return null;
}

const PROXY_IMAGE_HOSTS = [
  "wikimedia.org",
  "goal-api.com",
  "sofascore",
  "football-data.org",
  "api-sports.io",
  "espncdn.com",
  "premierleague.com",
  "fotmob.com",
];

/**
 * Normalizes any club crest / league logo / player portrait URL for Android & iOS React Native <Image>:
 * - Converts relative `/verified-media/...` paths to absolute URLs on `getServerOrigin()`.
 * - Rejects raw `.svg` URLs (which Android React Native <Image> cannot render).
 * - Routes external sports CDNs through `/api/img-proxy?url=...` to prevent Android 403/hotlink blocks.
 */
export function resolveMobileImageUri(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const origin = getServerOrigin();
  if (trimmed.includes("/api/img-proxy")) return trimmed;
  const abs = trimmed.startsWith("/") ? `${origin}${trimmed}` : trimmed;
  if (!/^https?:\/\//i.test(abs)) return null;
  if (/\.svg(\?|$)/i.test(abs)) return null;
  const lower = abs.toLowerCase();
  if (PROXY_IMAGE_HOSTS.some((h) => lower.includes(h))) {
    return `${origin}/api/img-proxy?url=${encodeURIComponent(abs)}`;
  }
  return abs;
}

// ───────────── Auth & Profile (Shared MongoDB Backend) ─────────────
export const mobileAuthApi = {
  login: (email: string, password: string) =>
    backendRequest<{ user: MobileUser; token: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (name: string, email: string, password: string) =>
    backendRequest<{ user: MobileUser; token: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    }),
  getMe: () => backendRequest<MobileUser>("/auth/me"),
  logout: () => backendRequest<null>("/auth/logout", { method: "POST" }).catch(() => null),
  getProfile: () => backendRequest<MobileUser>("/users/profile"),
  toggleBookmark: (articleId: string) =>
    backendRequest<{ bookmarks: string[]; isBookmarked: boolean }>(`/users/bookmarks/${encodeURIComponent(articleId)}`, {
      method: "POST",
    }),
};

// ───────────── Live Unified Matches (GOAL + BSD + Football-Data + ESPN) ─────────────
export const mobileMatchesApi = {
  getUnified: (params: { date?: string; league?: string; status?: "all" | "live" | "finished" | "upcoming" }) => {
    const q = new URLSearchParams();
    if (params.date) q.set("date", params.date);
    if (params.league) q.set("league", params.league);
    if (params.status) q.set("status", params.status);
    return rawFetch<MatchesApiResponse>(`/api/matches?${q.toString()}`);
  },
  getGoalDetail: (goalMatchId: string) => {
    const cleanId = goalMatchId.replace(/^goal-/, "");
    return rawFetch<{ state: string; data: any[]; source?: string }>(`/api/football/goal-fixture?id=${encodeURIComponent(cleanId)}`);
  },
  getBsdDetail: (bsdId: string) => {
    const cleanId = bsdId.replace(/^bsd-/, "");
    return rawFetch<{ state: string; data: any }>(`/api/football/bsd/event?id=${encodeURIComponent(cleanId)}`);
  },
};

// ───────────── World Players Hub (6,500+ Active Stars + 2,000 Encyclopedia) ─────────────
export const mobilePlayersApi = {
  getCatalog: (params: {
    mode?: "leagues" | "global";
    league?: string;
    position?: string;
    q?: string;
    sort?: string;
    onlyStats?: boolean;
    onlyPhoto?: boolean;
    page?: number;
    limit?: number;
  }) => {
    const q = new URLSearchParams();
    q.set("mode", params.mode || "leagues");
    if (params.league) q.set("league", params.league);
    if (params.position) q.set("position", params.position);
    if (params.q) q.set("q", params.q);
    if (params.sort) q.set("sort", params.sort);
    if (params.onlyStats) q.set("onlyStats", "1");
    if (params.onlyPhoto) q.set("onlyPhoto", "1");
    q.set("page", String(params.page ?? 0));
    q.set("limit", String(params.limit ?? 30));
    return rawFetch<PlayersCatalogResponse>(`/api/players/catalog?${q.toString()}`);
  },
  getWikiSeasons: (id: string, article?: string) => {
    const q = new URLSearchParams({ id });
    if (article) q.set("article", article);
    return rawFetch<{ state: string; data: any[] }>(`/api/football/wiki-seasons?${q.toString()}`);
  },
  getPlayerDetails: (name: string, club?: string) =>
    rawFetch<any>(
      `/api/player-details?name=${encodeURIComponent(name)}${club ? `&club=${encodeURIComponent(club)}` : ""}`
    ),
};

// ───────────── FPL Fantasy Pools + Live GOAL Points + Per-GW Board + MongoDB Draft Sync ─────────────
export type FantasyGameweekSummary = {
  gw: number;
  label: string;
  status: "finished" | "live" | "upcoming";
  from: string | null;
  to: string | null;
  fixturesCount: number;
};

export const FANTASY_LEAGUE_LOGOS: Record<string, string> = {
  pl: "https://crests.football-data.org/PL.png",
  laliga: "https://crests.football-data.org/PD.png",
  "serie-a": "https://crests.football-data.org/SA.png",
  bl1: "https://crests.football-data.org/BL1.png",
  ligue1: "https://crests.football-data.org/FL1.png",
  ucl: "https://crests.football-data.org/CL.png",
  eredivisie: "https://crests.football-data.org/DED.png",
  portugal: "https://crests.football-data.org/PPL.png",
  egypt: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/Egyptian_Premier_League_logo_2026.svg/330px-Egyptian_Premier_League_logo_2026.svg.png",
  saudi: "https://thumb.wikimedia.org/wikipedia/en/thumb/7/75/Roshn_Saudi_League_Logo.svg/330px-Roshn_Saudi_League_Logo.svg.png",
  turkey: "https://thumb.wikimedia.org/wikipedia/en/thumb/0/0f/Turkish_S%C3%BCper_Lig_logo_%282024%29.svg/330px-Turkish_S%C3%BCper_Lig_logo_%282024%29.svg.png",
  mls: "https://thumb.wikimedia.org/wikipedia/en/thumb/c/c7/Major_League_Soccer_logo.svg/330px-Major_League_Soccer_logo.svg.png",
  belgium: "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Jupiler_Pro_League_logo.svg/330px-Jupiler_Pro_League_logo.svg.png",
  "caf-cl": "https://upload.wikimedia.org/wikipedia/en/d/d5/CAF_Champions_League.png",
  "caf-cc": "https://upload.wikimedia.org/wikipedia/en/5/50/CAF-Confederation-Cup.png",
};

export type FantasyTopSquadPlayer = {
  id: string;
  name: string;
  clubName: string;
  clubId: string;
  position: Position;
  photo?: string | null;
  clubLogo?: string | null;
  priceTenths: number;
  gwPoints: number;
  isCaptain: boolean;
  goals: number;
  assists: number;
  minutes: number;
};

export type FantasyHighestSquad = {
  managerName: string;
  managerHandle?: string;
  isDreamTeam: boolean;
  points: number;
  formation: string;
  captainId: string | null;
  starters: FantasyTopSquadPlayer[];
  bench: FantasyTopSquadPlayer[];
};

export type FantasyGameweekBoard = {
  competitionId: string;
  competitionName: string;
  leagueLogo?: string | null;
  season: string;
  selectedGw: number;
  latestPlayedGw: number;
  nextUpcomingGw: number;
  gameweeks: FantasyGameweekSummary[];
  status: "finished" | "live" | "upcoming";
  averagePoints: number;
  highestPoints: number;
  activeManagers: number;
  highestSquad: FantasyHighestSquad | null;
  players: Record<
    string,
    {
      points: number | null;
      minutes: number;
      matches: number;
      goals: number;
      assists: number;
      cleanSheets?: number;
      saves?: number;
      yellow?: number;
      red?: number;
      conceded?: number;
    }
  >;
  seasonTotals: Record<string, number>;
  fixtures: Array<{
    fixtureId: string;
    date: string;
    home: string;
    away: string;
    homeScore: number | null;
    awayScore: number | null;
  }>;
  managerScores: Array<{
    userId: string;
    managerName: string;
    gwPoints: number;
    seasonPoints: number;
    transfersCount: number;
  }>;
};

export const mobileFantasyApi = {
  getMyLeagues: (userKey: string) =>
    rawFetch<{ leagues: string[]; maxLeagues: number; updatedAt: string | null }>(
      `/api/fantasy/my-leagues?user=${encodeURIComponent(userKey)}`
    ),
  saveMyLeagues: (userKey: string, leagues: string[]) =>
    rawFetch<{ ok: boolean; leagues: string[]; maxLeagues: number }>("/api/fantasy/my-leagues", {
      method: "PUT",
      body: JSON.stringify({ user: userKey, leagues }),
    }),
  getGameweekBoard: (competitionId: string, gw = "current") =>
    rawFetch<FantasyGameweekBoard>(
      `/api/fantasy/gameweek?competition=${encodeURIComponent(competitionId)}&gw=${encodeURIComponent(gw)}`
    ),
  getPlayerPhoto: (name: string, id?: string, club?: string) => {
    const qs = new URLSearchParams({ name, v: "3" });
    if (id) qs.set("id", id);
    if (club) qs.set("club", club);
    return rawFetch<{ photo: string | null }>(`/api/player-photo?${qs.toString()}`);
  },
  getPlayerPhotosBatch: (
    input: Array<string | { key?: string; id?: string; name: string; club?: string }>
  ) => {
    const isStrings = input.every((x) => typeof x === "string");
    return rawFetch<{ photos: Record<string, string | null> }>("/api/player-photo", {
      method: "POST",
      body: JSON.stringify(isStrings ? { names: input } : { items: input }),
    });
  },
  getPool: (competitionId: string) =>
    rawFetch<FantasyPoolResponse>(`/api/fantasy/pool?competition=${encodeURIComponent(competitionId)}`),
  getGoalPoints: (competitionId: string) =>
    rawFetch<GoalPointsResponse>(`/api/goal-points?competition=${encodeURIComponent(competitionId)}`),
  getDraft: (competitionId: string, season: string) =>
    backendRequest<any>(`/fantasy/drafts/${encodeURIComponent(competitionId)}?season=${encodeURIComponent(season)}`),
  saveDraft: (
    competitionId: string,
    payload: {
      season: string;
      playerIds: string[];
      starterIds: string[];
      benchOrder?: string[];
      captainId: string | null;
      viceCaptainId: string | null;
      baselineIds?: string[] | null;
    }
  ) =>
    backendRequest<any>(`/fantasy/drafts/${encodeURIComponent(competitionId)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};

// ───────────── World Leagues Live Standings, Scorers & Matches (Unified GOAL + Football-Data + ESPN) ─────────────
export type LiveLeagueResponse = {
  id: string;
  nameAr: string;
  english: string;
  region: string;
  season: string;
  leagueLogo: string | null;
  sources: string[];
  updatedAt: string;
  leader: { id: string; name: string; logo: string | null; points: number; played: number; rank: number } | null;
  stages: Array<{
    key: string;
    label: string;
    rows: Array<{
      id: string;
      rank: number;
      name: string;
      logo: string | null;
      played: number;
      won: number;
      drawn: number;
      lost: number;
      goalsFor: number;
      goalsAgainst: number;
      diff: number;
      points: number;
    }>;
  }>;
  table: Array<{
    id: string;
    rank: number;
    name: string;
    logo: string | null;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    goalsFor: number;
    goalsAgainst: number;
    diff: number;
    points: number;
  }>;
  scorers: Array<{
    rank: number;
    playerId: string;
    name: string;
    team: string;
    teamLogo: string | null;
    goals: number;
    assists: number | null;
    penalties: number | null;
    matches: number | null;
  }>;
  matches: {
    live: Array<{
      id: string;
      kickoff: string;
      state: string;
      clockLabel: string | null;
      round: string | null;
      homeName: string;
      homeLogo: string | null;
      homeScore: number | null;
      awayName: string;
      awayLogo: string | null;
      awayScore: number | null;
    }>;
    upcoming: Array<{
      id: string;
      kickoff: string;
      state: string;
      clockLabel: string | null;
      round: string | null;
      homeName: string;
      homeLogo: string | null;
      homeScore: number | null;
      awayName: string;
      awayLogo: string | null;
      awayScore: number | null;
    }>;
    finished: Array<{
      id: string;
      kickoff: string;
      state: string;
      clockLabel: string | null;
      round: string | null;
      homeName: string;
      homeLogo: string | null;
      homeScore: number | null;
      awayName: string;
      awayLogo: string | null;
      awayScore: number | null;
    }>;
  };
  clubs: Array<{ id: string; name: string; logo: string | null; rank: number | null; points: number | null; played: number | null }>;
};

export const mobileLeaguesApi = {
  getEspnLeague: (id: string) => rawFetch<EspnLeagueResponse>(`/api/espn-league?id=${encodeURIComponent(id)}`),
  getLiveLeague: (id: string, refresh = false) =>
    rawFetch<LiveLeagueResponse>(`/api/league-live?id=${encodeURIComponent(id)}${refresh ? "&refresh=1" : ""}`),
};

export type UnifiedSearchType = "all" | "player" | "club" | "league" | "match" | "news";

export type UnifiedSearchItem = {
  id: string;
  type: Exclude<UnifiedSearchType, "all">;
  title: string;
  englishTitle?: string | null;
  subtitle: string;
  meta?: string | null;
  image?: string | null;
  href: string;
  external?: boolean;
  leagueId?: string;
  leagueName?: string;
  clubName?: string;
  position?: string;
  homeName?: string;
  awayName?: string;
  homeScore?: number | null;
  awayScore?: number | null;
  matchState?: "live" | "finished" | "upcoming" | "unknown";
  publisher?: string;
  publishedAt?: string;
  summary?: string;
};

export type UnifiedSearchResponse = {
  query: string;
  type: UnifiedSearchType;
  counts: Record<UnifiedSearchType, number>;
  items: UnifiedSearchItem[];
  trending: string[];
};

export const mobileSearchApi = {
  unified: (q: string, type: UnifiedSearchType = "all", limit = 40) =>
    rawFetch<UnifiedSearchResponse>(
      `/api/unified-search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}&limit=${limit}`
    ),
};

// ───────────── Live Sports News, Notifications & Search ─────────────
export const mobileContentApi = {
  getLiveNews: async (limit = 20): Promise<LiveNewsItem[]> => {
    try {
      const feed = await rawFetch<{ state: string; data: any[] }>(`/api/football/sports-news?limit=${limit}`);
      if (feed?.state === "ready" && Array.isArray(feed.data) && feed.data.length > 0) {
        return feed.data.map((n: any, idx: number) => ({
          id: String(n.id || n.link || `live-${idx}`),
          title: String(n.title || ""),
          summary: n.summary || n.description || "",
          category: n.category || "أخبار عالمية",
          source: n.source || "FootballVerse News",
          author: n.source || "فريق التحرير",
          time: n.publishedAt
            ? new Date(n.publishedAt).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
            : "الآن",
          url: n.link || n.url,
          image: n.image || null,
          body: [n.summary || n.description || n.title || ""],
          readMinutes: 2,
        }));
      }
    } catch {}

    try {
      const list = await backendRequest<any[]>(`/news?limit=${limit}`);
      if (Array.isArray(list)) {
        return list.map((a: any) => ({
          id: String(a.id || a._id),
          title: String(a.title || ""),
          summary: a.summary || "",
          category: a.category || "أخبار",
          source: a.source || "FootballVerse",
          author: a.author || "فريق التحرير",
          time: a.time || "حديثاً",
          image: a.image || null,
          body: Array.isArray(a.body) ? a.body : [a.summary || a.body || ""],
          readMinutes: a.readMinutes || 3,
        }));
      }
    } catch {}
    return [];
  },
  getNotifications: () => backendRequest<ServerNotification[]>("/notifications"),
  markNotificationRead: (id: string) =>
    backendRequest<any>(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () => backendRequest<any>("/notifications/mark-all-read", { method: "POST" }),
  checkHealth: () => rawFetch<{ status: string; service: string; database?: string }>("/api/health"),
};

// ───────────── Unified Admin & Live API Health Monitor ─────────────
export const mobileAdminApi = {
  getApiHealth: (refresh = false) =>
    backendRequest<ApiHealthSnapshot>(`/admin/api-health${refresh ? "?refresh=1" : ""}`),
  getStats: () =>
    backendRequest<{ totalUsers: number; activeMatches: number; totalNews: number; totalRevenue: number }>("/admin/stats"),
  getUsers: (search?: string) => {
    const q = new URLSearchParams({ limit: "40" });
    if (search?.trim()) q.set("search", search.trim());
    return backendRequest<any[]>(`/admin/users?${q.toString()}`);
  },
  updateUserStatus: (id: string, body: { banned?: boolean; role?: string; plan?: string }) =>
    backendRequest<any>(`/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  getNews: () => backendRequest<any[]>("/news?limit=30"),
  createNews: (body: { title: string; summary: string; category?: string }) =>
    backendRequest<any>("/news", {
      method: "POST",
      body: JSON.stringify({ ...body, body: body.summary }),
    }),
  deleteNews: (id: string) =>
    backendRequest<null>(`/news/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getLogs: () => backendRequest<any[]>("/admin/logs"),
  getSiteSettings: () =>
    backendRequest<{
      fantasyEnabled: boolean;
      fantasyComingSoonTitle: string;
      fantasyComingSoonMessage: string;
      updatedAt: string;
    }>("/site-settings"),
  updateSiteSettings: (body: {
    fantasyEnabled?: boolean;
    fantasyComingSoonTitle?: string;
    fantasyComingSoonMessage?: string;
  }) =>
    backendRequest<{
      fantasyEnabled: boolean;
      fantasyComingSoonTitle: string;
      fantasyComingSoonMessage: string;
      updatedAt: string;
    }>("/site-settings", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
};
