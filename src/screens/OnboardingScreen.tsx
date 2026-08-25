import { useRef, useState, useCallback } from 'react';
import {
  Animated,
  Dimensions,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import type {
  ListRenderItemInfo,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';
import LottieView from 'lottie-react-native';
import type { AnimationObject } from 'lottie-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { useTheme } from '../components/theme';
import { useTranslation } from '../i18n/useTranslation';
import type { Translations } from '../i18n';
import { useAppStore } from '../store/useAppStore';

/** One onboarding page. `anim` is a statically-required Lottie JSON. */
interface Slide {
  key: string;
  titleKey: keyof Translations;
  descKey: keyof Translations;
  /** Statically-required Lottie JSON animation. */
  anim: AnimationObject;
}

const SLIDES: Slide[] = [
  {
    key: 'welcome',
    titleKey: 'onbWelcomeTitle',
    descKey: 'onbWelcomeDesc',
    anim: require('../assets/lottie/welcome.json'),
  },
  {
    key: 'qr',
    titleKey: 'onbQrTitle',
    descKey: 'onbQrDesc',
    anim: require('../assets/lottie/qr-scan.json'),
  },
  {
    key: 'transfer',
    titleKey: 'onbTransferTitle',
    descKey: 'onbTransferDesc',
    anim: require('../assets/lottie/transfer.json'),
  },
  {
    key: 'privacy',
    titleKey: 'onbPrivacyTitle',
    descKey: 'onbPrivacyDesc',
    anim: require('../assets/lottie/shield.json'),
  },
];

const LOTTIE_SIZE = Math.min(Dimensions.get('window').width * 0.72, 300);
/** Fraction of scroll speed the art lags behind the page → parallax depth. */
const PARALLAX_FACTOR = 0.35;
const DOT_MIN = 8;
const DOT_MAX = 24;

/** Widening-pill progress dots. Two stacked layers per dot (inactive base +
 * active overlay) so width/color transitions run on the native driver via
 * scaleX + opacity — keeping the whole screen off the JS thread while scrolling. */
function Dots({
  count,
  scrollX,
  width,
  activeColor,
  inactiveColor,
}: {
  count: number;
  scrollX: Animated.Value;
  width: number;
  activeColor: string;
  inactiveColor: string;
}) {
  return (
    <View style={styles.dotsRow}>
      {Array.from({ length: count }).map((_, i) => {
        const inputRange = [(i - 1) * width, i * width, (i + 1) * width];
        // Pill grows from DOT_MIN → DOT_MAX; scaleX is anchored left so dots
        // stay left-aligned as they expand (transformOrigin via translate).
        const scaleX = scrollX.interpolate({
          inputRange,
          outputRange: [1, DOT_MAX / DOT_MIN, 1],
          extrapolate: 'clamp',
        });
        const activeOpacity = scrollX.interpolate({
          inputRange,
          outputRange: [0, 1, 0],
          extrapolate: 'clamp',
        });
        return (
          <View key={i} style={styles.dotSlot}>
            <View
              style={[styles.dotBase, { backgroundColor: inactiveColor }]}
            />
            <Animated.View
              style={[
                styles.dotBase,
                {
                  backgroundColor: activeColor,
                  opacity: activeOpacity,
                  transform: [{ scaleX }],
                },
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

function SlideView({
  slide,
  index,
  scrollX,
  width,
}: {
  slide: Slide;
  index: number;
  scrollX: Animated.Value;
  width: number;
}) {
  const C = useTheme();
  const t = useTranslation();
  const inputRange = [(index - 1) * width, index * width, (index + 1) * width];

  // Art lags behind the page for a layered parallax feel.
  const artTranslate = scrollX.interpolate({
    inputRange,
    outputRange: [width * PARALLAX_FACTOR, 0, -width * PARALLAX_FACTOR],
    extrapolate: 'clamp',
  });
  const artScale = scrollX.interpolate({
    inputRange,
    outputRange: [0.82, 1, 0.82],
    extrapolate: 'clamp',
  });
  // Text enters from below and fades — staggered after the art via a tighter
  // range so it "catches up" as the page settles.
  const textOpacity = scrollX.interpolate({
    inputRange,
    outputRange: [0, 1, 0],
    extrapolate: 'clamp',
  });
  const textTranslate = scrollX.interpolate({
    inputRange,
    outputRange: [40, 0, -40],
    extrapolate: 'clamp',
  });

  return (
    <View style={[styles.slide, { width }]}>
      <View style={styles.artWrap}>
        <Animated.View
          style={[
            styles.artHalo,
            {
              backgroundColor: C.accentDim,
              transform: [{ scale: artScale }],
            },
          ]}
        />
        <Animated.View
          style={{
            transform: [{ translateX: artTranslate }, { scale: artScale }],
          }}
        >
          <LottieView
            source={slide.anim}
            autoPlay
            loop
            resizeMode="contain"
            style={{ width: LOTTIE_SIZE, height: LOTTIE_SIZE }}
          />
        </Animated.View>
      </View>

      <Animated.View
        style={[
          styles.textWrap,
          { opacity: textOpacity, transform: [{ translateY: textTranslate }] },
        ]}
      >
        <Text style={[styles.title, { color: C.text }]}>{t[slide.titleKey]}</Text>
        <Text style={[styles.desc, { color: C.textSecondary }]}>
          {t[slide.descKey]}
        </Text>
      </Animated.View>
    </View>
  );
}

export function OnboardingScreen() {
  const C = useTheme();
  const t = useTranslation();
  const { width } = useWindowDimensions();
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);

  const scrollX = useRef(new Animated.Value(0)).current;
  const listRef = useRef<Animated.FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);
  const isLast = index === SLIDES.length - 1;

  const onScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { x: scrollX } } }],
    { useNativeDriver: true }, // all driven props are opacity/transform
  );

  const onMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
    },
    [width],
  );

  const goNext = useCallback(() => {
    if (isLast) {
      completeOnboarding();
      return;
    }
    listRef.current?.scrollToOffset({
      offset: (index + 1) * width,
      animated: true,
    });
  }, [isLast, index, width, completeOnboarding]);

  const renderItem = useCallback(
    ({ item, index: i }: ListRenderItemInfo<Slide>) => (
      <SlideView slide={item} index={i} scrollX={scrollX} width={width} />
    ),
    [scrollX, width],
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: C.background }]}>
      {/* Skip — hidden on the last page where the CTA is the only action. */}
      <View style={styles.topBar}>
        {!isLast && (
          <Pressable
            onPress={completeOnboarding}
            hitSlop={12}
            style={styles.skipBtn}
          >
            <Text style={[styles.skipText, { color: C.textSecondary }]}>
              {t.onbSkip}
            </Text>
          </Pressable>
        )}
      </View>

      <Animated.FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(s) => s.key}
        renderItem={renderItem}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={onMomentumEnd}
      />

      <View style={styles.footer}>
        <Dots
          count={SLIDES.length}
          scrollX={scrollX}
          width={width}
          activeColor={C.accent}
          inactiveColor={C.muted}
        />
        <Button
          title={isLast ? t.onbStart : t.onbNext}
          onPress={goNext}
          fullWidth
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    height: 44,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  skipBtn: { paddingVertical: 8, paddingHorizontal: 8 },
  skipText: { fontSize: 15, fontWeight: '600' },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  artWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 48,
  },
  artHalo: {
    position: 'absolute',
    width: LOTTIE_SIZE * 0.9,
    height: LOTTIE_SIZE * 0.9,
    borderRadius: LOTTIE_SIZE,
  },
  textWrap: { alignItems: 'center' },
  title: {
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    textAlign: 'center',
    marginBottom: 14,
  },
  desc: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  footer: {
    paddingHorizontal: 24,
    paddingBottom: 12,
    paddingTop: 8,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 24,
    height: DOT_MIN,
  },
  dotSlot: {
    width: DOT_MAX,
    height: DOT_MIN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotBase: {
    position: 'absolute',
    width: DOT_MIN,
    height: DOT_MIN,
    borderRadius: DOT_MIN / 2,
  },
});
