import React, { useEffect, useRef, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppStore } from "@/store/useAppStore";
import { mobileContentApi, type ServerNotification } from "@/services/api";
import { colors, fonts } from "@/theme/tokens";
import { showLocalSystemNotification } from "@/services/backgroundAlerts";

/**
 * Lightweight real-time notification watcher & in-app alert banner.
 * Polls the unified server every 25s while the app is foregrounded and surfaces
 * new unread alerts (goals, news, system & Admin SOC security threats!).
 */
export default function LiveNotificationBanner({ onOpenNotifications }: { onOpenNotifications?: () => void }) {
  const token = useAppStore((s) => s.token);
  const [alert, setAlert] = useState<ServerNotification | null>(null);
  const seenIdsRef = useRef<Set<string> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    seenIdsRef.current = null;
    if (!token) {
      setAlert(null);
      return;
    }

    let active = true;
    const poll = async () => {
      if (AppState.currentState !== "active") return;
      try {
        const list = await mobileContentApi.getNotifications();
        if (!active || !Array.isArray(list)) return;

        const unread = list.filter((n) => n.unread);
        if (seenIdsRef.current === null) {
          seenIdsRef.current = new Set(unread.map((n) => n.id));
          return;
        }

        const fresh = unread.find((n) => !seenIdsRef.current!.has(n.id));
        for (const n of unread) seenIdsRef.current.add(n.id);

        if (fresh) {
          setAlert(fresh);
          const isSec = /أمني|soc|حظر|اختراق|🚨/i.test(`${fresh.title} ${fresh.body}`);
          void showLocalSystemNotification(fresh.title, fresh.body, {
            channelId: isSec ? "footballverse_security" : "footballverse_alerts",
          });
          if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
          hideTimerRef.current = setTimeout(() => {
            if (active) setAlert(null);
          }, 5500);
        }
      } catch {}
    };

    void poll();
    const interval = setInterval(() => void poll(), 25_000);
    return () => {
      active = false;
      clearInterval(interval);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [token]);

  if (!alert) return null;
  const isSecurity = /أمني|soc|حظر|اختراق|🚨/i.test(`${alert.title} ${alert.body}`);

  return (
    <Pressable
      onPress={() => {
        setAlert(null);
        onOpenNotifications?.();
      }}
      style={{
        position: "absolute",
        top: 52,
        left: 14,
        right: 14,
        zIndex: 999,
        borderRadius: 16,
        padding: 13,
        flexDirection: "row-reverse",
        alignItems: "center",
        gap: 10,
        backgroundColor: isSecurity
          ? colors.isLight
            ? "#FEF2F2"
            : "rgba(38, 12, 14, 0.96)"
          : colors.isLight
            ? "#FFFFFF"
            : "rgba(10, 22, 15, 0.96)",
        borderWidth: 1.5,
        borderColor: isSecurity ? "rgba(220, 38, 38, 0.55)" : colors.glassBorder,
        shadowColor: "#000",
        shadowOpacity: colors.isLight ? 0.16 : 0.45,
        shadowRadius: 12,
        elevation: 10,
      }}
    >
      <Ionicons
        name={isSecurity ? "shield-half" : "notifications"}
        size={22}
        color={isSecurity ? colors.danger : colors.neon}
      />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 13, textAlign: "right" }}>
          {alert.title}
        </Text>
        <Text numberOfLines={2} style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 11.5, textAlign: "right" }}>
          {alert.body}
        </Text>
      </View>
      <Pressable onPress={() => setAlert(null)} hitSlop={10}>
        <Ionicons name="close" size={18} color={colors.muted} />
      </Pressable>
    </Pressable>
  );
}
