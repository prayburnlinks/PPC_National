import React, { useEffect, useRef, useState } from 'react';
import { View, Animated, Easing, AccessibilityInfo } from 'react-native';

// Artwork drawn by scripts/make-christmas-tree.js: the tree itself, plus two
// transparent layers holding the glow of alternate light bulbs.
const TREE = require('../assets/christmas/tree.png');
const LIGHTS_A = require('../assets/christmas/tree-lights-a.png');
const LIGHTS_B = require('../assets/christmas/tree-lights-b.png');

const ASPECT = 460 / 300; // height / width of the artwork
const WIDTH = 88;
const TWINKLE_MS = 2600;

/**
 * The decorative Christmas tree shown beside the member's name while the
 * festive theme is on. The two light layers fade against each other, so the
 * bulbs twinkle; for anyone who has asked their phone to reduce motion they hold
 * still. Purely decorative, so it is hidden from screen readers.
 */
const ChristmasTree = ({ scale = 1, style }) => {
  const width = WIDTH * scale;
  const height = Math.round(width * ASPECT);
  const progress = useRef(new Animated.Value(0)).current;
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let loop;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduceMotion) => {
        if (cancelled || reduceMotion) return;
        setAnimate(true);
        loop = Animated.loop(
          Animated.timing(progress, { toValue: 1, duration: TWINKLE_MS, easing: Easing.linear, useNativeDriver: true })
        );
        loop.start();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (loop) loop.stop();
      progress.setValue(0);
    };
  }, [progress]);

  // Fades from `from` to `to` and back to where it began, so the loop has no seam.
  const wave = (from, to) =>
    progress.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [from, to, from],
    });
  const layer = { position: 'absolute', top: 0, left: 0, width, height };

  return (
    <View
      testID="christmas-tree"
      style={[{ width, height }, style]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.Image testID="christmas-tree-base" source={TREE} style={layer} resizeMode="contain" />
      <Animated.Image
        testID="christmas-tree-lights-a"
        source={LIGHTS_A}
        style={[layer, { opacity: animate ? wave(1, 0.25) : 1 }]}
        resizeMode="contain"
      />
      <Animated.Image
        testID="christmas-tree-lights-b"
        source={LIGHTS_B}
        style={[layer, { opacity: animate ? wave(0.25, 1) : 0.6 }]}
        resizeMode="contain"
      />
    </View>
  );
};

export default ChristmasTree;
