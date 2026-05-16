import { View, Text, TouchableOpacity } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Circle } from "react-native-svg";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import HomeScreen from "../screens/HomeScreen";
import DashboardScreen from "../screens/DashboardScreen";
import CoachingScreen from "../screens/CoachingScreen";
import ProfileScreen from "../screens/ProfileScreen";
import type { TabParamList, RootStackParamList } from "../../App";

const Tab = createBottomTabNavigator<TabParamList>();

function HomeIcon({ active }: { active: boolean }) {
  const color = active ? "#00E5C7" : "#8a8b91";
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9.5z"
        stroke={color} strokeWidth="1.8" strokeLinejoin="round"
      />
      <Path
        d="M9 21V12h6v9"
        stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      />
    </Svg>
  );
}

function DataIcon({ active }: { active: boolean }) {
  const color = active ? "#00E5C7" : "#8a8b91";
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path d="M18 20V10M12 20V4M6 20v-6" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

function CoachIcon({ active }: { active: boolean }) {
  const color = active ? "#00E5C7" : "#8a8b91";
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2l2.1 5.3L19.5 9l-5.4 2.1L12 16.5l-2.1-5.4L4.5 9l5.4-2.1L12 2z"
        fill={color}
      />
      <Path
        d="M19.5 17l1 2.5L23 20l-2.5 1L19.5 23.5l-1-2.5L16 20l2.5-1L19.5 17z"
        fill={color} opacity="0.45"
      />
    </Svg>
  );
}

function ProfileIcon({ active }: { active: boolean }) {
  const color = active ? "#00E5C7" : "#8a8b91";
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth="1.8" />
      <Path
        d="M4 20c0-4 3.6-7 8-7s8 3 8 7"
        stroke={color} strokeWidth="1.8" strokeLinecap="round"
      />
    </Svg>
  );
}

const TAB_ICONS = {
  Home: HomeIcon,
  Dashboard: DataIcon,
  Coaching: CoachIcon,
  Profile: ProfileIcon,
};

function CustomTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const TAB_LABELS: Record<keyof TabParamList, string> = {
    Home: t("home.title"),
    Dashboard: t("tabs.dashboard"),
    Coaching: t("tabs.coaching"),
    Profile: t("tabs.profile"),
  };
  const parentNav = navigation.getParent<NativeStackNavigationProp<RootStackParamList>>();

  const leftRoutes = state.routes.slice(0, 2);
  const rightRoutes = state.routes.slice(2);

  function renderTab(route: (typeof state.routes)[number]) {
    const index = state.routes.indexOf(route);
    const active = state.index === index;
    const Icon = TAB_ICONS[route.name as keyof typeof TAB_ICONS];
    const label = TAB_LABELS[route.name as keyof TabParamList];

    return (
      <TouchableOpacity
        key={route.key}
        onPress={() => navigation.navigate(route.name)}
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingVertical: 8,
          borderRadius: 18,
          backgroundColor: active ? "rgba(0,229,199,0.10)" : "transparent",
        }}
        activeOpacity={0.7}
      >
        <Icon active={active} />
        <Text
          style={{
            fontSize: 10,
            fontWeight: "600",
            marginTop: 3,
            color: active ? "#00E5C7" : "#8a8b91",
            letterSpacing: 0.2,
          }}
        >
          {label}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <View
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        alignItems: "center",
        paddingBottom: insets.bottom + 8,
        pointerEvents: "box-none",
      }}
    >
      {/* FAB scanner button */}
      <TouchableOpacity
        onPress={() => parentNav?.navigate("Scanner")}
        style={{
          position: "absolute",
          top: -26,
          width: 54,
          height: 54,
          borderRadius: 27,
          backgroundColor: "#00E5C7",
          alignItems: "center",
          justifyContent: "center",
          shadowColor: "#00E5C7",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.55,
          shadowRadius: 14,
          elevation: 10,
          zIndex: 20,
          borderWidth: 3,
          borderColor: "#0a0a0f",
        }}
        activeOpacity={0.8}
      >
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 5v14M5 12h14"
            stroke="#00211d" strokeWidth="2.5" strokeLinecap="round"
          />
        </Svg>
      </TouchableOpacity>

      {/* Glass tab bar */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: "rgba(19,20,27,0.97)",
          borderRadius: 26,
          marginHorizontal: 16,
          borderWidth: 0.5,
          borderColor: "#252630",
          height: 64,
          paddingHorizontal: 6,
          width: "91%",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.25,
          shadowRadius: 16,
          elevation: 14,
        }}
      >
        {leftRoutes.map(renderTab)}
        {/* Spacer for FAB */}
        <View style={{ width: 58 }} />
        {rightRoutes.map(renderTab)}
      </View>
    </View>
  );
}

export default function TabNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Coaching" component={CoachingScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}
