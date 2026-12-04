import React from 'react';
import { Image, ImageStyle, StyleProp, Text } from 'react-native';
import { emojiImage } from '@/utils/emojiArt';

/**
 * One emoji, drawn as a 3D picture so it looks the same on every phone.
 * A glyph without a picture falls back to the system emoji at the same size.
 * Decorative: give the label to the button or row around it.
 */
export function Emoji({ glyph, size, style }: { glyph: string; size: number; style?: StyleProp<ImageStyle> }) {
  const source = emojiImage(glyph);
  if (source) {
    return (
      <Image
        source={source}
        style={[{ width: size, height: size }, style]}
        resizeMode="contain"
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
    );
  }
  return (
    <Text
      style={{ fontSize: size * 0.82, lineHeight: size, width: size, textAlign: 'center' }}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {glyph}
    </Text>
  );
}

export default Emoji;
