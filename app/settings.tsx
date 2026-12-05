/**
 * Settings, opened from the profile and the home menu. Everything here is
 * saved on this device. A game opens the same Appearance and Advanced options
 * in a sheet (components/settings/SettingsSheet).
 */
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { theme, tabularNums } from '@/constants/theme';
import { createStyles } from '@/hooks/useThemedStyles';
import { APP_VERSION } from '@/utils/appVersion';
import {
  AdvancedSection,
  AppearanceSection,
  Group,
  LinkRow,
  SectionLabel,
  SectionNote,
} from '@/components/settings/SettingsSections';

export default function SettingsScreen() {
  const styles = useStyles();

  return (
    <SafeAreaView edges={['bottom']} style={styles.page}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.column}>
          <AppearanceSection first />

          <SectionLabel>Help</SectionLabel>
          <Group>
            <LinkRow icon="help-outline" label="How to play" onPress={() => router.push('/how-to-play')} />
            <LinkRow icon="privacy-tip" label="Privacy policy" onPress={() => router.push('/privacy-policy')} />
            <LinkRow icon="favorite-border" label="Credits" onPress={() => router.push('/credits')} />
          </Group>

          <AdvancedSection />
          <SectionNote>Settings are saved on this device.</SectionNote>

          {!!APP_VERSION && <Text style={[styles.version, tabularNums]}>Version {APP_VERSION}</Text>}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createStyles((c, l) => ({
  page: {
    flex: 1,
    backgroundColor: c.bg,
  },
  scroll: {
    paddingHorizontal: l.g,
    paddingTop: 8,
    paddingBottom: 40,
  },
  column: {
    width: '100%',
    maxWidth: theme.maxContentWidth,
    alignSelf: 'center',
  },
  version: {
    marginTop: 32,
    fontSize: theme.font.small,
    color: c.textFaint,
    textAlign: 'center',
  },
}));
