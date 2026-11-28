/**
 * Choose a Training game from the home screen: continue the saved one, or start
 * a full game or a mini game against 1 to 7 bots.
 */
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Button, PressableScale } from '@/components/ui/Button';
import { Appear } from '@/components/ui/motion';
import { theme, elevation, tabularNums } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { createLocalStore, num, useLocalStore } from '@/utils/localStore';
import {
  canContinue,
  clampBots,
  DEFAULT_BOTS,
  MAX_BOTS,
  MIN_BOTS,
  SavedTraining,
  TrainingMode,
} from './session';

/** The bot count picked last time. */
const botsStore = createLocalStore('training.bots', (raw) => clampBots(num(raw, DEFAULT_BOTS)));

interface TrainingSheetProps {
  visible: boolean;
  onClose: () => void;
  save: SavedTraining | null;
  onContinue: () => void;
  onStart: (mode: TrainingMode, bots: number) => void;
}

/** One line about the saved game, e.g. "Deal 7 · 3 of 4 players left". */
export function describe(save: SavedTraining): string {
  const seats = save.game.seats;
  const left = seats.filter((s) => !s.out).length;
  const kind = save.options.mode === 'mini' ? 'Mini game' : 'Full game';
  return `${kind} · deal ${save.game.deal_no} · ${left} of ${seats.length} players left`;
}

export function TrainingSheet({ visible, onClose, save, onContinue, onStart }: TrainingSheetProps) {
  const styles = useStyles();
  const c = useColors();
  const bots = useLocalStore(botsStore);
  const saved = canContinue(save) ? save : null;

  const option = (mode: TrainingMode, title: string, text: string, icon: keyof typeof MaterialIcons.glyphMap) => (
    <PressableScale
      onPress={() => onStart(mode, bots)}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${text}`}
      style={styles.option}
    >
      <View style={styles.optionIcon}>
        <MaterialIcons name={icon} size={20} color={c.text} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionText}>{text}</Text>
      </View>
      <MaterialIcons name="chevron-right" size={20} color={c.textFaint} />
    </PressableScale>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <Appear from={{ scale: 0.96 }} duration={220} style={styles.sheet}>
          <Text style={styles.title}>Training</Text>
          <Text style={styles.description}>
            You against bots, on this phone. There's no timer, so take as long as you like. Your game is saved, even
            if you close the app.
          </Text>

          {saved && (
            <View style={styles.continue}>
              <Button label="Continue your game" onPress={onContinue} detail={describe(saved)} />
              <Text style={styles.note}>Starting a new game below ends this one.</Text>
            </View>
          )}

          <View style={styles.botsRow}>
            <Text style={styles.botsLabel}>Bots</Text>
            <PressableScale
              onPress={() => botsStore.set(clampBots(bots - 1))}
              disabled={bots <= MIN_BOTS}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Fewer bots"
              style={[styles.stepper, bots <= MIN_BOTS && styles.stepperDisabled]}
            >
              <MaterialIcons name="remove" size={18} color={c.text} />
            </PressableScale>
            <Text style={[styles.botsCount, tabularNums]} accessibilityLiveRegion="polite">
              {bots}
            </Text>
            <PressableScale
              onPress={() => botsStore.set(clampBots(bots + 1))}
              disabled={bots >= MAX_BOTS}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="More bots"
              style={[styles.stepper, bots >= MAX_BOTS && styles.stepperDisabled]}
            >
              <MaterialIcons name="add" size={18} color={c.text} />
            </PressableScale>
          </View>

          <View style={styles.options}>
            {option('full', 'Full game', 'Start from the first deal, with everyone on 1 card.', 'play-arrow')}
            {option('mini', 'Mini game', 'Jump into a random point partway through a game.', 'shuffle')}
          </View>

          <Button label="Cancel" variant="ghost" onPress={onClose} style={{ marginTop: 8 }} />
        </Appear>
      </View>
    </Modal>
  );
}

const useStyles = createStyles((c) => ({
  overlay: {
    flex: 1,
    backgroundColor: c.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    borderRadius: theme.radius.xl,
    padding: 20,
    backgroundColor: c.surfaceRaised,
    borderWidth: 1,
    borderColor: c.hairline,
    ...(elevation('raised', c.scheme) as object),
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: c.text,
  },
  description: {
    fontSize: theme.font.body,
    lineHeight: 20,
    color: c.textMuted,
    marginTop: 6,
    marginBottom: 16,
  },
  continue: {
    marginBottom: 16,
  },
  note: {
    fontSize: theme.font.small,
    color: c.textMuted,
    marginTop: 8,
    textAlign: 'center',
  },
  botsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  botsLabel: {
    flex: 1,
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  botsCount: {
    minWidth: 20,
    textAlign: 'center',
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  stepper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.hairlineStrong,
  },
  stepperDisabled: {
    opacity: 0.35,
  },
  options: {
    gap: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: theme.radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.hairline,
  },
  optionIcon: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.hairlineStrong,
  },
  optionTitle: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  optionText: {
    fontSize: theme.font.small,
    lineHeight: 16,
    color: c.textMuted,
    marginTop: 2,
  },
}));
