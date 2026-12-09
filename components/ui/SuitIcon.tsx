/**
 * A card suit drawn as a shape. Browsers draw ♥ ♦ ♣ ♠ with whatever font they
 * find, and many of those make them tiny, so the web version of the app uses
 * this instead of the text glyph to keep them the same size everywhere.
 */
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

const SHAPES: Record<string, React.ReactNode> = {
  '♥': <Path d="M50 92C22 70 2 52 2 31 2 15 14 4 28 4c10 0 18 6 22 14 4-8 12-14 22-14 14 0 26 11 26 27 0 21-20 39-48 61Z" />,
  '♦': <Path d="M50 2 88 50 50 98 12 50Z" />,
  '♠': (
    <Path d="M50 2C38 22 2 38 2 62c0 15 11 25 25 25 9 0 16-4 20-10-1 10-5 16-13 21h32c-8-5-12-11-13-21 4 6 11 10 20 10 14 0 25-10 25-25C98 38 62 22 50 2Z" />
  ),
  '♣': (
    <>
      <Circle cx={50} cy={27} r={23} />
      <Circle cx={25} cy={60} r={23} />
      <Circle cx={75} cy={60} r={23} />
      <Path d="M40 40h20v20H40Z" />
      <Path d="M46 58c0 18-4 30-13 40h34c-9-10-13-22-13-40Z" />
    </>
  ),
};

/** `size` is the font size the glyph would have had; the box keeps the glyph's line height. */
export function SuitIcon({ suit, size, lineHeight, color }: { suit: string; size: number; lineHeight: number; color: string }) {
  const shape = SHAPES[suit];
  if (!shape) return null;
  const ink = Math.round(size * 0.82);
  return (
    <View style={{ height: lineHeight, justifyContent: 'center' }} accessible accessibilityLabel={suit}>
      <Svg width={ink} height={ink} viewBox="0 0 100 100" fill={color}>
        {shape}
      </Svg>
    </View>
  );
}
