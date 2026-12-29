import React from "react";
import LottieView from "lottie-react-native";

/** حلقة تحميل Lottie بنيون FootballVerse. الملف في src/assets/loader-ring.json. */
export default function LottieLoader({ size = 72 }: { size?: number }) {
  return <LottieView source={require("@/assets/loader-ring.json")} autoPlay loop style={{ width: size, height: size }} />;
}
