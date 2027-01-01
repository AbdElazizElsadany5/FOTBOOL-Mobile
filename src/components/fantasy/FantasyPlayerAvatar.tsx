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

// Shared in-memory portrait cache + lightweight pub/sub so batch hydration updates all visible avatars in 1 render!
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

/** Hydrates up to 30 player portraits in ONE single parallel server round-trip (~400ms total!). */
export async function prefetchFantasyPhotos(names: string[]): Promise<void> {
  const missing = [
    ...new Set(
      names
        .map((n) => n.trim())
        .filter((n) => n.length >= 2 && !photoMemoryCache.has(normKey(n)))
    ),
  ].slice(0, 30);

  if (missing.length === 0) return;

  try {
    const res = await mobileFantasyApi.getPlayerPhotosBatch(missing);
    const map = res?.photos || {};
    let changed = false;
    for (const rawName of missing) {
      const resolved = resolveMobileImageUri(map[rawName] || null);
      photoMemoryCache.set(normKey(rawName), resolved);
      if (resolved) changed = true;
    }
    if (changed) notifyListeners();
  } catch {
    // non-fatal; individual fallback still works
  }
}

function fetchSinglePhoto(name: string): Promise<string | null> {
  const key = normKey(name);
  if (!key) return Promise.resolve(null);
  if (photoMemoryCache.has(key)) return Promise.resolve(photoMemoryCache.get(key) ?? null);
  const existing = singleInFlight.get(key);
  if (existing) return existing;

  const p = mobileFantasyApi
    .getPlayerPhoto(name)
    .then((res) => {
      const uri = resolveMobileImageUri(res?.photo || null);
      photoMemoryCache.set(key, uri);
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

/** Broadcast-quality Circular Player Portrait Avatar (FPL Studio PNG -> Batch/Cache Wiki -> Club Crest -> Jersey). */
export const FantasyPlayerAvatar = React.memo(function FantasyPlayerAvatar({
  name,
  photo,
  clubLogo,
  position,
  size = 44,
  ringColor,
}: {
  name: string;
  photo?: string | null;
  clubLogo?: string | null;
  position: Position;
  size?: number;
  ringColor?: string;
}) {
  const directUri = resolveMobileImageUri(photo || null);
  const crestUri = resolveMobileImageUri(clubLogo || null);
  const key = normKey(name);

  const [tick, setTick] = useState(0);
  const [failedDirect, setFailedDirect] = useState(false);
  const [failedCrest, setFailedCrest] = useState(false);

  // Subscribe to batch photo completions
  useEffect(() => {
    if (directUri || photoMemoryCache.has(key)) return;
    const onUpdate = () => setTick((t) => t + 1);
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, [directUri, key]);

  // Individual fallback lookup only if not already in directUri or memory cache after brief delay
  useEffect(() => {
    setFailedDirect(false);
    setFailedCrest(false);
    if (directUri || !key || photoMemoryCache.has(key)) return;

    let active = true;
    const timer = setTimeout(() => {
      if (!active || photoMemoryCache.has(key)) return;
      void fetchSinglePhoto(name).then((found) => {
        if (active && found) setTick((t) => t + 1);
      });
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [name, directUri, key]);

  const cachedUri = photoMemoryCache.get(key) ?? null;
  const portraitUri = !failedDirect ? directUri || cachedUri : null;
  const showCrest = !portraitUri && Boolean(crestUri) && !failedCrest;
  const border = ringColor || POS_COLOR[position];

  // Keep reference to tick so React re-reads cache when notified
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
