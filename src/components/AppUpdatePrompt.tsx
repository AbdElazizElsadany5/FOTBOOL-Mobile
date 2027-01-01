import React, { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Modal, Pressable, Text, View } from "react-native";
import Constants from "expo-constants";
import { Ionicons } from "@expo/vector-icons";
import { getServerOrigin } from "@/services/api";
import { colors, fonts } from "@/theme/tokens";

type RemoteRelease = {
  apkVersion: string;
  apkDownloadUrl: string;
  apkReleaseNotes?: string;
  apkForceUpdate?: boolean;
};

function compareSemver(a: string, b: string): number {
  const pa = String(a || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

/**
 * Checks /api/site-settings on launch and whenever the app resumes.
 * If Admin published a newer apkVersion, prompts the user to download & install it directly.
 */
export default function AppUpdatePrompt() {
  const currentVersion = Constants.expoConfig?.version || "0.2.0";
  const [release, setRelease] = useState<RemoteRelease | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  const checkForUpdate = useCallback(async () => {
    try {
      const res = await fetch(`${getServerOrigin()}/api/site-settings`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return;
      const json = await res.json();
      const d = json?.data;
      if (!d?.apkVersion || !d?.apkDownloadUrl) return;
      if (compareSemver(d.apkVersion, currentVersion) > 0) {
        setRelease({
          apkVersion: d.apkVersion,
          apkDownloadUrl: d.apkDownloadUrl,
          apkReleaseNotes: d.apkReleaseNotes,
          apkForceUpdate: Boolean(d.apkForceUpdate),
        });
      } else {
        setRelease(null);
      }
    } catch {}
  }, [currentVersion]);

  useEffect(() => {
    void checkForUpdate();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void checkForUpdate();
    });
    return () => sub.remove();
  }, [checkForUpdate]);

  const visible = Boolean(release && (release.apkForceUpdate || dismissedVersion !== release.apkVersion));
  if (!visible || !release) return null;

  const handleUpdatePress = () => {
    void Linking.openURL(release.apkDownloadUrl).catch(() => {});
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => !release.apkForceUpdate && setDismissedVersion(release.apkVersion)}>
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0, 0, 0, 0.78)",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 360,
            backgroundColor: colors.modalBg,
            borderRadius: 24,
            borderWidth: 1.5,
            borderColor: colors.glassBorder,
            padding: 24,
            alignItems: "center",
            gap: 12,
          }}
        >
          <View
            style={{
              width: 62,
              height: 62,
              borderRadius: 31,
              backgroundColor: "rgba(57, 255, 136, 0.14)",
              borderWidth: 1,
              borderColor: "rgba(57, 255, 136, 0.4)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="cloud-download" size={30} color={colors.neon} />
          </View>

          <Text style={{ color: colors.ink, fontFamily: fonts.extra, fontSize: 20, textAlign: "center" }}>
            تحديث جديد متاح!
          </Text>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              backgroundColor: "rgba(57,255,136,0.08)",
              paddingHorizontal: 14,
              paddingVertical: 5,
              borderRadius: 999,
            }}
          >
            <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 12 }}>v{currentVersion}</Text>
            <Ionicons name="arrow-forward" size={14} color={colors.neon} />
            <Text style={{ color: colors.neon, fontFamily: fonts.extra, fontSize: 13 }}>v{release.apkVersion}</Text>
          </View>

          <Text style={{ color: colors.inkSoft, fontFamily: fonts.regular, fontSize: 13, lineHeight: 21, textAlign: "center" }}>
            {release.apkReleaseNotes || "يتوفر إصدار أحدث من FootballVerse بتحسينات مهمة في الأداء والإشعارات."}
          </Text>

          <Pressable
            onPress={handleUpdatePress}
            style={{
              width: "100%",
              height: 48,
              borderRadius: 14,
              backgroundColor: colors.neon,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 8,
              marginTop: 6,
            }}
          >
            <Ionicons name="download" size={20} color={colors.onAccent} />
            <Text style={{ color: colors.onAccent, fontFamily: fonts.extra, fontSize: 15 }}>تحديث الآن</Text>
          </Pressable>

          {!release.apkForceUpdate && (
            <Pressable
              onPress={() => setDismissedVersion(release.apkVersion)}
              style={{ paddingVertical: 8, paddingHorizontal: 18 }}
            >
              <Text style={{ color: colors.muted, fontFamily: fonts.bold, fontSize: 13 }}>لاحقاً</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}
