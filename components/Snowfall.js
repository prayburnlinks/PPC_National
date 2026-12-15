import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Animated, Easing, AccessibilityInfo, StyleSheet } from 'react-native';
import { colors } from '../constants/theme';

const SWAY_POINTS = 24;

// A fixed seed, so the flakes are in the same places on every render and every
// launch instead of reshuffling when the parent re-renders.
const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

export const makeFlakes = (count) => {
  const rand = seeded(2026);
  return Array.from({ length: count }, () => {
    const depth = rand(); // 0 = far away (small, faint, slow), 1 = close (large, bright, quick)
    return {
      x: rand(),
      size: 2 + depth * 3,
      opacity: 0.35 + depth * 0.55,
      duration: 10500 - depth * 4500 + rand() * 1500,
      // Where in its fall the flake is when the screen opens, so the snow is
      // already falling everywhere instead of starting as one sheet at the top.
      phase: 0.02 + rand() * 0.96,
      sway: 3 + rand() * 7,
      swayCycles: 2 + Math.floor(rand() * 2),
    };
  });
};

const Flake = ({ flake, left, height, animate }) => {
  const progress = useRef(new Animated.Value(0)).current;
  const { phase, duration, sway, swayCycles, size, opacity } = flake;

  useEffect(() => {
    if (!animate) return undefined;
    const loop = Animated.loop(
      Animated.timing(progress, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true })
    );
    loop.start();
    return () => {
      loop.stop();
      progress.setValue(0);
    };
  }, [animate, duration, progress]);

  // One value drives both axes. Starting part-way down is done in the
  // interpolation (the flake reaches the bottom at 1 - phase, wraps to the top,
  // and arrives back at its start point at 1), so a plain loop that restarts
  // from 0 stays seamless.
  const startY = phase * height;
  const wrapAt = 1 - phase;
  const translateY = progress.interpolate({
    inputRange: [0, wrapAt, wrapAt + 0.001, 1],
    outputRange: [startY, height + size, -size, startY],
  });
  const points = Array.from({ length: SWAY_POINTS + 1 }, (_, i) => i / SWAY_POINTS);
  const translateX = progress.interpolate({
    inputRange: points,
    outputRange: points.map((p) => Math.sin(2 * Math.PI * swayCycles * (p + phase)) * sway),
  });

  return (
    <Animated.View
      testID="snowflake"
      style={[
        styles.flake,
        {
          left,
          width: size,
          height: size,
          borderRadius: size / 2,
          opacity,
          transform: animate ? [{ translateX }, { translateY }] : [{ translateY: startY }],
        },
      ]}
    />
  );
};

/**
 * Snow falling over whatever it is placed inside (fill the parent, so give the
 * parent the size). The flakes never take touches or screen-reader focus, and
 * they hold still for anyone who has asked their phone to reduce motion.
 */
const Snowfall = ({ count = 28 }) => {
  const [size, setSize] = useState(null);
  const [reduceMotion, setReduceMotion] = useState(null);
  const flakes = useMemo(() => makeFlakes(count), [count]);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => { if (!cancelled) setReduceMotion(!!value); })
      .catch(() => { if (!cancelled) setReduceMotion(false); });
    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value) => setReduceMotion(!!value));
    return () => {
      cancelled = true;
      subscription?.remove?.();
    };
  }, []);

  return (
    <View
      testID="snowfall"
      style={styles.layer}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
      }}
    >
      {size && reduceMotion !== null && flakes.map((flake, i) => (
        <Flake
          key={i}
          flake={flake}
          left={flake.x * size.width}
          height={size.height}
          animate={!reduceMotion}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  flake: {
    position: 'absolute',
    top: 0,
    backgroundColor: colors.white,
  },
});

export default Snowfall;
