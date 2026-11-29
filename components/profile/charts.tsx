/**
 * Small charts for the statistics: a segmented bar and an open ring gauge.
 * Both take a 0..1 value, or null when there is nothing to show yet.
 */
import React, { useId } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useColors } from '@/hooks/useThemedStyles';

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
  style,
}: {
  value: number | null;
  from: string;
  to: string;
  segments?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const filled = clamp(value ?? 0) * segments;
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
  children,
}: {
  value: number | null;
  size: number;
  stroke: number;
  from: string;
  to: string;
  segments?: number;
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
  const end = start + sweep * clamp(value ?? 0);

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
