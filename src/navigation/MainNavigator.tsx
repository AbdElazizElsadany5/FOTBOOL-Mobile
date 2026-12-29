import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import MainTabs from "@/navigation/MainTabs";
import LeaguesScreen from "@/screens/leagues/LeaguesScreen";
import LeagueDetailScreen from "@/screens/leagues/LeagueDetailScreen";
import AdminScreen from "@/screens/admin/AdminScreen";
import NotificationsScreen from "@/screens/notifications/NotificationsScreen";
import SearchScreen from "@/screens/search/SearchScreen";
import NewsDetailScreen from "@/screens/news/NewsDetailScreen";
import MatchDetailScreen from "@/screens/match/MatchDetailScreen";
import PlayerDetailScreen from "@/screens/player/PlayerDetailScreen";
import TeamDetailScreen from "@/screens/team/TeamDetailScreen";
import AiAnalystScreen from "@/screens/ai/AiAnalystScreen";
import PredictionsScreen from "@/screens/predictions/PredictionsScreen";
import GamesScreen from "@/screens/games/GamesScreen";
import CommunityScreen from "@/screens/community/CommunityScreen";
import PremiumScreen from "@/screens/premium/PremiumScreen";
import type { MainStackParamList } from "@/navigation/types";

const Stack = createNativeStackNavigator<MainStackParamList>();

export default function MainNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
      <Stack.Screen name="Tabs" component={MainTabs} />
      <Stack.Screen name="Leagues" component={LeaguesScreen} />
      <Stack.Screen name="LeagueDetail" component={LeagueDetailScreen} />
      <Stack.Screen name="Admin" component={AdminScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="Search" component={SearchScreen} options={{ animation: "fade_from_bottom" }} />
      <Stack.Screen name="NewsDetail" component={NewsDetailScreen} />
      <Stack.Screen name="MatchDetail" component={MatchDetailScreen} options={{ animation: "fade_from_bottom" }} />
      <Stack.Screen name="PlayerDetail" component={PlayerDetailScreen} />
      <Stack.Screen name="TeamDetail" component={TeamDetailScreen} />
      <Stack.Screen name="AiAnalyst" component={AiAnalystScreen} />
      <Stack.Screen name="Predictions" component={PredictionsScreen} />
      <Stack.Screen name="Games" component={GamesScreen} />
      <Stack.Screen name="Community" component={CommunityScreen} />
      <Stack.Screen name="Premium" component={PremiumScreen} />
    </Stack.Navigator>
  );
}
