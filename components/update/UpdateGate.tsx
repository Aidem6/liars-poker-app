/**
 * Tells phone players when the server has moved on:
 *  - UpdateGate ("required"): a full screen over the whole app; this version can't play any more.
 *  - UpdateBanner ("available"): a card in the lobby they can close; the game still works.
 * The versions come from the server (MIN_APP_VERSION / LATEST_APP_VERSION).
 */
import { Linking, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useSyncExternalStore } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from 'react-native-elements';
import { useClientState } from '../../socket';
import { useTheme } from '../../app/lib/ThemeContext';
import { Button } from '@/components/ui/Button';
import { APP_VERSION, STORE_URLS, updateNeedHere } from '@/utils/appVersion';

const openStore = async () => {
  for (const url of STORE_URLS) {
    try {
      await Linking.openURL(url);
      return;
    } catch {
      // No store app (e.g. a simulator): try the next address.
    }
  }
};

// Closed until the app restarts, even if the lobby remounts.
let bannerClosed = false;
const closedListeners = new Set<() => void>();
const closedStore = {
  subscribe: (listener: () => void) => {
    closedListeners.add(listener);
    return () => closedListeners.delete(listener);
  },
  get: () => bannerClosed,
  close: () => {
    bannerClosed = true;
    closedListeners.forEach((listener) => listener());
  },
};

export function UpdateGate() {
  const { appVersions } = useClientState();
  const { palette: c } = useTheme();
  const insets = useSafeAreaInsets();

  if (updateNeedHere(appVersions || undefined) === 'required') {
    return (
      <View style={[StyleSheet.absoluteFill, styles.full, { backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Text style={[styles.title, { color: c.text }]}>Please update the app</Text>
        <Text style={[styles.body, { color: c.textMuted }]}>
          The game has changed and this version ({APP_VERSION}) can't join tables any more. Update to keep playing.
          Your seat and stats are kept.
        </Text>
        <Button label="Update" onPress={openStore} style={styles.button} />
      </View>
    );
  }

  return null;
}

export function UpdateBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const { appVersions } = useClientState();
  const { palette: c } = useTheme();
  const closed = useSyncExternalStore(closedStore.subscribe, closedStore.get, closedStore.get);

  if (updateNeedHere(appVersions || undefined) === 'available' && !closed) {
    return (
      <View style={[styles.banner, { backgroundColor: c.surfaceRaised, borderColor: c.hairlineStrong }, style]}>
        <Pressable onPress={openStore} style={styles.bannerText} accessibilityRole="button" accessibilityLabel="Update available. Open the store">
          <Text style={[styles.bannerTitle, { color: c.text }]}>Update available</Text>
          <Text style={[styles.bannerBody, { color: c.textMuted }]}>Tap to get the newest version.</Text>
        </Pressable>
        <Pressable onPress={closedStore.close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
          <Icon name="close" size={20} color={c.textMuted} />
        </Pressable>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  full: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, zIndex: 100 },
  title: { fontSize: 22, fontWeight: '600', textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 21, marginTop: 10, textAlign: 'center', maxWidth: 340 },
  button: { marginTop: 24, alignSelf: 'stretch', maxWidth: 340, width: '100%' },
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth,
  },
  bannerText: { flex: 1 },
  bannerTitle: { fontSize: 15, fontWeight: '600' },
  bannerBody: { fontSize: 13, marginTop: 2 },
});
