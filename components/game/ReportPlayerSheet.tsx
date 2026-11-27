/**
 * Report someone at the table to the admin, and block them (App Store
 * guideline 1.2). Blocking hides their name and reactions on this phone.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { gameClient } from '@/net/client';
import { errorText, ReportReason } from '@/net/protocol';
import { block, blockedStore, unblock } from '@/utils/blocking';
import { useLocalStore } from '@/utils/localStore';

const REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'offensive_name', label: 'Offensive name' },
  { value: 'abusive_reactions', label: 'Rude reactions' },
  { value: 'cheating', label: 'Cheating or teaming up' },
  { value: 'other', label: 'Something else' },
];

export interface ReportablePlayer {
  id: string;
  /** The name as the server sent it, so a blocked player can still be told apart here. */
  name: string;
}

export function ReportPlayerSheet({
  visible,
  onClose,
  players,
  playerId,
}: {
  visible: boolean;
  onClose: () => void;
  /** Everyone else in the room (no bots). */
  players: ReportablePlayer[];
  /** Opened from a player's row: that player, already chosen. */
  playerId?: string | null;
}) {
  const styles = useStyles();
  const c = useColors();
  const blocked = useLocalStore(blockedStore);
  const [target, setTarget] = useState<string | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTarget(playerId ?? (players.length === 1 ? players[0].id : null));
    setReason(null);
    setAlsoBlock(true);
    setError(null);
    setSent(false);
  }, [visible]);

  const chosen = players.find((p) => p.id === target);
  const isBlocked = !!chosen && blocked.some((p) => p.id === chosen.id);

  const send = async () => {
    if (!chosen || !reason || sending) return;
    setSending(true);
    setError(null);
    const reply = await gameClient.reportPlayer(chosen.id, reason);
    setSending(false);
    if (!reply.ok && reply.error !== 'already_reported') {
      setError(errorText(reply.error));
      return;
    }
    if (alsoBlock) block({ id: chosen.id, name: chosen.name });
    setSent(true);
  };

  const radio = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      style={[styles.option, selected && styles.optionSelected]}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]} numberOfLines={1}>
        {label}
      </Text>
      <View style={[styles.dot, selected && styles.dotSelected]} />
    </Pressable>
  );

  let body: React.ReactNode;
  if (sent) {
    body = (
      <>
        <Text style={styles.title} accessibilityRole="header">Thanks for telling us</Text>
        <Text style={styles.body}>
          {`We'll look at ${chosen?.name ?? 'this player'} soon.`}
          {alsoBlock ? " You won't see their name or reactions anymore." : ''}
        </Text>
        <Button label="Done" onPress={onClose} style={styles.button} />
      </>
    );
  } else if (!players.length) {
    body = (
      <>
        <Text style={styles.title} accessibilityRole="header">Report a player</Text>
        <Text style={styles.body}>There's no one else at this table.</Text>
        <Button label="Close" variant="secondary" onPress={onClose} style={styles.button} />
      </>
    );
  } else {
    body = (
      <>
        <Text style={styles.title} accessibilityRole="header">
          {chosen && playerId ? `Report ${chosen.name}` : 'Report a player'}
        </Text>

        {!playerId && (
          <>
            <Text style={styles.label}>Who?</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Who">
              {players.map((p) => radio(p.id, p.name, p.id === target, () => setTarget(p.id)))}
            </View>
          </>
        )}

        <Text style={styles.label}>What happened?</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="What happened">
          {REASONS.map((r) => radio(r.value, r.label, r.value === reason, () => setReason(r.value)))}
        </View>

        {isBlocked ? (
          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { flex: 1 }]}>You blocked this player.</Text>
            <Pressable onPress={() => chosen && unblock(chosen.id)} hitSlop={10} accessibilityRole="button">
              <Text style={styles.link}>Unblock</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Also block them</Text>
              <Text style={styles.hint}>Hides their name and reactions on your phone.</Text>
            </View>
            <Switch
              value={alsoBlock}
              onValueChange={setAlsoBlock}
              trackColor={{ false: c.surfaceActive, true: c.green }}
              thumbColor="#FFFFFF"
              ios_backgroundColor={c.surfaceActive}
              accessibilityLabel="Also block them"
            />
          </View>
        )}

        {error && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}
        <Button
          label="Send report"
          onPress={send}
          loading={sending}
          disabled={!chosen || !reason}
          style={styles.button}
        />
      </>
    );
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel="Report a player">
      {body}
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
  },
  body: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 23,
    color: c.textSoft,
    textAlign: 'center',
  },
  label: {
    marginTop: 20,
    marginBottom: 8,
    fontSize: theme.font.small,
    fontWeight: '600',
    color: c.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
    marginBottom: 6,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: c.hairline,
    backgroundColor: c.surface,
  },
  optionSelected: {
    borderColor: c.textMuted,
  },
  optionLabel: {
    flex: 1,
    fontSize: theme.font.label,
    color: c.textSoft,
  },
  optionLabelSelected: {
    color: c.text,
    fontWeight: '600',
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: c.textFaint,
  },
  dotSelected: {
    borderWidth: 5,
    borderColor: c.text,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 18,
  },
  toggleLabel: {
    fontSize: theme.font.label,
    color: c.text,
  },
  hint: {
    marginTop: 2,
    fontSize: theme.font.small,
    color: c.textMuted,
  },
  link: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
    textDecorationLine: 'underline',
  },
  error: {
    marginTop: 14,
    fontSize: 13,
    color: c.red,
  },
  button: {
    marginTop: 20,
  },
}));
