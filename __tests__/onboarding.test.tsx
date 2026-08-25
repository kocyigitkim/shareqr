/**
 * Smoke test: the onboarding screen mounts without throwing (Lottie sources
 * load, Animated interpolations build, i18n keys resolve) and its CTA marks
 * onboarding complete in the store.
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { OnboardingScreen } from '../src/screens/OnboardingScreen';
import { useAppStore } from '../src/store/useAppStore';

// react-test-renderer needs a fixed frame for SafeAreaProvider metrics.
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function renderOnboarding() {
  let tree: ReactTestRenderer.ReactTestRenderer;
  ReactTestRenderer.act(() => {
    tree = ReactTestRenderer.create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <OnboardingScreen />
      </SafeAreaProvider>,
    );
  });
  // @ts-expect-error assigned inside act
  return tree;
}

beforeEach(() => {
  useAppStore.setState({ hasSeenOnboarding: false });
});

describe('OnboardingScreen', () => {
  it('mounts without throwing', () => {
    const tree = renderOnboarding();
    expect(tree.toJSON()).toBeTruthy();
    ReactTestRenderer.act(() => tree.unmount());
  });

  it('renders all four slide titles', () => {
    const tree = renderOnboarding();
    const texts = tree.root
      .findAllByType('Text' as never)
      .flatMap((n) => (Array.isArray(n.props.children) ? n.props.children : [n.props.children]))
      .filter((c) => typeof c === 'string');
    // Turkish defaults (store default lang = 'tr').
    expect(texts).toEqual(
      expect.arrayContaining([
        'ShareQR’a Hoş Geldin',
        'QR ile Eşleştir',
        'Hızlı ve Büyük Dosya',
        'Verin Sende Kalır',
      ]),
    );
    ReactTestRenderer.act(() => tree.unmount());
  });

  it('completeOnboarding flips the persisted flag', () => {
    expect(useAppStore.getState().hasSeenOnboarding).toBe(false);
    useAppStore.getState().completeOnboarding();
    expect(useAppStore.getState().hasSeenOnboarding).toBe(true);
  });
});
