import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { MainStackParamList } from "@/navigation/types";

/** navigation مضبوط الأنواع للشاشات الرئيسية (Stack اللي فوق التابات). */
export const useMainNav = () => useNavigation<NativeStackNavigationProp<MainStackParamList>>();
