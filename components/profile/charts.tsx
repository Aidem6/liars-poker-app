/**
 * Small charts for the statistics: a segmented bar and an open ring gauge.
 * Both take a 0..1 value, or null when there is nothing to show yet.
 *
 * They fill in when they first appear: `Rise` slides a card in, and
 * `useReveal` gives the 0..1 progress its charts and numbers grow with.
 */
import React, { createContext, useContext, useEffect, useId, useState } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useColors } from '@/hooks/useThemedStyles';

/** How long after the page opens a card's charts start to fill, in ms. */
const RevealDelay = createContext(0);
const STAGGER = 60;
const RISE_MS = 380;

/**
 * Slides a card up into place, the `index`-th one a little later than the one before.
 *
 * A plain animated style, not an `entering` animation: on web Reanimated pins
 * a card that finished entering with `position: absolute`, so the cards ended
 * up on top of each other once the page scrolled.
 */
export function Rise({ index, children, style }: { index: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const delay = index * STAGGER;
  const reduce = useReducedMotion();
  const shown = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    shown.value = reduce ? 1 : withDelay(delay, withTiming(1, { duration: RISE_MS, easing: Easing.out(Easing.cubic) }));
  }, [shown, reduce, delay]);
  const rise = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * 12 }],
  }));
  return (
    <Animated.View style={[style, rise]}>
      <RevealDelay.Provider value={delay + RISE_MS / 2}>{children}</RevealDelay.Provider>
    </Animated.View>
  );
}

/**
 * Goes from 0 to 1 once, easing out, starting when the surrounding `Rise`
 * card is half in. Stays at 1 when the system asks for less motion.
 */
export function useReveal(duration = 900) {
  const delay = useContext(RevealDelay);
  const reduce = useReducedMotion();
  const [progress, setProgress] = useState(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      setProgress(1);
      return;
    }
    let frame = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const t = Math.min(1, Math.max(0, (now - start - delay) / duration));
      setProgress(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduce, delay, duration]);
  return progress;
}

/** A plain number in `text` ("12", "40%", "2.5") counted up with `progress`; anything else ("2h 5m", "–") as it is. */
export function countUp(text: string, progress: number) {
  const match = /^(\d+(?:\.(\d+))?)(%?)$/.exec(text);
  if (!match || progress >= 1) return text;
  return `${(Number(match[1]) * progress).toFixed(match[2]?.length ?? 0)}${match[3]}`;
}

/** Mixes two #RRGGBB colours, t = 0 gives `a`. */
export function mix(a: string, b: string, t: number) {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Five short bars that fill left to right. Each bar takes its colour from
 * the `from` to `to` blend, so the colour says how far along the value is.
 */
export function SegmentBar({
  value,
  from,
  to,
  segments = 5,
  progress = 1,
  style,
}: {
  value: number | null;
  from: string;
  to: string;
  segments?: number;
  /** 0..1, how much of `value` to draw yet. */
  progress?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const filled = clamp(value ?? 0) * progress * segments;
  return (
    <View style={[{ flexDirection: 'row', gap: 3 }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: segments }, (_, i) => {
        const part = clamp(filled - i);
        return (
          <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden' }}>
            {part > 0 && (
              <View
                style={{
                  width: `${part * 100}%`,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: mix(from, to, segments > 1 ? i / (segments - 1) : 1),
                }}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

const point = (cx: number, cy: number, r: number, deg: number) => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
};

const arc = (cx: number, cy: number, r: number, from: number, to: number) => {
  const a = point(cx, cy, r, from);
  const b = point(cx, cy, r, to);
  return `M ${a.x} ${a.y} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
};

/**
 * A ring open at the bottom (270 degrees), filling clockwise from the lower
 * left. With `segments` > 1 the ring is cut into that many pieces. The fill
 * blends `from` (left) to `to` (right).
 */
export function ArcGauge({
  value,
  size,
  stroke,
  from,
  to,
  segments = 1,
  progress = 1,
  children,
}: {
  value: number | null;
  size: number;
  stroke: number;
  from: string;
  to: string;
  segments?: number;
  /** 0..1, how much of `value` to draw yet. */
  progress?: number;
  children?: React.ReactNode;
}) {
  const c = useColors();
  const id = useId().replace(/:/g, '');
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const sweep = 270;
  const start = -135;
  // Room between pieces, wide enough that the round caps do not touch.
  const gap = segments > 1 ? ((stroke * 1.6) / (2 * Math.PI * r)) * 360 : 0;
  const piece = (sweep - gap * (segments - 1)) / segments;
  const end = start + sweep * clamp(value ?? 0) * progress;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={`g${id}`} x1="0" y1="0" x2={size} y2="0" gradientUnits="userSpaceOnUse">
            <Stop offset="0.1" stopColor={from} />
            <Stop offset="0.9" stopColor={to} />
          </LinearGradient>
        </Defs>
        {Array.from({ length: segments }, (_, i) => {
          const a = start + i * (piece + gap);
          const b = a + piece;
          const fillTo = Math.min(b, end);
          return (
            <React.Fragment key={i}>
              <Path d={arc(cx, cx, r, a, b)} stroke={c.track} strokeWidth={stroke} strokeLinecap="round" fill="none" />
              {value != null && value > 0 && fillTo > a + 0.5 && (
                <Path d={arc(cx, cx, r, a, fillTo)} stroke={`url(#g${id})`} strokeWidth={stroke} strokeLinecap="round" fill="none" />
              )}
            </React.Fragment>
          );
        })}
      </Svg>
      {children}
    </View>
  );
}
