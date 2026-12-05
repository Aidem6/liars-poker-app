/**
 * Settings during a game: the Appearance and Advanced options of the Settings
 * screen in a sheet, so changing them never leaves the table.
 */
import React from 'react';
import { Text } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { createStyles } from '@/hooks/useThemedStyles';
import { AdvancedSection, AppearanceSection, SectionNote } from './SettingsSections';

export function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel="Settings">
      <Text style={styles.title} accessibilityRole="header">
        Settings
      </Text>
      <AppearanceSection first />
      <AdvancedSection on="sheet" />
      <SectionNote>Changes apply right away and are saved on this device.</SectionNote>
      <Button label="Done" variant="secondary" onPress={onClose} style={styles.done} />
    </BottomSheet>
  );
}

const useStyles = createStyles((c) => ({
  title: {
    fontSize: theme.font.title,
    fontWeight: '600',
    color: c.text,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  done: {
    marginTop: 24,
  },
}));
