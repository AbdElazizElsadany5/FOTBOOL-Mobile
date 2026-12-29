import { Platform, useWindowDimensions } from "react-native";

/** أقصى عرض للتطبيق على الويب: بيتعرض كإطار موبايل في نص الشاشة بدل ما يتمدد على الديسكتوب. */
export const MAX_FRAME_WIDTH = 480;

export function useFrame() {
  const { width, height } = useWindowDimensions();
  return { width: Platform.OS === "web" ? Math.min(width, MAX_FRAME_WIDTH) : width, height };
}
