import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  mobileAuthApi,
  setApiAuthToken,
  setCustomServerOrigin,
  getServerOrigin,
  type MobileUser,
} from "@/services/api";
import { applyThemePalette, type ThemeMode } from "@/theme/tokens";

type Phase = "splash" | "onboarding" | "auth" | "main";

const SESSION_KEY = "@footballverse_session_v1";
const THEME_KEY = "@fotbool_theme_mode_v1";

type PersistedSession = {
  token: string | null;
  user: MobileUser | null;
  isGuest: boolean;
  bookmarks: string[];
  hasOnboarded: boolean;
};

async function saveSession(data: PersistedSession) {
  try {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(data));
  } catch {}
}

type AppState = {
  phase: Phase;
  themeMode: ThemeMode;
  user: MobileUser | null;
  token: string | null;
  isGuest: boolean;
  hasOnboarded: boolean;
  hydrated: boolean;
  serverOrigin: string;
  bookmarks: string[];
  hydrateSession: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  finishSplash: () => void;
  finishOnboarding: () => void;
  loginWithApi: (email: string, password: string) => Promise<void>;
  registerWithApi: (name: string, email: string, password: string) => Promise<void>;
  continueAsGuest: () => void;
  signIn: () => void;
  signOut: () => void;
  refreshProfile: () => Promise<void>;
  toggleBookmark: (id: string) => void;
  updateServerOrigin: (url: string | null) => void;
};

function normalizeUser(raw: any): MobileUser {
  return {
    id: String(raw?._id || raw?.id || ""),
    name: String(raw?.name || "مشجع كورة"),
    email: String(raw?.email || ""),
    handle: String(raw?.handle || "@footballverse"),
    role: raw?.role || "user",
    plan: raw?.plan || "free",
    level: Number(raw?.level || 1),
    xp: Number(raw?.xp || 100),
    xpNext: Number(raw?.xpNext || 500),
    followers: Number(raw?.followers || 0),
    following: Number(raw?.following || 0),
    badges: Array.isArray(raw?.badges) && raw.badges.length ? raw.badges : ["⚽"],
    favoriteTeamId: raw?.favoriteTeamId || "ahly",
    favoritePlayerId: raw?.favoritePlayerId || "salah",
    bookmarks: Array.isArray(raw?.bookmarks) ? raw.bookmarks : [],
  };
}

/**
 * Unified FootballVerse Mobile Store with permanent AsyncStorage persistence.
 * Users stay logged in even after swiping/closing the app from recents or restarting the phone!
 */
export const useAppStore = create<AppState>((set, get) => ({
  phase: "splash",
  themeMode: "dark",
  user: null,
  token: null,
  isGuest: false,
  hasOnboarded: false,
  hydrated: false,
  serverOrigin: getServerOrigin(),
  bookmarks: [],

  setThemeMode: (mode) => {
    const clean: ThemeMode = mode === "light" ? "light" : "dark";
    applyThemePalette(clean);
    set({ themeMode: clean });
    void AsyncStorage.setItem(THEME_KEY, clean).catch(() => {});
  },

  toggleThemeMode: () => {
    const next: ThemeMode = get().themeMode === "light" ? "dark" : "light";
    applyThemePalette(next);
    set({ themeMode: next });
    void AsyncStorage.setItem(THEME_KEY, next).catch(() => {});
  },

  hydrateSession: async () => {
    try {
      const savedTheme = await AsyncStorage.getItem(THEME_KEY).catch(() => null);
      const initialTheme: ThemeMode = savedTheme === "light" ? "light" : "dark";
      applyThemePalette(initialTheme);
      set({ themeMode: initialTheme });

      const raw = await AsyncStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedSession>;
        const token = typeof parsed.token === "string" && parsed.token ? parsed.token : null;
        const user = parsed.user ? normalizeUser(parsed.user) : null;
        const isGuest = Boolean(parsed.isGuest);
        const hasOnboarded = Boolean(parsed.hasOnboarded || token || isGuest);
        const bookmarks = Array.isArray(parsed.bookmarks) ? parsed.bookmarks : user?.bookmarks || [];

        if (token) setApiAuthToken(token);
        set({ token, user, isGuest, hasOnboarded, bookmarks, hydrated: true });

        // Silently verify/refresh user profile from MongoDB Atlas in background
        if (token) {
          mobileAuthApi
            .getMe()
            .then((me) => {
              const fresh = normalizeUser(me);
              set({ user: fresh, bookmarks: fresh.bookmarks || bookmarks });
              void saveSession({
                token,
                user: fresh,
                isGuest: false,
                bookmarks: fresh.bookmarks || bookmarks,
                hasOnboarded: true,
              });
            })
            .catch((err: any) => {
              // Only clear session if backend explicitly rejects the token (401/403)
              const msg = String(err?.message || "");
              if (/401|403|منتهية|غير صالح|unauthorized/i.test(msg)) {
                setApiAuthToken(null);
                set({ token: null, user: null, isGuest: false, bookmarks: [] });
                void saveSession({ token: null, user: null, isGuest: false, bookmarks: [], hasOnboarded: true });
              }
            });
        }
        return;
      }
    } catch {}
    set({ hydrated: true });
  },

  finishSplash: () => {
    const { token, user, isGuest, hasOnboarded } = get();
    if (token && user) {
      set({ phase: "main" });
    } else if (isGuest) {
      set({ phase: "main" });
    } else if (hasOnboarded) {
      set({ phase: "auth" });
    } else {
      set({ phase: "onboarding" });
    }
  },

  finishOnboarding: () => {
    const s = get();
    set({ phase: "auth", hasOnboarded: true });
    void saveSession({
      token: s.token,
      user: s.user,
      isGuest: s.isGuest,
      bookmarks: s.bookmarks,
      hasOnboarded: true,
    });
  },

  loginWithApi: async (email, password) => {
    const res = await mobileAuthApi.login(email.trim().toLowerCase(), password);
    const user = normalizeUser(res.user);
    setApiAuthToken(res.token);
    const bookmarks = user.bookmarks || [];
    set({
      user,
      token: res.token,
      isGuest: false,
      hasOnboarded: true,
      bookmarks,
      phase: "main",
    });
    await saveSession({ token: res.token, user, isGuest: false, bookmarks, hasOnboarded: true });
  },

  registerWithApi: async (name, email, password) => {
    const res = await mobileAuthApi.register(name.trim(), email.trim().toLowerCase(), password);
    const user = normalizeUser(res.user);
    setApiAuthToken(res.token);
    const bookmarks = user.bookmarks || [];
    set({
      user,
      token: res.token,
      isGuest: false,
      hasOnboarded: true,
      bookmarks,
      phase: "main",
    });
    await saveSession({ token: res.token, user, isGuest: false, bookmarks, hasOnboarded: true });
  },

  continueAsGuest: () => {
    setApiAuthToken(null);
    const { bookmarks } = get();
    set({ user: null, token: null, isGuest: true, hasOnboarded: true, phase: "main" });
    void saveSession({ token: null, user: null, isGuest: true, bookmarks, hasOnboarded: true });
  },

  signIn: () => set({ phase: "main" }),

  signOut: () => {
    void mobileAuthApi.logout();
    setApiAuthToken(null);
    set({ user: null, token: null, isGuest: false, bookmarks: [], hasOnboarded: true, phase: "auth" });
    void saveSession({ token: null, user: null, isGuest: false, bookmarks: [], hasOnboarded: true });
  },

  refreshProfile: async () => {
    const { token } = get();
    if (!token) return;
    try {
      const me = await mobileAuthApi.getMe();
      const user = normalizeUser(me);
      const bookmarks = user.bookmarks || [];
      set({ user, bookmarks });
      void saveSession({ token, user, isGuest: false, bookmarks, hasOnboarded: true });
    } catch {}
  },

  toggleBookmark: (id) => {
    const { token, user, isGuest, hasOnboarded, bookmarks } = get();
    const next = bookmarks.includes(id) ? bookmarks.filter((b) => b !== id) : [...bookmarks, id];
    set({ bookmarks: next });
    void saveSession({ token, user, isGuest, bookmarks: next, hasOnboarded });
    if (token) {
      mobileAuthApi
        .toggleBookmark(id)
        .then((res) => {
          if (Array.isArray(res?.bookmarks)) {
            set({ bookmarks: res.bookmarks });
            void saveSession({ token, user, isGuest, bookmarks: res.bookmarks, hasOnboarded });
          }
        })
        .catch(() => {});
    }
  },

  updateServerOrigin: (url) => {
    setCustomServerOrigin(url);
    set({ serverOrigin: getServerOrigin() });
  },
}));
