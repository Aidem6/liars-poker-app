import React from 'react';
import { Image, ImageStyle, StyleProp, Text } from 'react-native';
import { Image as MovingImage } from 'expo-image';
import { animatedEmojiImage, emojiImage } from '@/utils/emojiArt';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * One emoji, drawn as a 3D picture so it looks the same on every phone.
 * A glyph without a picture falls back to the system emoji at the same size.
 * With `animated`, a glyph that has a moving picture plays it (still picture
 * when the player has asked for less motion).
 * Decorative: give the label to the button or row around it.
 */
export function Emoji({
  glyph,
  size,
  animated = false,
  style,
}: {
  glyph: string;
  size: number;
  animated?: boolean;
  style?: StyleProp<ImageStyle>;
}) {
  const reduced = useReducedMotion();
  const moving = animated && !reduced ? animatedEmojiImage(glyph) : undefined;
  if (moving) {
    // React Native's own Image only animates GIF on iOS; expo-image plays animated WebP everywhere.
    return (
      <MovingImage
        source={moving as any}
        style={[{ width: size, height: size }, style] as any}
        contentFit="contain"
        autoplay
        accessible={false}
      />
    );
  }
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
