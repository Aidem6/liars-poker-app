/**
 * The web title bar of a page that opens as a modal (the profile's Settings,
 * Emotes, Cards and Statistics). On iPhone and Android these pages use the
 * system modal and its own title bar (see modalOptions in app/_layout.tsx), but
 * the router draws no header for a modal on the web, so there the page draws
 * this one: the title in the middle and a close button on the left.
 */
import React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { SymbolView } from 'expo-symbols';
import { createStyles, useColors } from '@/hooks/useThemedStyles';

/** Closes the modal, or goes to the profile when the page was opened from a link. */
export const closeModal = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

/** iOS 26 puts header buttons on glass, so the plain cross is enough there. */
export const glassHeader = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26;

/**
 * The close button for the system title bar of a modal on iPhone and Android.
 * On iPhone it is the system's own SF Symbol: a plain cross on the glass of
 * iOS 26, the grey filled circle of the system sheets before that.
 */
export function ModalCloseButton({ title, color }: { title: string; color: string }) {
  return (
    <Pressable
      onPress={closeModal}
      hitSlop={10}
      // On iOS 26 the glass circle is laid around this view from its leading
      // edge, so the view fills the circle and centres the cross itself.
      style={glassHeader ? { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' } : undefined}
      accessibilityRole="button"
      accessibilityLabel={`Close ${title.toLowerCase()}`}
    >
      {Platform.OS === 'ios' ? (
        glassHeader ? (
          <SymbolView name="xmark" weight="semibold" tintColor={color} style={{ width: 17, height: 17 }} />
        ) : (
          <SymbolView
            name="xmark.circle.fill"
            type="hierarchical"
            tintColor={color}
            style={{ width: 30, height: 30 }}
          />
        )
      ) : (
        <MaterialIcons name="close" size={24} color={color} />
      )}
    </Pressable>
  );
}

export function ModalHeader({ title }: { title: string }) {
  const styles = useStyles();
  const c = useColors();
  if (Platform.OS !== 'web') return null;
  return (
    <View style={styles.bar}>
      <Pressable
        onPress={closeModal}
        hitSlop={8}
        style={styles.close}
        accessibilityRole="button"
        accessibilityLabel={`Close ${title.toLowerCase()}`}
      >
        <MaterialIcons name="close" size={24} color={c.textMuted} />
      </Pressable>
      <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {/* Balances the close button so the title stays centred. */}
      <View style={styles.close} />
    </View>
  );
}

const useStyles = createStyles((c, l) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: Math.max(4, l.g - 10),
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '600',
    color: c.text,
  },
}));
