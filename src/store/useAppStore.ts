import { create } from "zustand";
import {
  mobileAuthApi,
  setApiAuthToken,
  setCustomServerOrigin,
  getServerOrigin,
  type MobileUser,
} from "@/services/api";

type Phase = "splash" | "onboarding" | "auth" | "main";

type AppState = {
  phase: Phase;
  user: MobileUser | null;
  token: string | null;
  isGuest: boolean;
  serverOrigin: string;
  bookmarks: string[];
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
 * Unified FootballVerse Mobile Store connected to the exact same JWT/MongoDB server as Web.
 */
export const useAppStore = create<AppState>((set, get) => ({
  phase: "splash",
  user: null,
  token: null,
  isGuest: false,
  serverOrigin: getServerOrigin(),
  bookmarks: [],

  finishSplash: () => set({ phase: "onboarding" }),
  finishOnboarding: () => set({ phase: "auth" }),

  loginWithApi: async (email, password) => {
    const res = await mobileAuthApi.login(email.trim().toLowerCase(), password);
    const user = normalizeUser(res.user);
    setApiAuthToken(res.token);
    set({
      user,
      token: res.token,
      isGuest: false,
      bookmarks: user.bookmarks || [],
      phase: "main",
    });
  },

  registerWithApi: async (name, email, password) => {
    const res = await mobileAuthApi.register(name.trim(), email.trim().toLowerCase(), password);
    const user = normalizeUser(res.user);
    setApiAuthToken(res.token);
    set({
      user,
      token: res.token,
      isGuest: false,
      bookmarks: user.bookmarks || [],
      phase: "main",
    });
  },

  continueAsGuest: () => {
    setApiAuthToken(null);
    set({ user: null, token: null, isGuest: true, phase: "main" });
  },

  signIn: () => set({ phase: "main" }),

  signOut: () => {
    void mobileAuthApi.logout();
    setApiAuthToken(null);
    set({ user: null, token: null, isGuest: false, bookmarks: [], phase: "auth" });
  },

  refreshProfile: async () => {
    const { token } = get();
    if (!token) return;
    try {
      const me = await mobileAuthApi.getMe();
      const user = normalizeUser(me);
      set({ user, bookmarks: user.bookmarks || [] });
    } catch {}
  },

  toggleBookmark: (id) => {
    const { token, bookmarks } = get();
    const next = bookmarks.includes(id) ? bookmarks.filter((b) => b !== id) : [...bookmarks, id];
    set({ bookmarks: next });
    if (token) {
      mobileAuthApi
        .toggleBookmark(id)
        .then((res) => {
          if (Array.isArray(res?.bookmarks)) set({ bookmarks: res.bookmarks });
        })
        .catch(() => {});
    }
  },

  updateServerOrigin: (url) => {
    setCustomServerOrigin(url);
    set({ serverOrigin: getServerOrigin() });
  },
}));
