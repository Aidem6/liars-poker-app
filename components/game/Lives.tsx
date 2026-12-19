/**
 * How many more deals a player can lose before they are out, drawn as segments
 * that empty one by one: an arc under a seat's picture, a short bar beside your
 * own cards. Everyone starts full (one life per card they can still take), and
 * the last life turns red.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useColors } from '@/hooks/useThemedStyles';

const native = Platform.OS !== 'web';

/** Lives left for a player holding `held` cards at a table where `outAt` cards knock you out. */
export const livesLeft = (held: number, outAt: number) => Math.max(0, outAt - held);
/** Lives everyone starts with: they are dealt one card. */
export const livesAtStart = (outAt: number) => Math.max(1, outAt - 1);

/** "4 lives left", "1 life left". */
export const livesLine = (lives: number) => `${lives} ${lives === 1 ? 'life' : 'lives'} left`;

/**
 * Fades the filled segments gently in and out while `on`: the last life, on that
 * player's turn. A held opacity under reduced motion; red already says it.
 */
function usePulse(on: boolean) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  const active = on && !reduced;
  useEffect(() => {
    if (!active) {
      opacity.setValue(1);
      return;
    }
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.45, duration: 800, easing: ease, useNativeDriver: native }),
        Animated.timing(opacity, { toValue: 1, duration: 800, easing: ease, useNativeDriver: native }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      opacity.setValue(1);
    };
  }, [active, opacity]);
  return opacity;
}

/** Degrees the arc spans, centred on the bottom. */
const SPAN = 140;

function arcPath(size: number, radius: number, from: number, to: number) {
  const c = size / 2;
  const point = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return `${(c + radius * Math.cos(rad)).toFixed(2)} ${(c + radius * Math.sin(rad)).toFixed(2)}`;
  };
  // Clockwise from `from` to `to`, both under 180° apart.
  return `M${point(from)} A${radius} ${radius} 0 0 1 ${point(to)}`;
}

/**
 * Segments along the bottom of a circle `size` wide, to lay over a seat's
 * picture. Lives fill from the left and drain from the right.
 */
export function LivesArc({
  lives,
  total,
  size,
  radius,
  pulse = false,
  style,
}: {
  lives: number;
  total: number;
  /** Width and height of the square the arc is drawn in. */
  size: number;
  /** Distance from the centre to the middle of the stroke. */
  radius: number;
  /** Fade the last life in and out, on its owner's turn. */
  pulse?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const opacity = usePulse(pulse && lives === 1);
  if (total < 1) return null;
  const stroke = size < 48 ? 2.5 : 3;
  // Gap in degrees between segments, the same length of stroke at any size.
  const gap = Math.min(((stroke + 4) / radius) * (180 / Math.PI), SPAN / total / 2);
  const segment = SPAN / total;
  const start = 90 + SPAN / 2; // left end, going anticlockwise round the bottom
  const segments = Array.from({ length: total }, (_, index) => {
    // Index 0 is the leftmost; draw each clockwise from its right end to its left end.
    const left = start - index * segment - gap / 2;
    const right = start - (index + 1) * segment + gap / 2;
    return arcPath(size, radius, right, left);
  });
  const fill = lives === 1 ? c.red : c.text;
  const draw = (paths: string[], color: string) => (
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      {paths.map((d, index) => (
        <Path key={index} d={d} stroke={color} strokeWidth={stroke} strokeLinecap="round" fill="none" />
      ))}
    </Svg>
  );
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]}>
      {draw(segments.slice(lives), c.hairlineStrong)}
      <Animated.View style={{ position: 'absolute', width: size, height: size, opacity }}>
        {draw(segments.slice(0, lives), fill)}
      </Animated.View>
    </View>
  );
}

/** The same lives as a short row of bars, under your own cards. */
export function LivesBar({
  lives,
  total,
  pulse = false,
  style,
}: {
  lives: number;
  total: number;
  pulse?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const opacity = usePulse(pulse && lives === 1);
  if (total < 1) return null;
  const fill = lives === 1 ? c.red : c.text;
  const bar = (index: number, color: string) => (
    <View key={index} style={{ width: 14, height: 4, borderRadius: 2, backgroundColor: color }} />
  );
  return (
    <View style={[{ flexDirection: 'row', gap: 3 }, style]}>
      <Animated.View style={{ flexDirection: 'row', gap: 3, opacity }}>
        {Array.from({ length: Math.min(lives, total) }, (_, index) => bar(index, fill))}
      </Animated.View>
      {Array.from({ length: Math.max(0, total - lives) }, (_, index) => bar(lives + index, c.hairlineStrong))}
    </View>
  );
}
