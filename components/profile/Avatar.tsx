import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { Emoji } from '@/components/ui/Emoji';

/** The player's picture: a 3D emoji standing on its own, chosen in the profile. */
export function Avatar({
  emoji,
  size = 104,
  animated = false,
  style,
}: {
  emoji: string;
  size?: number;
  /** Play the emoji's moving picture, if it has one. */
  animated?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Emoji glyph={emoji} size={size} animated={animated} />
    </View>
  );
}

export default Avatar;
