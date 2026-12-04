import React, { useState, useEffect } from 'react';
import {
  StatusBar,
  StyleSheet,
  Text,
  View,
  Platform,
  FlatList,
  ListRenderItem,
  TouchableOpacity,
  Pressable,
  Modal,
  useWindowDimensions,
  KeyboardAvoidingView,
  Linking,
  ActivityIndicator,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { theme, elevation, tabularNums } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useClientState, useGameClient } from '@/socket';
import { errorText, RoomSummary } from '@/net/protocol';
import { Icon } from 'react-native-elements';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { JoinRoomSheet } from '@/components/lobby/JoinRoomSheet';
import { Appear, useNewKeys } from '@/components/ui/motion';
import { router, useFocusEffect } from 'expo-router';
import { pb } from '../lib/pocketbase';
import { UsernameStorage } from '@/utils/usernameStorage';
import { nameProblem } from '@/utils/nameFilter';
import { FeedbackModal } from '../components/feedback/FeedbackModal';
import { rulesPromptStore } from '@/utils/tutorial';
import { PlayingCard } from '@/components/ui/PlayingCard';
import { HeaderMenu } from '../components/menu/HeaderMenu';
import { UpdateBanner } from '@/components/update/UpdateGate';
import { ShareCardsModal } from '../components/share/ShareCardsModal';
import { TrainingSheet } from '@/training/TrainingSheet';
import { trainingClient, trainingSave, TrainingMode } from '@/training/session';
import { useLocalStore } from '@/utils/localStore';
import { Avatar } from '@/components/profile/Avatar';
import { EditProfileSheet } from '@/components/profile/EditProfileSheet';
import { PressableScale } from '@/components/ui/Button';
import { updateProfile, useProfile, useStats } from '@/utils/profileStore';
import { rankOf } from '@/utils/stats';
// @ts-ignore
import QRCode from 'react-qr-code';
import { Emoji } from '@/components/ui/Emoji';

type DynamicRoom = RoomSummary;

const WIDE_BREAKPOINT = 768;
/** The lobby is a list, so it may run a little wider than the game column on big screens. */
const WIDE_COLUMN = 600;
const CARD_GAP = 10;
const CARD_HEIGHT = 196;
const TILE_HEIGHT = 112;
const CODE_FONT = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, SFMono-Regular, Menlo, monospace' });

interface ModeCardProps {
  /** A small picture made of the game's own playing cards. */
  art: React.ReactNode;
  title: string;
  text: string;
  onPress: () => void;
  loading?: boolean;
}

/** A playing card turned by some degrees and nudged, for the little pictures on the cards. */
function Tilted({ deg, x = 0, y = 0, children }: { deg: number; x?: number; y?: number; children: React.ReactNode }) {
  return <View style={{ transform: [{ translateX: x }, { translateY: y }, { rotate: `${deg}deg` }] }}>{children}</View>;
}

/** Create room: a fanned hand, with the player's own card back behind. */
function HandArt() {
  return (
    <View style={{ flexDirection: 'row' }}>
      <Tilted deg={-14} x={18} y={10}>
        <PlayingCard variant="back" size="xl" />
      </Tilted>
      <Tilted deg={-2} y={-2}>
        <PlayingCard rank="K" suit="♠" size="xl" />
      </Tilted>
      <Tilted deg={11} x={-18} y={8}>
        <PlayingCard rank="A" suit="♥" size="xl" />
      </Tilted>
    </View>
  );
}

/** Training: one card of yours against a bot's face-down card. */
function TrainingArt() {
  return (
    <View style={{ flexDirection: 'row' }}>
      <Tilted deg={-8}>
        <PlayingCard variant="back" size="md" />
      </Tilted>
      <Tilted deg={7} x={-8} y={2}>
        <PlayingCard rank="Q" suit="♦" size="md" />
      </Tilted>
    </View>
  );
}

/** Join with code: a table code, set like the one in the waiting room. */
function CodeArt() {
  const styles = useStyles();
  return (
    <View style={styles.codeChip}>
      <Text style={styles.codeChipText}>W4K</Text>
    </View>
  );
}

/** Watch how bots play: three face-down hands. */
function BotsArt() {
  return (
    <View style={{ flexDirection: 'row' }}>
      <Tilted deg={-10}>
        <PlayingCard variant="back" size="md" />
      </Tilted>
      <Tilted deg={0} x={-8} y={-2}>
        <PlayingCard variant="back" size="md" />
      </Tilted>
      <Tilted deg={10} x={-16}>
        <PlayingCard variant="back" size="md" />
      </Tilted>
    </View>
  );
}

/**
 * One way to play. The main one is a big card with a fanned hand and a line of
 * text; the others are small tiles with a little card picture and a name.
 */
function ModeCard({ art, title, text, onPress, loading, small }: ModeCardProps & { small?: boolean }) {
  const styles = useStyles();
  const c = useColors();
  return (
    <PressableScale
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${text}`}
      accessibilityState={{ busy: !!loading }}
      style={small ? styles.modeTile : styles.modeCard}
    >
      <View
        style={small ? styles.tileArt : styles.modeArt}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {art}
      </View>
      {loading && <ActivityIndicator style={small ? styles.tileSpinner : styles.modeSpinner} color={c.text} />}
      <View style={{ flex: 1 }} />
      <Text style={small ? styles.tileTitle : styles.modeTitle} numberOfLines={2}>
        {title}
      </Text>
      {!small && (
        <Text style={styles.modeText} numberOfLines={2}>
          {text}
        </Text>
      )}
    </PressableScale>
  );
}

/** The rank emoji inside a ring that fills toward the next rank. */
function RankRing({ emoji, progress, track, fill, size = 64 }: { emoji: string; progress: number; track: string; fill: string; size?: number }) {
  const stroke = 4;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={fill}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${length} ${length}`}
          strokeDashoffset={length * (1 - Math.max(0.02, Math.min(1, progress)))}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Emoji glyph={emoji} size={Math.round(size * 0.5)} />
    </View>
  );
}

function Home() {
  const styles = useStyles();
  const c = useColors();
  const client = useGameClient();
  const net = useClientState();
  const rooms = net.rooms;
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [username, setUsername] = useState<string>('');
  const [showUsernameModal, setShowUsernameModal] = useState(false);
  const [tempUsername, setTempUsername] = useState<string>('');
  /** The name and picture editor, opened from the name at the top. */
  const [editingProfile, setEditingProfile] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [selectedStoreUrl, setSelectedStoreUrl] = useState<string>('');
  const [selectedStoreName, setSelectedStoreName] = useState<string>('');
  const [showShareModal, setShowShareModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  /** First launch asks for a name, then whether the player knows the game. */
  const [welcomeStep, setWelcomeStep] = useState<'name' | 'rules'>('name');
  const [showJoin, setShowJoin] = useState(false);
  const [showTraining, setShowTraining] = useState(false);
  const trainingGame = useLocalStore(trainingSave);
  const { width } = useWindowDimensions();
  /** Laptops and tablets: actions sit under the title instead of a thumb-reach footer. */
  const wide = width >= WIDE_BREAKPOINT;
  const newRooms = useNewKeys(rooms.map((room) => room.id));
  const profile = useProfile();
  const stats = useStats();
  const { rank, next, progress } = rankOf(stats.wins);

  // Detect if user is on a mobile device using user agent
  const isMobileDevice = () => {
    if (Platform.OS !== 'web') return true; // Native apps are mobile

    // Check user agent for mobile devices
    const userAgent = typeof window !== 'undefined' ? window.navigator.userAgent : '';
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);
  };

  const isDesktop = Platform.OS === 'web' && !isMobileDevice();

  // Load username on mount
  useEffect(() => {
    const loadUserData = async () => {
      // Check if user is logged in
      if (pb.authStore.isValid && pb.authStore.model?.username) {
        setUsername(pb.authStore.model.username);
      } else {
        // Try to load stored username
        const storedUsername = await UsernameStorage.getUsername();
        if (storedUsername) {
          setUsername(storedUsername);
        } else {
          // Show username modal if no username set
          setShowUsernameModal(true);
        }
      }
    };
    loadUserData();
  }, []);

  // Keep the room list live while this screen is visible.
  useFocusEffect(
    React.useCallback(() => {
      // The name may have been changed on the profile tab.
      if (!pb.authStore.isValid) {
        UsernameStorage.getUsername().then((stored) => stored && setUsername(stored));
      }
      client.watchRooms();
      return () => client.unwatchRooms();
    }, [client]),
  );

  const handleCreateRoom = async () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    if (!username) {
      setShowUsernameModal(true);
      return;
    }
    setIsCreatingRoom(true);
    client.setName(username);
    const reply = await client.createRoom();
    setIsCreatingRoom(false);
    if (reply.ok) {
      router.push(`/game?roomId=${reply.room_id}`);
    } else {
      alert(errorText(reply.error));
    }
  };

  const [isStartingBots, setIsStartingBots] = useState(false);

  const openTraining = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setShowTraining(true);
  };

  const continueTraining = () => {
    setShowTraining(false);
    trainingClient.setName(username);
    router.push('/training');
  };

  const startTraining = (mode: TrainingMode, bots: number) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setShowTraining(false);
    trainingClient.setName(username);
    trainingClient.start({ mode, bots });
    router.push('/training');
  };

  const handleWatchBots = async () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setIsStartingBots(true);
    const reply = await client.watchBots(4);
    setIsStartingBots(false);
    if (reply.ok) {
      router.push(`/game?roomId=${reply.room_id}`);
    } else {
      alert(errorText(reply.error));
    }
  };

  const tempNameError = nameProblem(tempUsername);
  const handleSaveUsername = async () => {
    if (tempUsername.trim() && !tempNameError) {
      await UsernameStorage.setUsername(tempUsername.trim());
      setUsername(tempUsername.trim());
      client.setName(tempUsername.trim());
      setTempUsername('');
      // A new player is asked once whether they know the game; it isn't regular poker.
      const asked = await rulesPromptStore.load();
      if (!asked) {
        setWelcomeStep('rules');
      } else {
        setShowUsernameModal(false);
      }
    }
  };

  const openHowToPlay = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    router.push('/how-to-play');
  };

  const answerRulesPrompt = (showTour: boolean) => {
    rulesPromptStore.set(true);
    setShowUsernameModal(false);
    setWelcomeStep('name');
    if (showTour) openHowToPlay();
  };

  const handleEditUsername = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setEditingProfile(true);
  };

  const saveProfile = async (nextName: string, avatar: typeof profile.avatar) => {
    updateProfile({ avatar });
    if (nextName && nextName !== username) {
      await UsernameStorage.setUsername(nextName);
      setUsername(nextName);
      client.setName(nextName);
    }
    setEditingProfile(false);
  };

  const handleJoinRoom = (roomId: string) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    router.push(`/game?roomId=${roomId}`);
  };

  const openJoin = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setShowJoin(true);
  };

  const handleOpenStore = (url: string, storeName: string) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    // On desktop: Show QR modal for users to scan
    // On mobile: Redirect directly to the store
    if (isDesktop) {
      setSelectedStoreUrl(url);
      setSelectedStoreName(storeName);
      setShowQRModal(true);
    } else {
      Linking.openURL(url);
    }
  };

  const renderDynamicRoom: ListRenderItem<DynamicRoom> = ({ item, index }) => {
    // Your own table (you still have a seat) reads as yours, not as one to watch.
    const mine = net.seated && item.id === net.serverRoomId;
    const canJoinAsPlayer = mine || (item.status === 'waiting' && item.playerCount < item.maxPlayers);
    const canSpectate = !mine && item.status === 'in_progress';
    const canJoin = canJoinAsPlayer || canSpectate;
    const status = mine ? 'Your seat' : canJoinAsPlayer ? 'Open' : canSpectate ? 'Playing' : 'Full';

    return (
      // A table that opens while you watch slides in; the ones already listed stay still.
      <Appear animate={newRooms.has(item.id)} from={{ translateY: 12, blur: 4 }} duration={300} delay={Math.min(index, 4) * 40}>
        <Pressable
          style={(state) => [
            styles.roomRow,
            canJoin && ((state as { hovered?: boolean }).hovered || state.pressed) && styles.roomRowHover,
            !canJoin && styles.roomRowDisabled,
          ]}
          onPress={() => canJoin && handleJoinRoom(item.id)}
          disabled={!canJoin}
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, ${status}, ${item.playerCount} of ${item.maxPlayers} players`}
        >
          <View style={styles.roomMain}>
            <Text style={styles.roomName} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.roomMeta} numberOfLines={1}>
              {`${item.creator} · ${item.playerCount}/${item.maxPlayers} players`}
            </Text>
          </View>
          <View style={styles.roomSide}>
            <View style={[styles.statusDot, { backgroundColor: canJoinAsPlayer ? c.green : canSpectate ? c.amber : c.textFaint }]} />
            <Text style={styles.roomStatus}>{canSpectate ? 'Watch' : status}</Text>
            {canJoin && <Icon name="chevron-right" size={20} color={c.textFaint} />}
          </View>
        </Pressable>
      </Appear>
    );
  };

  // Playing online is the main thing, so it gets the big card; the other three are tiles under it.
  const modes: ModeCardProps[] = [
    {
      art: <HandArt />,
      title: 'Create room',
      text: 'Start a table, invite friends',
      onPress: handleCreateRoom,
      loading: isCreatingRoom,
    },
    {
      art: <TrainingArt />,
      title: 'Training',
      text: 'You against bots, with no timer',
      onPress: openTraining,
    },
    {
      art: <CodeArt />,
      title: 'Join with code',
      text: "Type or scan a friend's table code",
      onPress: openJoin,
    },
    {
      art: <BotsArt />,
      title: 'Watch how bots play',
      text: 'See four bots play a game',
      onPress: handleWatchBots,
      loading: isStartingBots,
    },
  ];
  const [mainMode, ...otherModes] = modes;

  const header = (
    <View>
      <View style={[styles.header, wide && styles.headerWide]}>
        <View style={styles.headerTop}>
          <Pressable
            onPress={pb.authStore.isValid ? () => router.push('/profile') : handleEditUsername}
            style={styles.nameChip}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={
              pb.authStore.isValid ? `Playing as ${username}. Open profile` : `Playing as ${username || 'Guest'}. Change name and picture`
            }
          >
            <Avatar emoji={profile.avatar.emoji} size={32} />
            <Text style={styles.nameText} numberOfLines={1}>{username || 'Guest'}</Text>
            {!pb.authStore.isValid && <MaterialIcons name="edit" size={15} color={c.textMuted} />}
          </Pressable>
          <View style={styles.headerButtons}>
            <TouchableOpacity
              onPress={openHowToPlay}
              style={styles.headerButton}
              accessibilityRole="button"
              accessibilityLabel="How to play"
            >
              <MaterialIcons name="help-outline" size={22} color={c.textMuted} />
            </TouchableOpacity>
            <HeaderMenu
              onOpenInstructions={openHowToPlay}
              onOpenFeedback={() => setShowFeedbackModal(true)}
              onOpenShare={() => setShowShareModal(true)}
            />
          </View>
        </View>
        <UpdateBanner style={{ marginTop: theme.space.lg }} />

        {/* The big number: games won, with the rank they lead to. Hidden until the first win, when 0 would only look empty. */}
        {stats.wins > 0 && (
          <Pressable
            onPress={() => router.push('/profile')}
            style={styles.hero}
            accessibilityRole="button"
            accessibilityLabel={`${stats.wins} ${stats.wins === 1 ? 'win' : 'wins'}. Rank ${rank.name}${
              next ? `, ${next.wins - stats.wins} more to ${next.name}` : ''
            }. Open profile`}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.heroNumber} numberOfLines={1} adjustsFontSizeToFit>
                {stats.wins.toLocaleString()}
              </Text>
              <Text style={styles.heroLabel}>
                {stats.wins === 1 ? 'win' : 'wins'}
                <Text style={styles.heroLabelSoft}>
                  {next ? `  ·  ${next.wins - stats.wins} more to ${next.name}` : `  ·  ${rank.name}`}
                </Text>
              </Text>
            </View>
            <RankRing emoji={rank.emoji} progress={progress} track={c.track} fill={c.amber} />
          </Pressable>
        )}
      </View>

      <View style={styles.modes}>
        <ModeCard {...mainMode} />
        <View style={styles.tileRow}>
          {otherModes.map((mode) => (
            <ModeCard key={mode.title} {...mode} small />
          ))}
        </View>
      </View>

      {net.status !== 'connected' && (
        <Appear duration={200}>
          <Text style={styles.offline} accessibilityLiveRegion="polite">
            {net.status === 'connecting' ? 'Connecting to the server…' : 'Offline. Reconnecting…'}
          </Text>
        </Appear>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Open tables</Text>
        <Text style={styles.sectionCount}>{rooms.length > 0 ? rooms.length : ''}</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle={c.scheme === 'light' ? 'dark-content' : 'light-content'} backgroundColor="transparent" translucent />
      <SafeAreaView edges={['top']} style={[styles.column, wide && styles.columnWide]}>
        <FlatList
          data={rooms}
          renderItem={renderDynamicRoom}
          keyExtractor={(item: DynamicRoom) => item.id}
          style={styles.list}
          contentContainerStyle={styles.roomList}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <Appear duration={300} style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>No tables open</Text>
              <Text style={styles.emptyText}>
                Create one and invite friends with its code, or add bots to practise.
              </Text>
            </Appear>
          }
          ListFooterComponent={
            Platform.OS === 'web' ? (
              <View style={styles.storeLinks}>
                <Text style={styles.storeLinksTitle}>Get the app</Text>
                <TouchableOpacity
                  onPress={() => handleOpenStore('https://apps.apple.com/pl/app/liars-poker-game/id6741585397', 'App Store')}
                >
                  <Text style={styles.storeLink}>App Store</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleOpenStore('https://play.google.com/store/apps/details?id=com.tomczyk006.liarspokerapp&pcampaignid=web_share', 'Google Play')}
                >
                  <Text style={styles.storeLink}>Google Play</Text>
                </TouchableOpacity>
              </View>
            ) : null
          }
        />
      </SafeAreaView>

      <TrainingSheet
        visible={showTraining}
        onClose={() => setShowTraining(false)}
        save={trainingGame}
        onContinue={continueTraining}
        onStart={startTraining}
      />

      <JoinRoomSheet
        visible={showJoin}
        onClose={() => setShowJoin(false)}
        onJoin={(code) => {
          setShowJoin(false);
          handleJoinRoom(code);
        }}
        rooms={rooms}
      />

      {/* Username Modal */}
      <Modal
        visible={showUsernameModal}
        transparent
        animationType="fade"
        onRequestClose={() =>
          welcomeStep === 'rules' && answerRulesPrompt(false)
        }
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
        >
          {welcomeStep === 'rules' ? (
            <Appear key="rules" from={{ translateY: 8, scale: 0.98 }} duration={240} style={styles.modalContent}>
              <View style={styles.welcomeCards} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <View style={styles.welcomeCardLeft}>
                  <PlayingCard variant="back" size="lg" />
                </View>
                <View style={styles.welcomeCardRight}>
                  <PlayingCard rank="A" suit="♥" size="lg" />
                </View>
              </View>
              <Text style={styles.modalTitle}>New to Liar's Poker?</Text>
              <Text style={styles.modalDescription}>
                It isn't regular poker. You bet on hands hidden across everyone's cards, and call out the bluffs. A
                short tour with four practice hands shows you how.
              </Text>
              <View style={styles.welcomeButtons}>
                <Button label="Show me how" onPress={() => answerRulesPrompt(true)} />
                <Button label="I know how to play" variant="secondary" onPress={() => answerRulesPrompt(false)} />
              </View>
              <Text style={styles.welcomeHint}>You can open the tour any time with the ? at the top of the lobby.</Text>
            </Appear>
          ) : (
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Choose a name</Text>
            <Text style={styles.modalDescription}>
              This is how other players will see you at the table.
            </Text>
            <TextField
              placeholder="Ada"
              value={tempUsername}
              onChangeText={setTempUsername}
              autoFocus
              maxLength={20}
              onSubmitEditing={handleSaveUsername}
              style={{ marginBottom: tempNameError ? 8 : 16 }}
            />
            {tempNameError && (
              <Text style={{ color: c.red, fontSize: 13, marginBottom: 16 }} accessibilityLiveRegion="polite">
                {tempNameError}
              </Text>
            )}
            <View style={styles.modalButtons}>
              <Button
                label="Continue"
                onPress={handleSaveUsername}
                disabled={!tempUsername.trim() || !!tempNameError}
                style={{ flex: 1 }}
              />
            </View>
          </View>
          )}
        </KeyboardAvoidingView>
      </Modal>

      <EditProfileSheet
        visible={editingProfile}
        name={username}
        canRename
        avatar={profile.avatar}
        onSave={saveProfile}
        onClose={() => setEditingProfile(false)}
      />

      {/* QR Code Modal */}
      <Modal
        visible={showQRModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowQRModal(false)}
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Scan to download</Text>
            <Text style={styles.modalDescription}>
              Point your phone's camera at the code to open {selectedStoreName}.
            </Text>
            <View style={styles.qrCodeWrapper}>
              <QRCode value={selectedStoreUrl} size={200} level="M" />
            </View>
            <View style={styles.modalButtons}>
              <Button label="Close" variant="secondary" onPress={() => setShowQRModal(false)} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Share Cards Modal */}
      <ShareCardsModal
        visible={showShareModal}
        onClose={() => setShowShareModal(false)}
      />

      {/* Feedback Modal */}
      <FeedbackModal
        visible={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
        screenName="Home"
      />
    </View>
  );
}

const useStyles = createStyles((c, l) => ({
  offline: {
    color: c.amber,
    fontSize: theme.font.small,
    marginHorizontal: l.g,
    marginTop: theme.space.md,
  },
  container: {
    flex: 1,
    backgroundColor: c.bg,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: theme.maxContentWidth,
    alignSelf: 'center',
  },
  columnWide: {
    maxWidth: WIDE_COLUMN,
  },
  header: {
    paddingHorizontal: l.g,
    paddingTop: theme.space.md,
    paddingBottom: theme.space.xl,
  },
  headerWide: {
    paddingTop: 40,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerButton: {
    padding: 8,
  },
  nameChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
    paddingVertical: 4,
  },
  nameText: {
    fontSize: 17,
    fontWeight: '500',
    color: c.text,
    flexShrink: 1,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.lg,
    marginTop: 36,
  },
  heroNumber: {
    fontSize: 88,
    lineHeight: 96,
    fontWeight: '200',
    letterSpacing: -2,
    color: c.text,
    ...tabularNums,
  },
  heroLabel: {
    fontSize: theme.font.label,
    fontWeight: '500',
    color: c.text,
    marginTop: 2,
  },
  heroLabelSoft: {
    fontWeight: '400',
    color: c.textMuted,
  },
  modes: {
    paddingHorizontal: l.g,
    gap: CARD_GAP,
  },
  tileRow: {
    flexDirection: 'row',
    gap: CARD_GAP,
  },
  modeCard: {
    height: CARD_HEIGHT,
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    padding: 20,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.hairline,
  },
  modeTile: {
    flex: 1,
    height: TILE_HEIGHT,
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
    padding: 14,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.hairline,
  },
  // The fanned hand sits on the right of the big card, running off its bottom edge.
  modeArt: {
    position: 'absolute',
    right: 4,
    top: 18,
  },
  tileArt: {
    height: 40,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  codeChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.sm,
    backgroundColor: c.control,
    borderWidth: 1,
    borderColor: c.hairlineStrong,
  },
  codeChipText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: 2,
    color: c.text,
    fontFamily: CODE_FONT,
  },
  tileSpinner: {
    position: 'absolute',
    top: 14,
    right: 14,
  },
  tileTitle: {
    fontSize: theme.font.label,
    lineHeight: 19,
    fontWeight: '600',
    color: c.text,
  },
  modeSpinner: {
    position: 'absolute',
    top: 24,
    right: 24,
  },
  modeTitle: {
    fontSize: 26,
    fontWeight: '500',
    letterSpacing: -0.4,
    color: c.text,
  },
  modeText: {
    fontSize: theme.font.label,
    lineHeight: 20,
    color: c.textMuted,
    marginTop: 6,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: l.g,
    paddingTop: 36,
    paddingBottom: 6,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '500',
    letterSpacing: -0.2,
    color: c.text,
  },
  sectionCount: {
    fontSize: theme.font.body,
    color: c.textMuted,
    fontVariant: ['tabular-nums'],
  },
  list: {
    flex: 1,
  },
  roomList: {
    paddingBottom: theme.space.xl,
    flexGrow: 1,
  },
  // Rows form one card: the first and last round its corners, hairlines split the rest.
  roomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 72,
    paddingVertical: 12,
    paddingHorizontal: l.g,
    ...(Platform.OS === 'web' ? ({ transitionProperty: 'background-color', transitionDuration: '150ms' } as object) : null),
  },
  roomRowHover: {
    backgroundColor: c.surfaceRaised,
  },
  roomRowDisabled: {
    opacity: 0.45,
  },
  roomMain: {
    flex: 1,
  },
  roomName: {
    fontSize: 17,
    fontWeight: '500',
    color: c.text,
  },
  roomMeta: {
    fontSize: 13,
    color: c.textMuted,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  roomSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  roomStatus: {
    fontSize: 13,
    color: c.textMuted,
  },
  emptyContainer: {
    alignItems: 'center',
    marginHorizontal: l.g,
    marginTop: theme.space.sm,
    paddingVertical: 32,
    paddingHorizontal: theme.space.xl,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: c.hairlineStrong,
  },
  emptyTitle: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  emptyText: {
    fontSize: theme.font.body,
    lineHeight: 21,
    color: c.textMuted,
    marginTop: 6,
    maxWidth: 300,
    textAlign: 'center',
  },
  storeLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: theme.space.xl,
    paddingHorizontal: l.g,
  },
  storeLinksTitle: {
    flex: 1,
    fontSize: 13,
    color: c.textMuted,
  },
  storeLink: {
    fontSize: 13,
    color: c.text,
    textDecorationLine: 'underline',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: c.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: l.e(24),
  },
  modalContent: {
    width: '100%',
    maxWidth: 380,
    borderRadius: theme.radius.xl,
    padding: 20,
    backgroundColor: c.surfaceRaised,
    borderWidth: 1,
    borderColor: c.hairline,
    ...(elevation('raised', c.scheme) as object),
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: c.text,
  },
  modalDescription: {
    fontSize: theme.font.body,
    lineHeight: 20,
    color: c.textMuted,
    marginTop: 6,
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  welcomeCards: {
    flexDirection: 'row',
    justifyContent: 'center',
    height: 64,
    marginTop: 4,
    marginBottom: 18,
  },
  welcomeCardLeft: {
    transform: [{ rotate: '-8deg' }, { translateX: 5 }],
  },
  welcomeCardRight: {
    transform: [{ rotate: '8deg' }, { translateX: -5 }, { translateY: 2 }],
  },
  welcomeButtons: {
    gap: 8,
  },
  welcomeHint: {
    fontSize: theme.font.small,
    lineHeight: 17,
    color: c.textMuted,
    textAlign: 'center',
    marginTop: 14,
  },
  qrCodeWrapper: {
    alignSelf: 'center',
    padding: 14,
    borderRadius: theme.radius.md,
    backgroundColor: '#fff',
    marginBottom: 20,
  },
}));

export default Home;
