import { Alert, Platform } from "react-native";
import * as Updates from "expo-updates";

let checking = false;

/**
 * Checks Expo EAS Update (OTA) for lightweight ~1-2 MB JavaScript/UI updates
 * so users receive fixes & new screens in seconds WITHOUT downloading a 100 MB APK!
 */
export async function checkAndApplyOtaUpdate(interactive = false): Promise<boolean> {
  if (Platform.OS === "web" || (typeof __DEV__ !== "undefined" && __DEV__)) {
    if (interactive) {
      Alert.alert("وضع التطوير", "التحديثات السريعة (OTA) تعمل في نسخة الـ APK المنشورة فقط.");
    }
    return false;
  }
  if (!Updates.isEnabled) {
    if (interactive) {
      Alert.alert("التحديثات السريعة", "غير مفعّلة في هذه النسخة.");
    }
    return false;
  }
  if (checking) return false;
  checking = true;

  try {
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) {
      if (interactive) {
        Alert.alert("التطبيق محدّث ✓", "لا يوجد تحديث سريع (OTA) جديد حالياً.");
      }
      return false;
    }

    const fetched = await Updates.fetchUpdateAsync();
    if (!fetched.isNew) return false;

    Alert.alert(
      "تحديث سريع جاهز 🚀",
      "تم تحميل تحديث خفيف للتطبيق في الخلفية. أعد التشغيل الآن لتطبيقه فوراً.",
      [
        { text: "لاحقاً", style: "cancel" },
        {
          text: "تحديث وإعادة تشغيل",
          onPress: () => {
            void Updates.reloadAsync().catch(() => {});
          },
        },
      ]
    );
    return true;
  } catch {
    if (interactive) {
      Alert.alert("تعذر التحقق", "تأكد من الاتصال بالإنترنت وحاول مرة أخرى.");
    }
    return false;
  } finally {
    checking = false;
  }
}
