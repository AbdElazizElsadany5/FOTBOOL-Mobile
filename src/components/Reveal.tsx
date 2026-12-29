import React from "react";
import Animated, { FadeInDown } from "react-native-reanimated";

/** ظهور متدرّج للأقسام: كل قسم يتأخر شوية عن اللي قبله. */
export default function Reveal({ index = 0, children }: { index?: number; children: React.ReactNode }) {
  return <Animated.View entering={FadeInDown.delay(index * 90).duration(500)}>{children}</Animated.View>;
}
