/**
 * Invite people while a game is on: the room code, QR code and link from the
 * waiting room, in a sheet. Whoever joins watches this game and can take a
 * seat in the next one.
 */
import React from 'react';
import { Text } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { theme } from '@/constants/theme';
import { createStyles } from '@/hooks/useThemedStyles';
import InviteCard from './InviteCard';

export function InviteSheet({
  visible,
  onClose,
  code,
  roomName,
}: {
  visible: boolean;
  onClose: () => void;
  code: string;
  roomName: string;
}) {
  const styles = useStyles();
  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel="Invite players">
      <Text style={styles.title} accessibilityRole="header">
        Invite players
      </Text>
      <Text style={styles.text}>They watch this game and can join the next one.</Text>
      <InviteCard code={code} roomName={roomName} />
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
  },
  text: {
    fontSize: theme.font.body,
    lineHeight: 20,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16,
  },
  done: {
    marginTop: 24,
  },
}));
