import React, { useEffect, useState } from "react";
import { View, Text, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  FANTASY_LEAGUE_LOGOS,
  mobileFantasyApi,
  resolveMobileImageUri,
  type Position,
} from "@/services/api";

export const POS_COLOR: Record<Position, string> = {
  GK: "#F5D547",
  DEF: "#38BDF8",
  MID: "#39FF88",
  FWD: "#FB923C",
};

export type PhotoLookupItem = string | { id?: string; name: string; club?: string };

// Unified in-memory portrait cache (shared across Fantasy Pitch, Bench, Market Picker, Match Lineups, and Match Bench!)
const photoMemoryCache = new Map<string, string | null>();
const singleInFlight = new Map<string, Promise<string | null>>();
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

function normKey(name: string): string {
  return name.trim().toLowerCase();
}

export function getCachedPlayerPhoto(name: string, playerId?: string): string | null | undefined {
  if (playerId) {
    const idKey = `id:${playerId.trim()}`;
    if (photoMemoryCache.has(idKey) && photoMemoryCache.get(idKey)) return photoMemoryCache.get(idKey);
  }
  const nk = normKey(name);
  if (nk && photoMemoryCache.has(nk)) return photoMemoryCache.get(nk);
  return undefined;
}

/** Hydrates up to 60 player portraits in ONE single parallel server round-trip hitting all 10,875+ stored photos! */
export async function prefetchFantasyPhotos(rawItems: PhotoLookupItem[]): Promise<void> {
  const normalized = rawItems
    .map((item) =>
      typeof item === "string"
        ? { name: item.trim() }
        : {
            id: item.id?.trim() || undefined,
            name: item.name.trim(),
            club: item.club?.trim() || undefined,
          }
    )
    .filter((item) => item.name.length >= 2 || Boolean(item.id));

  const missing: Array<{ key: string; id?: string; name: string; club?: string }> = [];
  const seen = new Set<string>();
  for (const item of normalized) {
    const key = item.id ? `id:${item.id}` : normKey(item.name);
    if (seen.has(key)) continue;
    seen.add(key);
    if (photoMemoryCache.has(key)) continue;
    if (!item.id && photoMemoryCache.has(normKey(item.name))) continue;
    missing.push({ key, ...item });
    if (missing.length >= 60) break;
  }

  if (missing.length === 0) return;

  try {
    const res = await mobileFantasyApi.getPlayerPhotosBatch(missing);
    const map = res?.photos || {};
    let changed = false;
    for (const item of missing) {
      const raw =
        map[item.key] ??
        (item.id ? map[item.id] : undefined) ??
        (item.name ? map[item.name] : undefined) ??
        null;
      const resolved = resolveMobileImageUri(raw);
      photoMemoryCache.set(item.key, resolved);
      if (item.id && resolved) photoMemoryCache.set(`id:${item.id}`, resolved);
      if (item.name) {
        const nk = normKey(item.name);
        if (resolved || !photoMemoryCache.has(nk)) {
          photoMemoryCache.set(nk, resolved);
        }
      }
      if (resolved) changed = true;
    }
    if (changed) notifyListeners();
  } catch {
    // non-fatal; individual fallback still works
  }
}

function fetchSinglePhoto(name: string, playerId?: string, club?: string): Promise<string | null> {
  const key = playerId ? `id:${playerId.trim()}` : normKey(name);
  if (!key) return Promise.resolve(null);
  if (photoMemoryCache.has(key)) return Promise.resolve(photoMemoryCache.get(key) ?? null);
  const existing = singleInFlight.get(key);
  if (existing) return existing;

  const p = mobileFantasyApi
    .getPlayerPhoto(name, playerId, club)
    .then((res) => {
      const uri = resolveMobileImageUri(res?.photo || null);
      photoMemoryCache.set(key, uri);
      if (name && uri) photoMemoryCache.set(normKey(name), uri);
      return uri;
    })
    .catch(() => null)
    .finally(() => {
      singleInFlight.delete(key);
    });

  singleInFlight.set(key, p);
  return p;
}

/** Real Official League Logo Badge (renders crisp PNG inside white elevated badge for both Dark & Light mode). */
export const LeagueCrestBadge = React.memo(function LeagueCrestBadge({
  id,
  size = 44,
  fallbackIcon = "⚽",
}: {
  id: string;
  size?: number;
  fallbackIcon?: string;
}) {
  const [failed, setFailed] = useState(false);
  const uri = resolveMobileImageUri(FANTASY_LEAGUE_LOGOS[id] || null);

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "rgba(0,0,0,0.08)",
        alignItems: "center",
        justifyContent: "center",
        padding: Math.max(4, Math.round(size * 0.11)),
        overflow: "hidden",
        shadowColor: "#000",
        shadowOpacity: 0.16,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
      }}
    >
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={{ width: "100%", height: "100%" }}
          resizeMode="contain"
          fadeDuration={100}
          onError={() => setFailed(true)}
        />
      ) : (
        <Text style={{ fontSize: Math.round(size * 0.46) }}>{fallbackIcon}</Text>
      )}
    </View>
  );
});

/** Broadcast-quality Circular Player Portrait Avatar (Unified Storage 10,875+ -> FPL CDN -> Batch Wiki -> Club Crest -> Jersey). */
export const FantasyPlayerAvatar = React.memo(function FantasyPlayerAvatar({
  name,
  playerId,
  club,
  photo,
  clubLogo,
  position,
  size = 44,
  ringColor,
}: {
  name: string;
  playerId?: string;
  club?: string;
  photo?: string | null;
  clubLogo?: string | null;
  position: Position;
  size?: number;
  ringColor?: string;
}) {
  const directUri = resolveMobileImageUri(photo || null);
  const crestUri = resolveMobileImageUri(clubLogo || null);
  const key = playerId ? `id:${playerId.trim()}` : normKey(name);

  const [tick, setTick] = useState(0);
  const [failedDirect, setFailedDirect] = useState(false);
  const [failedCrest, setFailedCrest] = useState(false);

  // Subscribe to batch photo completions
  useEffect(() => {
    if (directUri || getCachedPlayerPhoto(name, playerId) !== undefined) return;
    const onUpdate = () => setTick((t) => t + 1);
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, [directUri, name, playerId, key]);

  // Individual fallback lookup only if not already in directUri or unified memory cache
  useEffect(() => {
    setFailedDirect(false);
    setFailedCrest(false);
    if (directUri || (!key && !name) || getCachedPlayerPhoto(name, playerId) !== undefined) return;

    let active = true;
    const timer = setTimeout(() => {
      if (!active || getCachedPlayerPhoto(name, playerId) !== undefined) return;
      void fetchSinglePhoto(name, playerId, club).then((found) => {
        if (active && found) setTick((t) => t + 1);
      });
    }, 160);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [name, playerId, club, directUri, key]);

  const cachedUri = getCachedPlayerPhoto(name, playerId) ?? null;
  const portraitUri = !failedDirect ? directUri || cachedUri : null;
  const showCrest = !portraitUri && Boolean(crestUri) && !failedCrest;
  const border = ringColor || POS_COLOR[position];

  void tick;

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        backgroundColor: showCrest ? "#FFFFFF" : "#0B1E14",
        borderWidth: 2,
        borderColor: border,
        alignItems: "center",
        justifyContent: "center",
        padding: showCrest ? Math.max(4, Math.round(size * 0.14)) : 0,
        shadowColor: "#000",
        shadowOpacity: 0.35,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        elevation: 4,
      }}
    >
      {portraitUri ? (
        <Image
          source={{ uri: portraitUri }}
          style={{ width: size, height: size }}
          resizeMode="cover"
          fadeDuration={120}
          onError={() => setFailedDirect(true)}
        />
      ) : showCrest && crestUri ? (
        <Image
          source={{ uri: crestUri }}
          style={{ width: "100%", height: "100%" }}
          resizeMode="contain"
          fadeDuration={100}
          onError={() => setFailedCrest(true)}
        />
      ) : (
        <Ionicons name="shirt" size={Math.round(size * 0.48)} color={POS_COLOR[position]} />
      )}
    </View>
  );
});
