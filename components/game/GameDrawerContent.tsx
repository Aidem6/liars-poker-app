import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, ScrollView } from 'react-native';
import { Icon } from 'react-native-elements';
import { theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { Button } from '@/components/ui/Button';
import * as Haptics from 'expo-haptics';

interface GameDrawerContentProps {
  roomName: string;
  isCreator: boolean;
  currentRoomId: string;
  onLeaveRoom: () => void;
  onDeleteRoom: () => void;
  /** Text of the leave button (default "Leave room"). */
  leaveLabel?: string;
  /** Shows a "Back to home" button that keeps your place (Training). */
  onBack?: () => void;
  /** Opens the Settings sheet (appearance, table view). */
  onOpenSettings?: () => void;
  onClose?: () => void;
  isCloseable?: boolean;
  onOpenFeedback?: () => void;
  onOpenBugReport?: () => void;
  onOpenInstructions?: () => void;
  /** Report or block someone at the table. */
  onOpenReport?: () => void;
  /** Shows the room code and QR code so more people can come (friends' rooms). */
  onOpenInvite?: () => void;
}

export default function GameDrawerContent({
  roomName,
  isCreator,
  currentRoomId,
  onLeaveRoom,
  onDeleteRoom,
  leaveLabel = 'Leave room',
  onBack,
  onOpenSettings,
  onClose,
  isCloseable = false,
  onOpenFeedback,
  onOpenBugReport,
  onOpenInstructions,
  onOpenReport,
  onOpenInvite,
}: GameDrawerContentProps) {
  const styles = useStyles();
  const c = useColors();
  const handleHaptic = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const row = (icon: string, label: string, onPress: () => void, iconType?: string) => (
    <TouchableOpacity
      style={styles.menuItem}
      onPress={() => {
        handleHaptic();
        onPress();
      }}
    >
      <Icon name={icon} type={iconType} size={20} color={c.textMuted} />
      <Text style={styles.menuLabel}>{label}</Text>
      <Icon name="chevron-right" size={20} color={c.textFaint} />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Room</Text>
        <Text style={styles.roomName} numberOfLines={1}>{roomName}</Text>
      </View>

      <ScrollView style={styles.menuItems} contentContainerStyle={styles.menuContent}>
        {onOpenInvite && row('person-add-alt', 'Invite players', onOpenInvite)}
        {onOpenSettings && row('settings', 'Settings', onOpenSettings)}
        {onOpenInstructions && row('help-outline', 'How to play', onOpenInstructions)}
        {onOpenFeedback && row('chat-bubble-outline', 'Send feedback', onOpenFeedback)}
        {onOpenBugReport && row('bug-outline', 'Report a bug', onOpenBugReport, 'material-community')}
        {onOpenReport && row('flag-outline', 'Report a player', onOpenReport, 'material-community')}
      </ScrollView>

      <View style={styles.footer}>
        {onBack && <Button label="Back to home" variant="secondary" onPress={onBack} />}
        <Button
          label={leaveLabel}
          variant="danger"
          onPress={onLeaveRoom}
        />
        {isCloseable && onClose && (
          <Button
            label="Close menu"
            variant="secondary"
            onPress={() => {
              handleHaptic();
              onClose();
            }}
          />
        )}
      </View>
    </View>
  );
}

const useStyles = createStyles((c, l) => ({
  container: {
    flex: 1,
    backgroundColor: c.bg,
  },
  header: {
    paddingHorizontal: l.e(20),
    paddingTop: 24,
    paddingBottom: 16,
  },
  eyebrow: {
    fontSize: theme.font.small,
    color: c.textMuted,
  },
  roomName: {
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: c.text,
    marginTop: 2,
  },
  menuItems: {
    flex: 1,
  },
  menuContent: {
    paddingHorizontal: l.e(20),
    paddingBottom: 20,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    gap: 12,
  },
  menuLabel: {
    fontSize: 16,
    color: c.text,
    flex: 1,
  },
  footer: {
    paddingHorizontal: l.e(20),
    paddingTop: 12,
    paddingBottom: 16,
    gap: 8,
  },
}));
