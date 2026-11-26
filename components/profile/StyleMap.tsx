/**
 * The play style map: a diamond with checking at the top, raising at the
 * bottom, honest bets on the left and bluffs on the right. The coloured shape
 * leans toward how the player plays, and a line points at their style in
 * the corner it falls in.
 */
import React, { useId, useState } from 'react';
import { LayoutChangeEvent, Text, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Polygon, RadialGradient, Stop } from 'react-native-svg';
import { darkColors, theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { PlayStyle, StyleId, styleAxes } from '@/utils/stats';
import { mix } from './charts';

const PILL_H = 34;
const LABEL_H = 38;

const CORNERS: { id: StyleId; title: string; top: boolean; left: boolean }[] = [
  { id: 'detector', title: 'Lie detector', top: true, left: true },
  { id: 'wildcard', title: 'Wildcard', top: true, left: false },
  { id: 'straight', title: 'Straight shooter', top: false, left: true },
  { id: 'bluffer', title: 'Bluffer', top: false, left: false },
];

export function StyleMap({ style }: { style: PlayStyle | null }) {
  const styles = useStyles();
  const c = useColors();
  const id = useId().replace(/:/g, '');
  const [width, setWidth] = useState(0);

  const ends = { top: c.styleCheck, bottom: c.styleRaise, left: c.styleHonest, right: c.styleBluff };
  // The shape keeps the bright colours in both themes; only text needs the darker light-theme ones.
  const fills = { top: darkColors.styleCheck, bottom: darkColors.styleRaise, left: darkColors.styleHonest, right: darkColors.styleBluff };
  const cornerColor = (top: boolean, left: boolean) =>
    mix(top ? ends.top : ends.bottom, left ? ends.left : ends.right, 0.5);

  const R = Math.min(width * 0.25, 92);
  const height = 2 * (PILL_H + 8 + LABEL_H + 6) + 2 * R;
  const cx = width / 2;
  const cy = height / 2;
  const tip = {
    top: { x: cx, y: cy - R },
    right: { x: cx + R, y: cy },
    bottom: { x: cx, y: cy + R },
    left: { x: cx - R, y: cy },
  };
  const diamond = (k: number) =>
    `${cx},${cy - R * k} ${cx + R * k},${cy} ${cx},${cy + R * k} ${cx - R * k},${cy}`;

  let shape: null | { top: number; right: number; bottom: number; left: number } = null;
  if (style) {
    const { check, bluff } = styleAxes(style);
    const len = (v: number) => R * (0.14 + 0.86 * v);
    shape = { top: len(check), bottom: len(1 - check), right: len(bluff), left: len(1 - bluff) };
  }
  const corner = style ? CORNERS.find((k) => k.id === style.id) : undefined;

  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));

  return (
    <View
      onLayout={onLayout}
      style={{ height: width ? height : 360 }}
      accessible
      accessibilityLabel={style ? `Play style: ${style.title}. ${style.blurb}` : 'Play style: not enough games yet'}
    >
      {width > 0 && (
        <>
          <Svg width={width} height={height} style={{ position: 'absolute' }}>
            <Defs>
              {shape && (
                <>
                  <LinearGradient id={`tr${id}`} x1={cx} y1={cy - shape.top} x2={cx + shape.right} y2={cy} gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor={fills.top} />
                    <Stop offset="1" stopColor={fills.right} />
                  </LinearGradient>
                  <LinearGradient id={`br${id}`} x1={cx + shape.right} y1={cy} x2={cx} y2={cy + shape.bottom} gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor={fills.right} />
                    <Stop offset="1" stopColor={fills.bottom} />
                  </LinearGradient>
                  <LinearGradient id={`bl${id}`} x1={cx} y1={cy + shape.bottom} x2={cx - shape.left} y2={cy} gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor={fills.bottom} />
                    <Stop offset="1" stopColor={fills.left} />
                  </LinearGradient>
                  <LinearGradient id={`tl${id}`} x1={cx - shape.left} y1={cy} x2={cx} y2={cy - shape.top} gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor={fills.left} />
                    <Stop offset="1" stopColor={fills.top} />
                  </LinearGradient>
                  <RadialGradient id={`core${id}`} cx={cx} cy={cy} r={R * 0.6} gradientUnits="userSpaceOnUse">
                    <Stop offset="0" stopColor="#FFFFFF" stopOpacity={c.scheme === 'light' ? 0.35 : 0.22} />
                    <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
                  </RadialGradient>
                </>
              )}
            </Defs>

            {/* The grid: outline, two dashed rings, and the two axes. */}
            <Polygon points={diamond(1)} fill="none" stroke={c.hairlineStrong} strokeWidth={1} />
            <Polygon points={diamond(2 / 3)} fill="none" stroke={c.hairlineStrong} strokeWidth={1} strokeDasharray="3 4" />
            <Polygon points={diamond(1 / 3)} fill="none" stroke={c.hairlineStrong} strokeWidth={1} strokeDasharray="3 4" />
            <Line x1={tip.top.x} y1={tip.top.y} x2={tip.bottom.x} y2={tip.bottom.y} stroke={c.hairlineStrong} strokeWidth={1} />
            <Line x1={tip.left.x} y1={tip.left.y} x2={tip.right.x} y2={tip.right.y} stroke={c.hairlineStrong} strokeWidth={1} />

            {shape && corner && (
              <>
                {/* From the edge of the shape out to the player's corner. */}
                {(() => {
                  const a = corner.top ? shape.top : shape.bottom;
                  const b = corner.left ? shape.left : shape.right;
                  const t = (a * b) / (a + b);
                  return (
                    <Line
                      x1={cx + (corner.left ? -t : t)}
                      y1={cy + (corner.top ? -t : t)}
                      x2={corner.left ? 48 : width - 48}
                      y2={corner.top ? PILL_H / 2 : height - PILL_H / 2}
                      stroke={cornerColor(corner.top, corner.left)}
                      strokeWidth={2}
                    />
                  );
                })()}
                <Polygon points={`${cx},${cy} ${cx},${cy - shape.top} ${cx + shape.right},${cy}`} fill={`url(#tr${id})`} />
                <Polygon points={`${cx},${cy} ${cx + shape.right},${cy} ${cx},${cy + shape.bottom}`} fill={`url(#br${id})`} />
                <Polygon points={`${cx},${cy} ${cx},${cy + shape.bottom} ${cx - shape.left},${cy}`} fill={`url(#bl${id})`} />
                <Polygon points={`${cx},${cy} ${cx - shape.left},${cy} ${cx},${cy - shape.top}`} fill={`url(#tl${id})`} />
                <Polygon
                  points={`${cx},${cy - shape.top} ${cx + shape.right},${cy} ${cx},${cy + shape.bottom} ${cx - shape.left},${cy}`}
                  fill={`url(#core${id})`}
                />
              </>
            )}
          </Svg>

          {/* What each end of the map means. */}
          <AxisLabel title="Checks" sub="Calls bets out" color={ends.top} style={{ left: 0, right: 0, top: tip.top.y - 6 - LABEL_H, alignItems: 'center' }} />
          <AxisLabel title="Raises" sub="Bets higher" color={ends.bottom} style={{ left: 0, right: 0, top: tip.bottom.y + 6, alignItems: 'center' }} />
          <AxisLabel title="Honest" sub="Bets hold up" color={ends.left} style={{ left: 0, width: cx - R - 6, top: cy - LABEL_H / 2, alignItems: 'flex-start' }} />
          <AxisLabel title="Bluffs" sub="Gets caught" color={ends.right} style={{ right: 0, width: cx - R - 6, top: cy - LABEL_H / 2, alignItems: 'flex-end' }} />

          {CORNERS.map((k) => {
            const active = corner?.id === k.id;
            return (
              <View
                key={k.id}
                style={[
                  styles.pill,
                  k.top ? { top: 0 } : { bottom: 0 },
                  k.left ? { left: 0 } : { right: 0 },
                  active && { backgroundColor: cornerColor(k.top, k.left), borderColor: 'transparent' },
                ]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]} numberOfLines={1}>
                  {k.title}
                </Text>
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}

function AxisLabel({ title, sub, color, style }: { title: string; sub: string; color: string; style: object }) {
  const styles = useStyles();
  return (
    <View style={[styles.axis, style]} pointerEvents="none">
      <Text style={[styles.axisTitle, { color }]}>{title}</Text>
      <Text style={styles.axisSub} numberOfLines={1}>{sub}</Text>
    </View>
  );
}

const useStyles = createStyles((c) => ({
  axis: {
    position: 'absolute',
    height: LABEL_H,
    justifyContent: 'center',
  },
  axisTitle: {
    fontSize: theme.font.label,
    fontWeight: '600',
  },
  axisSub: {
    fontSize: theme.font.small,
    color: c.textMuted,
  },
  pill: {
    position: 'absolute',
    height: PILL_H,
    paddingHorizontal: 12,
    borderRadius: PILL_H / 2,
    borderWidth: 1,
    borderColor: c.hairlineStrong,
    backgroundColor: c.surface,
    justifyContent: 'center',
  },
  pillText: {
    fontSize: 13,
    fontWeight: '500',
    color: c.textMuted,
  },
  pillTextActive: {
    fontWeight: '600',
    color: c.onPrimary,
  },
}));

export default StyleMap;
