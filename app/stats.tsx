/**
 * All of the player's statistics, opened from the profile.
 */
import React from 'react';
import { Alert, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ModalHeader } from '@/components/ui/ModalHeader';
import { StatsSection } from '@/components/profile/StatsSection';
import { theme } from '@/constants/theme';
import { asSheet, createStyles } from '@/hooks/useThemedStyles';
import { resetStats, useStats } from '@/utils/profileStore';

function confirmReset() {
  const title = 'Reset statistics?';
  const message = 'All your numbers go back to zero. This cannot be undone.';
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) resetStats();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Reset', style: 'destructive', onPress: resetStats },
  ]);
}

function StatsScreen() {
  const styles = useStyles();
  const stats = useStats();

  return (
    <SafeAreaView edges={['bottom']} style={styles.page}>
      <ModalHeader title="Statistics" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <StatsSection stats={stats} />
          <Text style={styles.footnote}>Your statistics are saved on this device.</Text>
          {stats.games + stats.deals > 0 && (
            <TouchableOpacity onPress={confirmReset} style={styles.resetButton} accessibilityRole="button">
              <Text style={styles.resetText}>Reset statistics</Text>
            </TouchableOpacity>
          )}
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
    paddingTop: theme.space.sm,
    paddingBottom: 40,
  },
  column: {
    width: '100%',
    maxWidth: theme.maxContentWidth,
    alignSelf: 'center',
  },
  footnote: {
    marginTop: 20,
    fontSize: theme.font.small,
    color: c.textMuted,
    textAlign: 'center',
  },
  resetButton: {
    alignSelf: 'center',
    marginTop: 8,
    padding: 12,
  },
  resetText: {
    fontSize: theme.font.small,
    fontWeight: '600',
    color: c.red,
  },
}));

export default asSheet(StatsScreen);
