/**
 * Settings, opened from the profile and the home menu. Everything here is
 * saved on this device. A game opens the same Appearance and Advanced options
 * in a sheet (components/settings/SettingsSheet).
 */
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ModalHeader } from '@/components/ui/ModalHeader';
import { router } from 'expo-router';
import { theme, tabularNums } from '@/constants/theme';
import { asSheet, createStyles } from '@/hooks/useThemedStyles';
import { APP_VERSION } from '@/utils/appVersion';
import { useGameClient } from '@/socket';
import { errorText } from '@/net/protocol';
import {
  AdvancedSection,
  AppearanceSection,
  Group,
  LinkRow,
  SectionLabel,
  SectionNote,
} from '@/components/settings/SettingsSections';

function SettingsScreen() {
  const styles = useStyles();
  const client = useGameClient();
  const [startingBots, setStartingBots] = useState(false);

  /** A table where only bots play, to watch how they bet (and to check the game runs). */
  const watchBots = async () => {
    if (startingBots) return;
    setStartingBots(true);
    const reply = await client.watchBots(4);
    setStartingBots(false);
    if (reply.ok) {
      if (router.canDismiss()) router.dismissAll();
      router.push(`/game?roomId=${reply.room_id}`);
    }
    else alert(errorText(reply.error));
  };

  return (
    <SafeAreaView edges={['bottom']} style={styles.page}>
      <ModalHeader title="Settings" />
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

          <SectionLabel>Bots</SectionLabel>
          <Group>
            <LinkRow
              icon="smart-toy"
              label={startingBots ? 'Starting a bot match…' : 'Watch bots play'}
              onPress={watchBots}
            />
          </Group>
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

export default asSheet(SettingsScreen);
