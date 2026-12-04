import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { Emoji } from '@/components/ui/Emoji';

/** The player's picture: a 3D emoji standing on its own, chosen in the profile. */
export function Avatar({
  emoji,
  size = 104,
  style,
}: {
  emoji: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Emoji glyph={emoji} size={size} />
    </View>
  );
}

export default Avatar;
