import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import type { Theme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import { useTranslation } from '../i18n/useTranslation';
import { useColorScheme } from 'react-native';
import { useTheme } from '../components/theme';
import { useAppStore } from '../store/useAppStore';
import {
  HomeIcon,
  SendIcon,
  HistoryIcon,
  SettingsIcon,
} from '../components/Icon';
import { HomeScreen } from '../screens/HomeScreen';
import { HostScreen } from '../screens/HostScreen';
import { ScanScreen } from '../screens/ScanScreen';
import { SessionScreen } from '../screens/SessionScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

// Root stack: tabs + modal stack screens (Host, Scan)
export type RootStackParamList = {
  MainTabs: { screen: keyof TabParamList } | undefined;
  Host: undefined;
  Scan: undefined;
};

// Tab navigator
export type TabParamList = {
  HomeTab: undefined;
  Session: undefined;
  History: undefined;
  Settings: undefined;
};

// Screen props helpers
export type RootStackScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;

export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

function MainTabs() {
  const C = useTheme();
  const t = useTranslation();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: C.tabBar,
          borderTopColor: C.border,
          borderTopWidth: 1,
          height: 60,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: C.accent,
        tabBarInactiveTintColor: C.muted,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
        },
      }}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeScreen}
        options={{
          title: t.tabHome,
          tabBarIcon: ({ color, size }) => (
            <HomeIcon color={color} size={size - 2} />
          ),
        }}
      />
      <Tab.Screen
        name="Session"
        component={SessionScreen}
        options={{
          title: t.tabTransfer,
          tabBarIcon: ({ color, size }) => (
            <SendIcon color={color} size={size - 2} />
          ),
        }}
      />
      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{
          title: t.tabHistory,
          tabBarIcon: ({ color, size }) => (
            <HistoryIcon color={color} size={size - 2} />
          ),
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: t.tabSettings,
          tabBarIcon: ({ color, size }) => (
            <SettingsIcon color={color} size={size - 2} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export function AppNavigation() {
  const C = useTheme();
  const themeMode = useAppStore((s) => s.themeMode);
  const systemScheme = useColorScheme();

  const isDark =
    themeMode === 'dark' ||
    (themeMode === 'system' && systemScheme !== 'light');

  const navTheme: Theme = isDark
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          primary: C.accent,
          background: C.background,
          card: C.surface,
          text: C.text,
          border: C.border,
          notification: C.accent,
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          primary: C.accent,
          background: C.background,
          card: C.surface,
          text: C.text,
          border: C.border,
          notification: C.accent,
        },
      };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
      >
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen name="Host" component={HostScreen} />
        <Stack.Screen name="Scan" component={ScanScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
