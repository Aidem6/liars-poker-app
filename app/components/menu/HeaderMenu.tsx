import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Icon } from 'react-native-elements';
import * as Haptics from 'expo-haptics';
import { theme, elevation } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from '@/app/lib/ThemeContext';

interface HeaderMenuProps {
  onOpenInstructions: () => void;
  onOpenFeedback: () => void;
  onOpenShare: () => void;
}

export function HeaderMenu({ onOpenInstructions, onOpenFeedback, onOpenShare }: HeaderMenuProps) {
  const styles = useStyles();
  const c = useColors();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const { gutter } = useTheme();
  const { width: screenWidth, fontScale } = useWindowDimensions();
  // Grows with larger text sizes, but never past the side margins.
  const menuWidth = Math.min(300 * Math.max(1, fontScale), screenWidth - 2 * gutter);

  const handleHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleMenuToggle = () => {
    handleHaptic();
    setIsMenuOpen(!isMenuOpen);
  };

  const handleMenuItemPress = (action: () => void) => {
    handleHaptic();
    setIsMenuOpen(false);
    action();
  };

  const items: Array<{ icon: string; label: string; action: () => void }> = [
    { icon: 'help-outline', label: 'How to play', action: onOpenInstructions },
    { icon: 'ios-share', label: 'Share app', action: onOpenShare },
    { icon: 'chat-bubble-outline', label: 'Send feedback', action: onOpenFeedback },
    { icon: 'settings', label: 'Settings', action: () => router.push('/settings') },
  ];

  return (
    <View>
      <TouchableOpacity onPress={handleMenuToggle} style={styles.menuButton} accessibilityLabel="Open menu">
        <Icon name="more-horiz" size={24} color={c.textMuted} />
      </TouchableOpacity>

      <Modal
        visible={isMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsMenuOpen(false)}
        statusBarTranslucent
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setIsMenuOpen(false)}
        >
          <View style={[styles.menuContainer, { top: insets.top + 52, width: menuWidth }]}>
            {items.map((item, index) => (
              <TouchableOpacity
                key={item.label}
                style={[styles.menuItem, index > 0 && styles.menuItemDivider]}
                onPress={() => handleMenuItemPress(item.action)}
              >
                <Icon name={item.icon} size={20} color={c.textMuted} />
                <Text style={styles.menuLabel}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const useStyles = createStyles((c, l) => ({
  menuButton: {
    padding: 8,
    marginRight: -8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: c.scrim,
  },
  menuContainer: {
    position: 'absolute',
    right: l.g,
    borderRadius: theme.radius.lg,
    backgroundColor: c.surfaceRaised,
    borderWidth: 1,
    borderColor: c.hairline,
    paddingHorizontal: 14,
    ...(elevation('raised', c.scheme) as object),
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: 12,
  },
  menuItemDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.hairlineStrong,
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    color: c.text,
  },
}));
