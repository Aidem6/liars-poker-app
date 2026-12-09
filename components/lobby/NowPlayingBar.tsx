/**
 * A bar that sits just above the bottom tabs, like a music app's "now playing"
 * bar, whenever there is a game to get back to: a live table where the player
 * still has a seat, a friends' room the player just walked out of, or a saved
 * training game. The live table wins, since real players are waiting there.
 */
import React from 'react';
import { Platform, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { PressableScale } from '@/components/ui/Button';
import { PlayingCard } from '@/components/ui/PlayingCard';
import { Appear } from '@/components/ui/motion';
import { theme, elevation } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { useClientState, useGameClient } from '@/socket';
import { useLocalStore } from '@/utils/localStore';
import { UsernameStorage } from '@/utils/usernameStorage';
import { canContinue, trainingClient, trainingSave } from '@/training/session';
import { describe } from '@/training/TrainingSheet';
import { pb } from '@/app/lib/pocketbase';


export function NowPlayingBar() {
  const styles = useStyles();
  const c = useColors();
  const net = useClientState();
  const client = useGameClient();
  const training = useLocalStore(trainingSave);

  const liveId = net.seated ? net.serverRoomId : null;
  const live = liveId ? net.rooms.find((room) => room.id === liveId) : undefined;
  // Watching a room from Home still counts as being there, so only offer the way back once out of it.
  const left = !liveId && !net.serverRoomId ? net.leftRoom : null;
  const hasTraining = canContinue(training);
  if (!liveId && !left && !hasTraining) return null;

  const tap = () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const openLive = () => {
    tap();
    router.push(`/game?roomId=${liveId}`);
  };

  const openTraining = async () => {
    tap();
    const account = pb.authStore.isValid ? (pb.authStore.model as { username?: string } | null)?.username : undefined;
    trainingClient.setName(account || (await UsernameStorage.getUsername()) || '');
    router.push('/training');
  };

  const openLeft = () => {
    tap();
    router.push(`/game?roomId=${left!.id}`);
  };

  const item = liveId
    ? {
        key: `live-${liveId}`,
        // A face-up card for a live table, the player's card back for training.
        card: <PlayingCard rank="A" suit="♥" size="md" />,
        title: live?.name || net.serverRoomName || `Table ${liveId}`,
        detail: live ? `${live.playerCount}/${live.maxPlayers} players · your seat is kept` : 'Your seat is kept',
        live: true,
        action: 'Return to your table',
        onPress: openLive,
        onDismiss: undefined as (() => void) | undefined,
      }
    : left
    ? {
        key: `left-${left.id}`,
        card: <PlayingCard rank="A" suit="♥" size="md" />,
        title: left.name || `Room ${left.id}`,
        detail: 'You left · tap to go back in',
        live: false,
        action: 'Go back to the room you left',
        onPress: openLeft,
        onDismiss: () => client.forgetLeftRoom(),
      }
    : {
        key: 'training',
        card: <PlayingCard variant="back" size="md" />,
        title: 'Training game',
        detail: describe(training!),
        live: false,
        action: 'Continue your training game',
        onPress: openTraining,
        onDismiss: undefined as (() => void) | undefined,
      };

  return (
    <View style={styles.wrap}>
      <Appear key={item.key} from={{ translateY: 10, blur: 4 }} duration={260}>
        <PressableScale
          onPress={item.onPress}
          style={styles.bar}
          accessibilityRole="button"
          accessibilityLabel={`${item.action}. ${item.title}, ${item.detail}`}
        >
          <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {item.card}
          </View>
          <View style={styles.text}>
            <Text style={styles.title} numberOfLines={1}>
              {item.title}
            </Text>
            <View style={styles.detailRow}>
              {item.live && <View style={[styles.dot, { backgroundColor: c.green }]} />}
              <Text style={styles.detail} numberOfLines={1}>
                {item.live ? 'Live · ' : ''}
                {item.detail}
              </Text>
            </View>
          </View>
          {item.onDismiss && (
            <PressableScale
              onPress={item.onDismiss}
              hitSlop={8}
              style={styles.dismiss}
              accessibilityRole="button"
              accessibilityLabel="Hide"
            >
              <MaterialIcons name="close" size={20} color={c.textMuted} />
            </PressableScale>
          )}
          <View style={styles.play}>
            <MaterialIcons name="play-arrow" size={26} color={c.onPrimary} />
          </View>
        </PressableScale>
      </Appear>
    </View>
  );
}

const useStyles = createStyles((c, l) => ({
  wrap: {
    width: '100%',
    maxWidth: theme.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Math.max(8, l.e(8)),
    paddingBottom: 8,
    backgroundColor: 'transparent',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 8,
    paddingRight: 10,
    borderRadius: 16,
    backgroundColor: c.surfaceActive,
    borderWidth: 1,
    borderColor: c.hairline,
    ...(elevation('raised', c.scheme) as object),
  },
  art: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.hairline,
  },
  text: {
    flex: 1,
  },
  title: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  detail: {
    flexShrink: 1,
    fontSize: 13,
    color: c.textMuted,
  },
  dismiss: {
    width: 32,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.primary,
  },
}));
