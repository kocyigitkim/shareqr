import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme, DARK_COLORS } from './src/components/theme';
import { AppNavigation } from './src/navigation';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { useAppStore } from './src/store/useAppStore';

function AppRoot() {
  const C = useTheme();
  const isDark = C.background === DARK_COLORS.background;
  const hydrated = useAppStore((s) => s.hydrated);
  const hasSeenOnboarding = useAppStore((s) => s.hasSeenOnboarding);

  return (
    <>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={C.background}
        translucent={false}
      />
      {/* Gate first render on hydration so we never flash the wrong screen. */}
      {!hydrated ? (
        <View style={[styles.splash, { backgroundColor: C.background }]} />
      ) : hasSeenOnboarding ? (
        <AppNavigation />
      ) : (
        <OnboardingScreen />
      )}
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppRoot />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1 },
});
