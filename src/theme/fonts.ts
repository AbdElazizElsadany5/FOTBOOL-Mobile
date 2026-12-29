import { useFonts as useBebas, BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import {
  useFonts as useCairo,
  Cairo_400Regular,
  Cairo_500Medium,
  Cairo_600SemiBold,
  Cairo_700Bold,
  Cairo_800ExtraBold,
} from "@expo-google-fonts/cairo";

export function useAppFonts() {
  const [bebasLoaded] = useBebas({ BebasNeue_400Regular });
  const [cairoLoaded] = useCairo({
    Cairo_400Regular,
    Cairo_500Medium,
    Cairo_600SemiBold,
    Cairo_700Bold,
    Cairo_800ExtraBold,
  });
  return bebasLoaded && cairoLoaded;
}
