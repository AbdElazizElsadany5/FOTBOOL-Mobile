import type { NavigatorScreenParams } from "@react-navigation/native";

export type AuthStackParamList = { Login: undefined; Register: undefined };

export type TabParamList = {
  Home: undefined;
  Matches: undefined;
  Players: undefined;
  Fantasy: undefined;
  Profile: undefined;
};

export type MainStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  Leagues: undefined;
  LeagueDetail: { id: string; name?: string };
  Admin: undefined;
  Notifications: undefined;
  Search: undefined;
  NewsDetail: { id: string; title?: string; summary?: string; source?: string; time?: string; category?: string; url?: string };
  MatchDetail: {
    id: string;
    homeName?: string;
    awayName?: string;
    leagueName?: string;
    homeLogo?: string | null;
    awayLogo?: string | null;
    homeGoals?: number | null;
    awayGoals?: number | null;
    state?: string;
    clockLabel?: string | null;
    kickoff?: string;
    venue?: string | null;
  };
  PlayerDetail: { id: string; name?: string; club?: string | null; photo?: string | null };
  TeamDetail: { id: string; name?: string; logo?: string | null; leagueName?: string | null };
  AiAnalyst: undefined;
  Predictions: undefined;
  Games: undefined;
  Community: undefined;
  Premium: undefined;
};
