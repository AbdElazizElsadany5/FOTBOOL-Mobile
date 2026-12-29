# FootballVerse Mobile (Expo SDK 57)

تطبيق الموبايل: React Native 0.86 + React 19.2 + Expo SDK 57 + TypeScript.
الواجهات كاملة (Sprints 1 إلى 6) ببيانات تجريبية من `src/data/football.ts`.

## التشغيل
- Node.js **22.13 أو أحدث**
```bash
npm install
npx expo start        # اضغط a لأندرويد، i لـ iOS، أو امسح الـ QR بـ Expo Go
```
Expo Go في المتاجر بيدعم أحدث SDK بس. لو رفض يفتح المشروع نزّل نسخة SDK 57 من expo.dev/go، أو شغّل Development Build: `npx expo run:android` / `npx expo run:ios`.

## الشاشات
Splash (Lottie)، Onboarding، Login، Register، Home، Search، Profile، المباريات (لايف/اليوم/بكرة/انتهت)، صفحة الخبر (Parallax)، صفحة المباراة (أحداث، تشكيلة، إحصائيات، تعليق، أنيميشن هدف)، صفحة اللاعب، صفحة الفريق، الفانتازي، الإشعارات.

## الهيكل
```
src/
  components/   مكونات مشتركة (GlassCard, StadiumGlow, PitchView, GoalBurst, Shimmer ...)
  data/         بيانات تجريبية
  navigation/   Root → Auth / Main (Stack + Tabs زجاجية)
  screens/      كل الشاشات
  store/        Zustand
  theme/        الألوان والخطوط
```

## ملاحظات
- الخطوط: `Bebas Neue` للوجو والأرقام (لاتيني فقط)، و`Cairo` لكل النص العربي.
- `npx expo start --web` بيشتغل كمعاينة سريعة على المتصفح (إطار موبايل). نسخة الويب الحقيقية في مشروع `footballverse-web`.
- الدخول (Login/Google/Apple/زائر) بيدخّل مباشرة لحد مرحلة الـ Authentication.
- الأسماء والأرقام والأخبار عينات للتصميم وهتتبدل ببيانات الـ API.
