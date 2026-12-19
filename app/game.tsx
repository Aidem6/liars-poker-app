import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  StatusBar,
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Platform,
  KeyboardAvoidingView,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Drawer } from 'react-native-drawer-layout';
import GameTimeline from '../components/game/GameTimeline';
import GameDrawerContent from '../components/game/GameDrawerContent';
import ConnectionStatusIndicator from '../components/game/ConnectionStatusIndicator';
import TurnTimeoutTimer from '../components/game/TurnTimeoutTimer';
import TableView from '../components/game/TableView';
import BetPicker from '../components/game/BetPicker';
import BetSelect from '../components/game/BetSelect';
import BetCardPicker from '../components/game/BetCardPicker';
import HandPanel from '../components/game/HandPanel';
import { livesAtStart, livesLeft, livesLine } from '../components/game/Lives';
import InviteCard from '../components/game/InviteCard';
import { InviteSheet } from '../components/game/InviteSheet';
import ReactionBubble from '../components/game/ReactionBubble';
import { ReactionButton, ReactionPanel } from '../components/game/ReactionPicker';
import { Reaction, useReactions } from '../components/game/reactions';
import { RevealStep, useRevealSequence } from '../components/game/useRevealSequence';
import { Appear, useNewKeys } from '@/components/ui/motion';
import { Button, PressableScale } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { theme, tabularNums, elevation } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { betShort, betTitle, figures } from '@/utils/bets';
import { useTableClient, useTableState } from '../socket';
import { errorText } from '../net/protocol';
import { avatarFor, namesOf, tableModel, timelineEvents } from '../net/view';
import { Avatar } from '@/components/profile/Avatar';
import { router, useNavigation, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Icon } from 'react-native-elements';
import { pb } from './lib/pocketbase';
import { UsernameStorage } from '@/utils/usernameStorage';
import { nameProblem } from '@/utils/nameFilter';
import { blockedStore } from '@/utils/blocking';
import { useLocalStore } from '@/utils/localStore';
import { ReportPlayerSheet } from '../components/game/ReportPlayerSheet';
import { SettingsSheet } from '../components/settings/SettingsSheet';
import { useTablePrefs } from '@/utils/viewModeStorage';
import { useDebugLogger } from '@/hooks/useDebugLogger';
import { FeedbackModal } from './components/feedback/FeedbackModal';
import { InstructionsModal } from './components/instructions/InstructionsModal';

const TABLET_BREAKPOINT = 768;
/** The actions row above the hand list: 50 pt buttons, 12 above, 10 below (styles.actions + actionsAbovePicker). */
const ACTIONS_ROW_HEIGHT = 72;

/** Haptics are a nicety: devices without them must never break a move. */
const haptic = (style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Medium) => {
  if (Platform.OS === 'web') return;
  try {
    Promise.resolve(Haptics.impactAsync(style)).catch(() => {});
  } catch {
    // ignore
  }
};

const goToLobby = () => {
  if (Platform.OS !== 'web' && router.canGoBack()) router.back();
  else router.replace('/');
};

const REMOVED_TEXT: Record<string, string> = {
  kicked: 'The host removed you from this room.',
  room_closed: 'This room was closed.',
  not_in_room: "You're no longer in this room. You may have been away too long.",
  room_not_found: 'There is no table with this code. Check it and try again, or the table may have closed.',
  room_full: 'This room is full.',
};

/** Whole seconds until `deadline` (local epoch ms), ticking down; null without one. */
function useSecondsLeft(deadline: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [deadline]);
  return deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
}

/** A room on the server, or with `roomId` given, the table a provider above supplies (Training). */
export function Game({ roomId: fixedRoomId }: { roomId?: string } = {}): JSX.Element {
  const styles = useStyles();
  const c = useColors();
  const { width } = useWindowDimensions();
  const isTabletOrDesktop = width >= TABLET_BREAKPOINT;
  const navigation = useNavigation();
  const { roomId: roomParam } = useLocalSearchParams<{ roomId?: string }>();
  const roomId = fixedRoomId ?? (typeof roomParam === 'string' ? roomParam.toUpperCase() : undefined);

  const client = useTableClient();
  const net = useTableState();
  const debugLogger = useDebugLogger();

  const [username, setUsername] = useState(net.name);
  const [nameConfirmed, setNameConfirmed] = useState(!!net.name);
  const [activeFigure, setActiveFigure] = useState('');
  /** The bet the selects show in the experimental view: always ready to place. */
  const [selectFigure, setSelectFigure] = useState('');
  /** Table or timeline, and the experimental table's bet picker (set in Settings). */
  const prefs = useTablePrefs();
  const timeline = prefs.timeline;
  /** The trial table: bets as cards above each seat, a smaller hand, the card limit up top. */
  const experimental = !timeline && prefs.experimental;
  const pickerStyle = prefs.picker;
  /** The experimental view with a picker other than the classic one: whatever it shows is the bet. */
  const usesSelects = experimental && pickerStyle !== 'classic';
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState<Array<{ id: string; message: string }>>([]);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showBugReportModal, setShowBugReportModal] = useState(false);
  /** The report sheet: open for one player, or for a choice of everyone (null). */
  const [reportFor, setReportFor] = useState<{ playerId: string | null } | null>(null);
  const blockedList = useLocalStore(blockedStore);
  const [showInstructionsModal, setShowInstructionsModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  /** Height of the bet picker; with the hand list under the buttons, the reactions panel opens above both. */
  const [pickerHeight, setPickerHeight] = useState(0);
  /** Our own hand per deal, so the timeline can show it after the deal ends. */
  const myHands = useRef<Record<number, string[]>>({});

  const state = net.room && net.room.room.id === roomId ? net.room : null;
  const game = state?.game ?? null;

  useEffect(() => {
    navigation.setOptions?.({ headerShown: false });
  }, [navigation]);

  // A stored or account name skips the name screen.
  useEffect(() => {
    if (nameConfirmed) return;
    (async () => {
      const model = pb.authStore.model as { username?: string } | null;
      const known = (pb.authStore.isValid && model?.username) || (await UsernameStorage.getUsername()) || net.name;
      if (known) {
        setUsername(known);
        setNameConfirmed(true);
        client.setName(known);
      }
    })();
  }, []);

  // Open (join) the room once we have a name; reopen if the room param changes.
  useEffect(() => {
    if (!roomId || !nameConfirmed) return;
    client.openRoom(roomId);
    return () => client.closeRoom(roomId);
  }, [roomId, nameConfirmed]);

  // A reconnect while the first join was still failing: try again.
  useEffect(() => {
    if (roomId && nameConfirmed && net.status === 'connected' && !state && !net.roomError) {
      client.openRoom(roomId);
    }
  }, [net.status]);

  useEffect(() => {
    if (game?.my_hand?.length) myHands.current[game.deal_no] = game.my_hand;
  }, [game?.deal_no, game?.my_hand?.join(',')]);

  const model = useMemo(() => (state ? tableModel(state) : null), [state]);
  const events = useMemo(() => (state ? timelineEvents(state, myHands.current) : []), [state]);

  // Play a fresh reveal out beat by beat; one that started a while ago (we just joined) shows as is.
  // Having watched this deal's betting also counts as fresh, whatever the server's clock says.
  const revealKey = model?.reveal && game ? `${state!.room.id}:${game.deal_no}` : null;
  const bettingSeen = useRef<string | null>(null);
  useEffect(() => {
    if (game?.phase === 'betting') bettingSeen.current = `${state!.room.id}:${game.deal_no}`;
  }, [game?.phase, game?.deal_no]);
  const revealIsFresh =
    !!game && (Date.now() - client.toLocalTime(game.phase_started) < 1500 || bettingSeen.current === revealKey);
  const { step: revealStep, animated: revealAnimated } = useRevealSequence(
    revealKey,
    model?.reveal?.check.needed ?? 0,
    revealIsFresh,
  );
  const verdictShown = revealStep >= RevealStep.VERDICT;
  // The server starts the next deal on its own when the reveal runs out; pressing the button only hurries it.
  const nextDealIn = useSecondsLeft(game?.phase === 'reveal' && game.deadline ? client.toLocalTime(game.deadline) : null);
  const nextGameAt = state?.room.public && state.room.status === 'finished' ? state.room.next_game_at ?? null : null;
  const nextGameIn = useSecondsLeft(nextGameAt ? client.toLocalTime(nextGameAt) : null);
  const inLobby = state?.room.status === 'lobby';
  const newSeats = useNewKeys(inLobby ? state!.players.map((p) => p.id) : [], inLobby);
  const reactions = useReactions(client, state?.room.id, state?.me.id);

  useEffect(() => {
    if (revealAnimated && revealStep === RevealStep.VERDICT) haptic(Haptics.ImpactFeedbackStyle.Heavy);
  }, [revealStep, revealAnimated]);

  // Drop a chosen bet the moment it no longer beats the table.
  useEffect(() => {
    if (!model || !activeFigure) return;
    const index = figures.findIndex((figure) => figure.name === activeFigure);
    if (index < model.firstAvailableFigure || !model.isMyTurn) setActiveFigure('');
  }, [game?.turn_seq]);

  // A nudge when the turn comes to us.
  const wasMyTurn = useRef(false);
  useEffect(() => {
    if (model?.isMyTurn && !wasMyTurn.current) haptic(Haptics.ImpactFeedbackStyle.Heavy);
    wasMyTurn.current = !!model?.isMyTurn;
  }, [model?.isMyTurn]);

  const showToast = (message: string) => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 3000);
  };

  const run = async (label: string, action: () => Promise<{ ok: boolean; error?: string }>) => {
    debugLogger.logUserAction(label);
    const reply = await action();
    if (!reply.ok) {
      debugLogger.logError(`${label} failed`, reply);
      if (reply.error !== 'stale') showToast(errorText(reply.error));
    }
    return reply;
  };

  // ----- actions ------------------------------------------------------

  const nameError = nameProblem(username);
  const submitName = async () => {
    const name = username.trim();
    if (!name || nameError) return;
    haptic();
    await UsernameStorage.setUsername(name);
    client.setName(name);
    setNameConfirmed(true);
  };

  const placeBet = () => {
    if (!model?.isMyTurn) return showToast('Wait for your turn');
    const bet = usesSelects ? selectFigure : activeFigure;
    if (!bet) return showToast('Choose a bet first');
    haptic();
    setActiveFigure('');
    run('Bet', () => client.act('bet', bet));
  };

  const check = () => {
    haptic();
    run('Check', () => client.act('check'));
  };

  const ready = () => {
    haptic();
    run('Ready', () => client.act('ready'));
  };

  const leave = () => {
    haptic();
    setIsDrawerOpen(false);
    client.leaveRoom();
    goToLobby();
  };

  /** Training only: back home with the game kept for later. */
  const backHome = () => {
    haptic();
    setIsDrawerOpen(false);
    goToLobby();
  };

  const hostAction = (event: 'start_game' | 'add_bot' | 'shuffle_seats' | 'sit' | 'stand') => {
    haptic();
    run(event, () => client.host(event));
  };

  const setMaxHand = (maxHand: number | null) => {
    haptic(Haptics.ImpactFeedbackStyle.Light);
    run('Card limit', () => client.setMaxHand(maxHand));
  };

  const kick = (playerId: string) => {
    haptic();
    run('Remove player', () => client.kick(playerId));
  };

  const chooseFigure = (_cards: unknown, figureName: string) => {
    haptic(Haptics.ImpactFeedbackStyle.Light);
    setActiveFigure(figureName);
  };

  const toggleReactions = () => {
    haptic(Haptics.ImpactFeedbackStyle.Light);
    setReactionsOpen((open) => !open);
  };

  const sendReaction = (reaction: Reaction) => {
    setReactionsOpen(false);
    debugLogger.logUserAction(`React ${reaction.id}`);
    if (reactions.send(reaction.id)) haptic(Haptics.ImpactFeedbackStyle.Light);
  };

  // ----- screens ------------------------------------------------------

  if (!nameConfirmed) {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar barStyle={c.scheme === 'light' ? 'dark-content' : 'light-content'} backgroundColor={c.bg} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.joinContainer}>
          <View style={styles.joinContent}>
            <Text style={styles.joinTitle}>Choose a name</Text>
            <Text style={styles.joinSubtitle}>This is how other players will see you at the table.</Text>
            <TextField
              placeholder="Ada"
              onChangeText={setUsername}
              value={username}
              editable={!pb.authStore.isValid}
              maxLength={20}
              autoFocus
              onSubmitEditing={submitName}
              style={{ marginTop: 20 }}
            />
            {nameError && (
              <Text style={{ color: c.red, fontSize: 13, marginTop: 8 }} accessibilityLiveRegion="polite">
                {nameError}
              </Text>
            )}
            <Button label="Play" onPress={submitName} disabled={!username.trim() || !!nameError} style={{ marginTop: 12 }} />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  if (!roomId || (net.roomId === roomId && net.roomError)) {
    const reason = !roomId ? 'room_not_found' : net.roomError!;
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.centered}>
          <Text style={styles.joinTitle}>{reason === 'kicked' ? 'Removed' : 'Room unavailable'}</Text>
          <Text style={[styles.joinSubtitle, { textAlign: 'center' }]}>{REMOVED_TEXT[reason] ?? errorText(reason)}</Text>
          <Button label="Back to lobby" onPress={goToLobby} style={{ marginTop: 20, alignSelf: 'stretch' }} />
          {reason === 'not_in_room' && roomId && (
            <Button label="Join again" variant="secondary" onPress={() => client.openRoom(roomId)} style={{ marginTop: 8, alignSelf: 'stretch' }} />
          )}
        </View>
      </SafeAreaView>
    );
  }

  if (!state || !model) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.centered}>
          <Text style={styles.joinSubtitle}>
            {net.status === 'connected' ? 'Joining the table…' : 'Connecting to the server…'}
          </Text>
          <View style={{ marginTop: 12 }}>
            <ConnectionStatusIndicator status={net.status} latency={net.latency} />
          </View>
          <Button label="Back to lobby" variant="ghost" onPress={goToLobby} style={{ marginTop: 20 }} />
        </View>
      </SafeAreaView>
    );
  }

  const offlineBanner =
    net.status !== 'connected' ? (
      <Appear from={{ translateY: -8 }} duration={200}>
        <View style={styles.banner} accessibilityLiveRegion="polite">
          <Text style={styles.bannerText}>
            {net.status === 'connecting' ? 'Connecting…' : 'Connection lost. Reconnecting… Your seat is kept.'}
          </Text>
        </View>
      </Appear>
    ) : null;

  // Report or block other people (App Store guideline 1.2); not in Training or bot matches.
  const canReport = !state.room.training && !state.room.autoplay;
  const reportable = canReport
    ? [...state.players.filter((p) => !p.is_bot), ...state.spectators]
        .filter((p) => p.id !== state.me.id)
        .map((p) => ({ id: p.id, name: blockedList.find((b) => b.id === p.id)?.name ?? p.name }))
    : [];
  const reportSheet = canReport ? (
    <ReportPlayerSheet
      visible={!!reportFor}
      onClose={() => setReportFor(null)}
      players={reportable}
      playerId={reportFor?.playerId}
    />
  ) : null;

  // ----- waiting room -------------------------------------------------

  if (state.room.status === 'lobby') {
    const seated = state.players;
    const canStart = seated.length >= 2;
    const iAmSeated = state.me.role === 'player';
    // An older server sends no hand_limit: show its fixed limit without controls.
    const limit = state.room.hand_limit ?? {
      choice: null,
      value: state.room.max_hand,
      auto: state.room.max_hand,
      max: state.room.max_hand,
      max_choice: state.room.max_hand,
    };
    const canChangeLimit = model.isHost && !!state.room.hand_limit;
    const tableSize = Math.max(2, seated.length);
    const limitHint =
      limit.choice === null
        ? `Auto for ${tableSize} players`
        : limit.value < limit.choice
          ? `Lowered from ${limit.choice + 1} so the deck fits ${tableSize} players`
          : `Auto would be ${limit.auto + 1}`;
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar barStyle={c.scheme === 'light' ? 'dark-content' : 'light-content'} backgroundColor={c.bg} />
        {offlineBanner}
        <View style={styles.column}>
          <View style={styles.roomHeader}>
            <Text style={styles.roomTitle} numberOfLines={1}>{state.room.name}</Text>
            <Text style={styles.roomSubtitle}>
              {seated.length === 1 ? '1 player' : `${seated.length} players`}
              {canStart ? ' · ready to start' : ' · waiting for more'}
            </Text>
          </View>

          {!state.room.autoplay && (
            <View style={styles.invite}>
              <InviteCard code={state.room.id} roomName={state.room.name} />
            </View>
          )}

          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.roomList}>
            {seated.map((player, index) => {
              const isMe = player.id === state.me.id;
              return (
                <Appear key={player.id} animate={newSeats.has(player.id)} from={{ translateY: 12, blur: 4 }} duration={300}>
                  <View style={[styles.roomRow, index > 0 && styles.roomRowDivider]}>
                    <Text style={[styles.roomSeat, tabularNums]}>{index + 1}</Text>
                    <Avatar emoji={avatarFor(player)} size={28} />
                    <Text style={[styles.roomPlayer, !player.connected && { color: c.textMuted }]} numberOfLines={1}>
                      {player.name}
                    </Text>
                    {isMe && <Text style={styles.roomTag}>You</Text>}
                    {player.id === state.room.host_id && <Text style={styles.roomTag}>Host</Text>}
                    {player.is_bot && <Text style={styles.roomTag}>Bot</Text>}
                    {!player.connected && <Text style={[styles.roomTag, { color: c.amber }]}>Away</Text>}
                    {canReport && !isMe && !player.is_bot && (
                      <TouchableOpacity
                        onPress={() => setReportFor({ playerId: player.id })}
                        hitSlop={10}
                        accessibilityLabel={`Report ${player.name}`}
                        style={{ marginRight: model.isHost ? 14 : 0 }}
                      >
                        <Icon name="flag-outline" type="material-community" size={18} color={c.textMuted} />
                      </TouchableOpacity>
                    )}
                    {model.isHost && !isMe && (
                      <TouchableOpacity onPress={() => kick(player.id)} hitSlop={10} accessibilityLabel={`Remove ${player.name}`}>
                        <Icon name="close" size={18} color={c.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>
                </Appear>
              );
            })}
            {/* Show where the next player will sit, so the empty list reads as waiting, not broken. */}
            {seated.length < state.room.max_players && (
              <View style={[styles.roomRow, seated.length > 0 && styles.roomRowDivider]}>
                <Text style={[styles.roomSeat, tabularNums]}>{seated.length + 1}</Text>
                <Text style={[styles.roomPlayer, styles.roomOpenSeat]}>Open seat</Text>
              </View>
            )}
            {!canStart && model.isHost && (
              <Text style={styles.roomNeedMore}>
                A game needs 2 players. Share the code above or add a bot.
              </Text>
            )}
            {state.spectators.length > 0 && (
              <Text style={[styles.roomHint, { marginTop: 16 }]}>
                {`Watching: ${state.spectators.map((s) => s.name).join(', ')}`}
              </Text>
            )}
          </ScrollView>

          <View style={styles.roomFooter}>
            <View style={styles.limitRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.limitTitle, tabularNums]}>{`Out at ${limit.value + 1} cards`}</Text>
                <Text style={styles.limitHint} numberOfLines={2}>{limitHint}</Text>
              </View>
              {canChangeLimit && (
                <>
                  {limit.choice !== null && (
                    <Button label="Auto" variant="ghost" size="md" onPress={() => setMaxHand(null)} />
                  )}
                  <PressableScale
                    onPress={() => setMaxHand(limit.value - 1)}
                    disabled={limit.value <= 1 || net.sending}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Fewer cards before you're out"
                    style={[styles.stepper, limit.value <= 1 && styles.stepperDisabled]}
                  >
                    <Icon name="remove" size={18} color={c.text} />
                  </PressableScale>
                  <PressableScale
                    onPress={() => setMaxHand(limit.value + 1)}
                    disabled={limit.value >= limit.max || net.sending}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="More cards before you're out"
                    style={[styles.stepper, limit.value >= limit.max && styles.stepperDisabled]}
                  >
                    <Icon name="add" size={18} color={c.text} />
                  </PressableScale>
                </>
              )}
            </View>
            {model.isHost ? (
              <>
                <Button label="Start game" onPress={() => hostAction('start_game')} disabled={!canStart} />
                <View style={styles.actionRow}>
                  <Button
                    label="Add bot"
                    variant="secondary"
                    onPress={() => hostAction('add_bot')}
                    disabled={seated.length >= state.room.max_players}
                    style={{ flex: 1 }}
                  />
                  <Button label="Shuffle order" variant="secondary" onPress={() => hostAction('shuffle_seats')} style={{ flex: 1 }} />
                </View>
              </>
            ) : (
              <Text style={styles.roomHint}>The host starts the game.</Text>
            )}
            {!iAmSeated && seated.length < state.room.max_players && (
              <Button label="Take a seat" variant="secondary" onPress={() => hostAction('sit')} />
            )}
            <Button label="Leave room" variant="ghost" onPress={leave} />
          </View>
        </View>
        {reportSheet}
      </SafeAreaView>
    );
  }

  // ----- table --------------------------------------------------------

  const { players, me, opponents, turnPlayer, reveal, winnerName, iWon, watching, iAmOut, isMyTurn } = model;
  const finished = state.room.status === 'finished';
  /** A table the server seated us at: games follow one another and nobody hosts. */
  const isPublic = !!state.room.public;
  const nextGameLine = nextGameIn !== null ? (nextGameIn > 0 ? `Next game in ${nextGameIn}s` : 'Next game starting…') : 'Next game starts soon';
  const waitingForReady = game?.phase === 'reveal';
  const outAt = state.room.max_hand + 1;
  // In a reveal, count the hand on show and take the life only once the penalty card lands.
  const myRevealHand = reveal && me ? reveal.hands[me.id] : undefined;
  const myHeld = myRevealHand ? myRevealHand.length + (reveal!.loserId === me!.id && revealStep >= RevealStep.PENALTY ? 1 : 0) : model.myCards;
  const myLives = livesLeft(myHeld, outAt);
  const cardsLine = livesLine(myLives);

  let statusTitle = '';
  let statusSubtitle: string | undefined;
  let statusActive = false;
  if (winnerName && reveal && revealStep < RevealStep.DONE) {
    // The deal that ended the game plays out first; the winner is named here as the table announces them.
    statusTitle = 'Showdown';
    statusSubtitle = 'Counting the cards…';
    statusActive = true;
  } else if (winnerName) {
    statusTitle = iWon ? 'You won' : watching ? 'Game over' : "You're out";
    statusSubtitle = isPublic
      ? `${iWon ? 'Everyone else is out' : `${winnerName} won`} · ${nextGameLine.charAt(0).toLowerCase()}${nextGameLine.slice(1)}`
      : iWon
        ? 'Everyone else is out'
        : state.room.autoplay
          ? `${winnerName} won · next game starts in a few seconds`
          : `${winnerName} won`;
    statusActive = iWon;
  } else if (reveal && !verdictShown && !watching) {
    // Nothing that gives the result away until the verdict lands, not even "You're out".
    statusTitle = 'Showdown';
    statusSubtitle = 'Counting the cards…';
    statusActive = true;
  } else if (watching && state.room.autoplay) {
    statusTitle = 'Watching bots';
    // "Cards revealed" already sits in the header, so say what happens next instead.
    statusSubtitle = turnPlayer ? `${turnPlayer.name}'s turn` : reveal ? 'Next deal starts in a moment' : undefined;
  } else if (watching && isPublic) {
    // Waiting to take over a bot's seat, which happens when the next deal starts.
    statusTitle = 'Taking a seat';
    statusSubtitle = 'You join at the next deal';
  } else if (watching) {
    statusTitle = 'Spectating';
    statusSubtitle = turnPlayer ? `${turnPlayer.name}'s turn` : undefined;
  } else if (iAmOut) {
    statusTitle = "You're out";
    statusSubtitle = 'Watching the rest of the game';
  } else if (reveal) {
    const iLost = !!me && reveal.loserId === me.id;
    statusTitle = iLost ? 'You take a card' : 'Safe this deal';
    statusSubtitle = cardsLine;
    statusActive = true;
  } else if (isMyTurn) {
    statusTitle = 'Your turn';
    statusSubtitle = cardsLine;
    statusActive = true;
  } else {
    statusTitle = turnPlayer ? `${turnPlayer.name}'s turn` : 'Waiting';
    statusSubtitle = cardsLine;
  }

  const myHighlights = new Set<string>();
  if (reveal && me && verdictShown) {
    (reveal.hands[me.id] || []).forEach((_, index) => {
      if (reveal.check.matched.has(`${me.id}:${index}`)) myHighlights.add(`me:${index}`);
    });
  }
  const shownHand = watching ? [] : reveal && me ? reveal.hands[me.id] || model.myHand : model.myHand;

  const betFigure = usesSelects ? selectFigure : activeFigure;
  let betLabel = 'Choose a bet';
  if (betFigure) {
    const long = betTitle(betFigure).toLowerCase();
    const short = betShort(betFigure);
    betLabel = long.length <= 22 ? `Bet ${long}` : `Bet ${short.charAt(0).toLowerCase()}${short.slice(1)}`;
  }
  if (net.sending) betLabel = 'Sending…';

  const deadline = game?.deadline ? client.toLocalTime(game.deadline) : null;
  const showTimer = !!deadline && game?.phase === 'betting';
  const canAct = !watching && !iAmOut && !finished;
  /** The hand list goes under the Check and Bet buttons instead of above them. */
  const pickerBelow = usesSelects && pickerStyle === 'list';
  const betPicker = (
    <View
      style={[styles.picker, experimental && styles.pickerRaised, pickerBelow && styles.pickerBelow]}
      onLayout={(e) => setPickerHeight(e.nativeEvent.layout.height)}
    >
      {usesSelects && pickerStyle === 'card' ? (
        <BetCardPicker onChange={setSelectFigure} firstAvailableFigure={model.firstAvailableFigure} disabled={!isMyTurn} />
      ) : usesSelects ? (
        <BetSelect onChange={setSelectFigure} firstAvailableFigure={model.firstAvailableFigure} disabled={!isMyTurn} />
      ) : (
        <BetPicker
          chooseFigure={chooseFigure}
          firstAvailableFigure={model.firstAvailableFigure}
          activeFigure={activeFigure}
          disabled={!isMyTurn}
        />
      )}
    </View>
  );
  const readyCount = game ? players.filter((p) => p.is_active && game.ready_ids.includes(p.id)).length : 0;
  const names = namesOf(state);
  /** A Training game on this phone: no connection to show and nobody to react to. */
  const training = !!state.room.training;
  // Bot matches have nobody to react to.
  const canReact = !state.room.autoplay && !training;
  const myReaction = reactions.shown[state.me.id];
  // Reactions from people without a seat on screen (spectators; everyone in the timeline view).
  const seatedOnTable = new Set(timeline ? [] : opponents.map((p) => p.id));
  const looseReactions = Object.entries(reactions.shown).filter(
    ([playerId]) => playerId !== state.me.id && !seatedOnTable.has(playerId),
  );

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle={c.scheme === 'light' ? 'dark-content' : 'light-content'} backgroundColor={c.bg} />

      <Drawer
        open={isDrawerOpen}
        onOpen={() => setIsDrawerOpen(true)}
        onClose={() => setIsDrawerOpen(false)}
        drawerType={isTabletOrDesktop ? 'permanent' : 'front'}
        drawerPosition="left"
        drawerStyle={{
          width: isTabletOrDesktop ? 280 : '80%',
          backgroundColor: c.bg,
          borderRightWidth: 1,
          borderRightColor: c.hairline,
        }}
        renderDrawerContent={() => (
          <GameDrawerContent
            roomName={state.room.name}
            isCreator={model.isHost}
            currentRoomId={state.room.id}
            onLeaveRoom={leave}
            onDeleteRoom={leave}
            leaveLabel={training ? 'End game' : undefined}
            onBack={training ? backHome : undefined}
            onOpenSettings={() => {
              setIsDrawerOpen(false);
              setShowSettings(true);
            }}
            onClose={() => setIsDrawerOpen(false)}
            isCloseable={!isTabletOrDesktop}
            onOpenFeedback={() => setShowFeedbackModal(true)}
            onOpenBugReport={() => setShowBugReportModal(true)}
            onOpenInstructions={() => setShowInstructionsModal(true)}
            onOpenInvite={
              canReport && !isPublic
                ? () => {
                    setIsDrawerOpen(false);
                    setShowInvite(true);
                  }
                : undefined
            }
            onOpenReport={
              canReport
                ? () => {
                    setIsDrawerOpen(false);
                    setReportFor({ playerId: null });
                  }
                : undefined
            }
          />
        )}
      >
        {offlineBanner}
        <View style={styles.column}>
          {/* Top bar */}
          <View style={styles.topBar}>
            <View style={styles.topBarSide}>
              {!isTabletOrDesktop && (
                <TouchableOpacity onPress={() => setIsDrawerOpen(true)} hitSlop={12} accessibilityLabel="Open menu">
                  <Icon name="menu" size={22} color={c.textMuted} />
                </TouchableOpacity>
              )}
            </View>
            <View style={styles.topBarCenter}>
              {/* A short title that always fits; the game and deal numbers move to the line below. */}
              <Text style={[styles.topBarTitle, tabularNums]} numberOfLines={1}>
                {state.room.autoplay
                  ? 'Bot match'
                  : model.dealNumber > 0
                    ? `Deal ${model.dealNumber}`
                    : state.room.name}
              </Text>
              <Text style={[styles.topBarSubtitle, tabularNums]} numberOfLines={1}>
                {state.room.autoplay
                  ? `Game ${state.room.games_played}${model.dealNumber > 0 ? `, deal ${model.dealNumber}` : ''} · `
                  : ''}
                {finished
                  ? 'Game over'
                  : reveal
                    ? 'Cards revealed'
                    : `${model.cardsInPlay} ${model.cardsInPlay === 1 ? 'card' : 'cards'} in play`}
                {experimental && !finished ? ` · out at ${outAt}` : ''}
              </Text>
            </View>
            <View style={[styles.topBarSide, styles.topBarRight]}>
              {!training && <ConnectionStatusIndicator status={net.status} latency={net.latency} />}
              <TouchableOpacity onPress={() => setShowInstructionsModal(true)} hitSlop={12} accessibilityLabel="How to play">
                <Icon name="help-outline" size={22} color={c.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Table or timeline */}
          <View style={{ flex: 1 }}>
            {timeline ? (
              <GameTimeline events={events} playerNames={names} myUserId={state.me.id} myUsername={username} />
            ) : (
              <TableView
                opponents={opponents}
                me={me}
                betName={model.betName}
                bettorId={model.bettorId}
                trail={model.trail}
                reveal={reveal}
                winnerName={winnerName}
                iWon={iWon}
                revealStep={revealStep}
                revealAnimated={revealAnimated}
                outAt={outAt}
                reactions={reactions.shown}
                seatStyle={experimental ? 'bet_cards' : 'classic'}
              />
            )}
            {looseReactions.length > 0 && (
              <View style={styles.looseReactions} pointerEvents="none">
                {looseReactions.map(([playerId, shown]) => (
                  <ReactionBubble
                    key={`${playerId}:${shown.key}`}
                    reaction={shown.reaction}
                    name={names[playerId] ?? 'Someone'}
                    tail="none"
                    size="sm"
                  />
                ))}
              </View>
            )}
          </View>

          {/* The local player's hand, status and turn timer */}
          <View>
          <HandPanel
            hand={shownHand}
            title={statusTitle}
            // The card count lives in the header in the trial view.
            subtitle={experimental && statusSubtitle === cardsLine ? undefined : statusSubtitle}
            lives={
              me?.is_active && !finished && !watching
                ? { lives: myLives, total: livesAtStart(outAt), pulse: isMyTurn }
                : undefined
            }
            active={statusActive}
            highlighted={myHighlights}
            spotlight={!!reveal && !!me && verdictShown}
            dealKey={game?.deal_no}
            size={experimental ? 'lg' : 'xl'}
          >
            {showTimer && (
              <TurnTimeoutTimer deadline={deadline!} totalSeconds={game!.turn_seconds} isMyTurn={isMyTurn} />
            )}
          </HandPanel>
          {myReaction && (
            <ReactionBubble key={myReaction.key} reaction={myReaction.reaction} style={styles.myReaction} />
          )}
          </View>

          {/* Bet picker and actions */}
          {canAct && !waitingForReady && !pickerBelow && betPicker}

          <View style={[styles.actions, pickerBelow && styles.actionsAbovePicker]}>
            {canReact && <ReactionButton open={reactionsOpen} onPress={toggleReactions} />}
            {finished ? (
              <>
                <Button label="Leave" variant="secondary" onPress={leave} style={{ flex: 1 }} />
                {isPublic ? (
                  <Text style={[styles.roomHint, tabularNums, { flex: 1.7, alignSelf: 'center', marginBottom: 0 }]}>
                    {nextGameLine}
                  </Text>
                ) : model.isHost ? (
                  <Button
                    label="Play again"
                    onPress={() => hostAction('start_game')}
                    disabled={state.players.length < 2}
                    style={{ flex: 1.7 }}
                  />
                ) : state.me.role === 'spectator' && state.players.length < state.room.max_players ? (
                  <Button label="Join next game" onPress={() => hostAction('sit')} style={{ flex: 1.7 }} />
                ) : (
                  <Text style={[styles.roomHint, { flex: 1.7, alignSelf: 'center', marginBottom: 0 }]}>
                    Waiting for the host
                  </Text>
                )}
              </>
            ) : watching || iAmOut ? (
              <Button label="Leave" variant="secondary" onPress={leave} style={{ flex: 1 }} />
            ) : waitingForReady ? (
              <Button
                label={
                  (model.iAmReady ? `Waiting for others (${readyCount})` : 'Next deal') +
                  (nextDealIn !== null && verdictShown ? ` · ${nextDealIn}s` : '')
                }
                onPress={ready}
                disabled={model.iAmReady || net.sending || !verdictShown}
                style={{ flex: 1 }}
              />
            ) : (
              <>
                <Button
                  label="Check"
                  variant="secondary"
                  onPress={check}
                  disabled={!isMyTurn || !game?.last_bet || net.sending}
                  style={{ flex: 1 }}
                />
                <Button
                  label={betLabel}
                  onPress={placeBet}
                  dimmed={!isMyTurn || !betFigure || net.sending}
                  style={{ flex: 1.7 }}
                />
              </>
            )}
          </View>

          {/* The hand list sits under the buttons, nearest the thumb. */}
          {canAct && !waitingForReady && pickerBelow && betPicker}

          {canReact && (
            <ReactionPanel
              open={reactionsOpen}
              onPick={sendReaction}
              onClose={() => setReactionsOpen(false)}
              // Clear of the actions row (and the hand list under it), so its close button stays in sight.
              bottom={canAct && !waitingForReady && pickerBelow ? pickerHeight + ACTIONS_ROW_HEIGHT : undefined}
            />
          )}
        </View>

        {/* Toast notifications */}
        <View style={styles.toastContainer} pointerEvents="none">
          {toasts.map((toast) => (
            <Appear key={toast.id} from={{ translateY: 8, blur: 4 }} duration={200} style={styles.toastSlot}>
              <View style={styles.toast} accessibilityLiveRegion="polite">
                <Text style={styles.toastText}>{toast.message}</Text>
              </View>
            </Appear>
          ))}
        </View>

        <FeedbackModal visible={showFeedbackModal} onClose={() => setShowFeedbackModal(false)} screenName="game" />
        <FeedbackModal
          visible={showBugReportModal}
          onClose={() => setShowBugReportModal(false)}
          screenName="game"
          debugLogs={debugLogger.exportLogs()}
          isBugReport={true}
        />
        <InstructionsModal
          visible={showInstructionsModal}
          onClose={() => setShowInstructionsModal(false)}
          outAt={outAt}
          cardsInPlay={finished ? undefined : model.cardsInPlay}
        />
        <SettingsSheet visible={showSettings} onClose={() => setShowSettings(false)} />
        {canReport && !isPublic && (
          <InviteSheet
            visible={showInvite}
            onClose={() => setShowInvite(false)}
            code={state.room.id}
            roomName={state.room.name}
          />
        )}
        {reportSheet}
      </Drawer>
    </SafeAreaView>
  );
}

const useStyles = createStyles((c, l) => ({
  screen: {
    flex: 1,
    backgroundColor: c.bg,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: theme.maxContentWidth,
    alignSelf: 'center',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.space.xl,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  banner: {
    backgroundColor: c.amber,
    paddingVertical: 6,
    paddingHorizontal: theme.space.lg,
  },
  bannerText: {
    color: c.onAmber,
    fontSize: theme.font.small,
    fontWeight: '600',
    textAlign: 'center',
  },
  // Join screen
  joinContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.space.xl,
  },
  joinContent: {
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
  },
  joinTitle: {
    fontSize: 28,
    fontWeight: '600',
    letterSpacing: -0.4,
    color: c.text,
  },
  joinSubtitle: {
    fontSize: theme.font.body,
    lineHeight: 20,
    color: c.textMuted,
    marginTop: 6,
  },
  // Waiting room
  // Waiting-room side margins follow the player's side margin setting, like Home, so the title, invite card, list and buttons share one edge.
  roomHeader: {
    paddingHorizontal: l.g,
    paddingTop: theme.space.xl,
    paddingBottom: theme.space.lg,
  },
  roomTitle: {
    fontSize: 28,
    fontWeight: '600',
    letterSpacing: -0.4,
    color: c.text,
  },
  roomSubtitle: {
    fontSize: theme.font.body,
    color: c.textMuted,
    marginTop: 4,
  },
  invite: {
    paddingHorizontal: l.g,
    paddingBottom: theme.space.lg,
  },
  roomList: {
    paddingHorizontal: l.g,
    paddingBottom: theme.space.lg,
  },
  roomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
  },
  roomRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.hairlineStrong,
  },
  roomSeat: {
    width: 18,
    fontSize: theme.font.body,
    color: c.textFaint,
  },
  roomPlayer: {
    flex: 1,
    fontSize: 16,
    color: c.text,
  },
  roomTag: {
    fontSize: theme.font.small,
    fontWeight: '500',
    color: c.textMuted,
    backgroundColor: c.control,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  roomOpenSeat: {
    color: c.textFaint,
  },
  roomNeedMore: {
    marginTop: 12,
    fontSize: theme.font.body,
    lineHeight: 20,
    color: c.textMuted,
  },
  roomFooter: {
    paddingHorizontal: l.g,
    paddingTop: theme.space.md,
    paddingBottom: theme.space.lg,
    gap: 8,
  },
  roomHint: {
    fontSize: theme.font.body,
    color: c.textMuted,
    textAlign: 'center',
    marginBottom: 4,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  limitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: theme.space.sm,
  },
  limitTitle: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  limitHint: {
    fontSize: theme.font.small,
    color: c.textMuted,
    marginTop: 2,
  },
  stepper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.hairlineStrong,
  },
  stepperDisabled: {
    opacity: 0.35,
  },
  // Game
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: l.g,
    paddingTop: 10,
    paddingBottom: 6,
  },
  topBarSide: {
    width: 96,
    flexDirection: 'row',
    alignItems: 'center',
  },
  topBarRight: {
    justifyContent: 'flex-end',
    gap: 10,
  },
  topBarCenter: {
    flex: 1,
    alignItems: 'center',
  },
  topBarTitle: {
    fontSize: theme.font.body,
    fontWeight: '600',
    color: c.text,
  },
  topBarSubtitle: {
    fontSize: theme.font.caption,
    color: c.textMuted,
    marginTop: 1,
  },
  picker: {
    paddingTop: 14,
  },
  // An open bet dropdown floats over the hand and table above.
  pickerRaised: {
    paddingTop: 10,
    zIndex: 10,
    elevation: 10,
  },
  pickerBelow: {
    paddingTop: 0,
    paddingBottom: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: l.g,
    paddingTop: 12,
    paddingBottom: 12,
  },
  actionsAbovePicker: {
    paddingBottom: 10,
  },
  myReaction: {
    position: 'absolute',
    left: l.g,
    bottom: '100%',
    marginBottom: -6,
    zIndex: 5,
  },
  looseReactions: {
    position: 'absolute',
    top: theme.space.sm,
    right: l.g,
    alignItems: 'flex-end',
    gap: 6,
  },
  toastContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 150,
    alignItems: 'center',
    gap: 8,
  },
  toast: {
    backgroundColor: c.surfaceActive,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
    ...(elevation('raised', c.scheme) as object),
  },
  toastSlot: {
    maxWidth: '80%',
  },
  toastText: {
    color: c.text,
    fontSize: theme.font.body,
    fontWeight: '500',
    textAlign: 'center',
  },
}));

export default Game;
