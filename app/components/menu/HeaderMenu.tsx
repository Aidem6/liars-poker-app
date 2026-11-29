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
import { useTheme } from '@/app/lib/ThemeContext';
import { GUTTERS, type DarkStyle, type ThemeMode } from '@/utils/themeStorage';

const APPEARANCE: Array<{ mode: ThemeMode; label: string }> = [
  { mode: 'system', label: 'Auto' },
  { mode: 'light', label: 'Light' },
  { mode: 'dark', label: 'Dark' },
];

const DARK_STYLES: Array<{ style: DarkStyle; label: string }> = [
  { style: 'default', label: 'Default' },
  { style: 'black', label: 'Super dark' },
];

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
  const { themeMode, setThemeMode, darkStyle, setDarkStyle, gutter, setGutter } = useTheme();
  const [showAdvanced, setShowAdvanced] = useState(false);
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
            <SettingRow
              icon="contrast"
              label="Appearance"
              options={APPEARANCE.map(({ mode, label }) => ({ value: mode, label }))}
              value={themeMode}
              onChange={(mode) => {
                handleHaptic();
                setThemeMode(mode);
              }}
              trailing={
                <TouchableOpacity
                  onPress={() => {
                    handleHaptic();
                    setShowAdvanced((v) => !v);
                  }}
                  style={[styles.advancedButton, showAdvanced && styles.segmentSelected]}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Advanced appearance settings"
                  accessibilityState={{ expanded: showAdvanced }}
                >
                  <Icon name="tune" size={18} color={showAdvanced ? c.text : c.textMuted} />
                </TouchableOpacity>
              }
            />
            {showAdvanced && (
              <SettingRow
                icon="dark-mode"
                label="Dark mode"
                options={DARK_STYLES.map(({ style, label }) => ({ value: style, label }))}
                value={darkStyle}
                onChange={(style) => {
                  handleHaptic();
                  setDarkStyle(style);
                }}
              />
            )}
            {showAdvanced && (
              <SettingRow
                icon="border-outer"
                label="Side margins"
                options={GUTTERS.map((value) => ({ value, label: String(value), a11y: `${value} points` }))}
                value={gutter}
                onChange={(value) => {
                  handleHaptic();
                  setGutter(value);
                }}
              />
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

/** A setting in the menu: its name on one line, the choices across the full width below. */
function SettingRow<T extends string | number>({
  icon,
  label,
  options,
  value,
  onChange,
  trailing,
}: {
  icon: string;
  label: string;
  options: Array<{ value: T; label: string; a11y?: string }>;
  value: T;
  onChange: (value: T) => void;
  trailing?: React.ReactNode;
}) {
  const styles = useStyles();
  const c = useColors();
  return (
    // Swallows taps between the segments so they don't close the menu.
    <View style={[styles.setting, styles.menuItemDivider]} onStartShouldSetResponder={() => true}>
      <View style={styles.settingHead}>
        <Icon name={icon} size={20} color={c.textMuted} />
        <Text style={styles.menuLabel}>{label}</Text>
        {trailing}
      </View>
      <View style={styles.segments} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <TouchableOpacity
              key={String(option.value)}
              onPress={() => {
                if (!selected) onChange(option.value);
              }}
              style={[styles.segment, selected && styles.segmentSelected]}
              accessibilityRole="radio"
              accessibilityLabel={option.a11y}
              accessibilityState={{ selected }}
            >
              <Text style={[styles.segmentLabel, selected && styles.segmentLabelSelected]} numberOfLines={1}>
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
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
  setting: {
    paddingTop: 12,
    paddingBottom: 14,
    gap: 10,
  },
  settingHead: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    gap: 12,
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    color: c.text,
  },
  segments: {
    flexDirection: 'row',
    padding: 2,
    borderRadius: theme.radius.sm,
    backgroundColor: c.control,
  },
  segment: {
    flex: 1,
    minHeight: 32,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: theme.radius.sm - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSelected: {
    backgroundColor: c.scheme === 'light' ? c.surface : c.surfaceActive,
    ...(c.scheme === 'light' ? (elevation('card', 'light') as object) : null),
  },
  advancedButton: {
    width: 32,
    height: 32,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.control,
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: c.textMuted,
  },
  segmentLabelSelected: {
    color: c.text,
  },
}));
