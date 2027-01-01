import React from "react";
import { View, Text, Pressable } from "react-native";
import { createBottomTabNavigator, BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import HomeScreen from "@/screens/home/HomeScreen";
import MatchesScreen from "@/screens/matches/MatchesScreen";
import PlayersScreen from "@/screens/players/PlayersScreen";
import FantasyScreen from "@/screens/fantasy/FantasyScreen";
import ProfileScreen from "@/screens/profile/ProfileScreen";
import { colors, fonts } from "@/theme/tokens";
import type { TabParamList } from "@/navigation/types";

const Tab = createBottomTabNavigator<TabParamList>();

const TAB_CONFIG: Record<
  keyof TabParamList,
  { label: string; active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap }
> = {
  Home: { label: "الرئيسية", active: "home", inactive: "home-outline" },
  Matches: { label: "المباريات", active: "football", inactive: "football-outline" },
  Players: { label: "اللاعبون", active: "people", inactive: "people-outline" },
  Fantasy: { label: "فانتازي", active: "trophy", inactive: "trophy-outline" },
  Profile: { label: "حسابي", active: "person", inactive: "person-outline" },
};

function GlassTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 10, right: 10, bottom: Math.max(insets.bottom, 8) }}>
      <View
        style={{
          borderRadius: 26,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: colors.glassBorder,
          shadowColor: "#000",
          shadowOpacity: colors.isLight ? 0.12 : 0.35,
          shadowRadius: 12,
          elevation: colors.isLight ? 6 : 8,
        }}
      >
        <BlurView
          intensity={44}
          tint={colors.blurTint}
          style={{ flexDirection: "row-reverse", paddingVertical: 6, paddingHorizontal: 4, backgroundColor: colors.tabBarBg }}
        >
          {state.routes.map((route, i) => {
            const focused = state.index === i;
            const name = route.name as keyof TabParamList;
            const cfg = TAB_CONFIG[name];
            const onPress = () => {
              const e = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!focused && !e.defaultPrevented) navigation.navigate(route.name as never);
            };
            return (
              <Pressable key={route.key} onPress={onPress} style={{ flex: 1, minWidth: 0, alignItems: "center", paddingVertical: 5, gap: 2 }}>
                <Ionicons name={focused ? cfg.active : cfg.inactive} size={20} color={focused ? colors.neon : colors.muted} />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={{ fontFamily: focused ? fonts.bold : fonts.medium, fontSize: 10, lineHeight: 15, color: focused ? colors.neon : colors.muted }}
                >
                  {cfg.label}
                </Text>
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: focused ? colors.neon : "transparent",
                  }}
                />
              </Pressable>
            );
          })}
        </BlurView>
      </View>
    </View>
  );
}

export default function MainTabs() {
  return (
    <Tab.Navigator screenOptions={{ headerShown: false }} tabBar={(props) => <GlassTabBar {...props} />}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Matches" component={MatchesScreen} />
      <Tab.Screen name="Players" component={PlayersScreen} />
      <Tab.Screen name="Fantasy" component={FantasyScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}
