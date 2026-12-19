import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import PlayingCard, { CardSize, cardSize, useFaceRadius } from '@/components/ui/PlayingCard';
import { theme, tabularNums, colorTransition, balance } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { BetCard, BetCheck, betShort, betTitle, findFigure } from '@/utils/bets';
import { Appear, Flash, FlipCard, Focus, Shake } from '@/components/ui/motion';
import { REVEAL_FINAL, RevealStep, SLOT_MS } from './useRevealSequence';
import ReactionBubble from './ReactionBubble';
import { Avatar } from '@/components/profile/Avatar';
import { LivesArc, livesAtStart, livesLeft } from './Lives';
import type { ShownReaction } from './reactions';
/**
 * How each opponent's seat is laid out. Both put the picture and name first and the cards held
 * below them: 'classic' adds the last bet as text underneath, the experimental table's 'bet_cards'
 * draws it as cards above the picture.
 */
export type SeatStyle = 'classic' | 'bet_cards';

export interface TablePlayer {
  id: string;
  name: string;
  isYourTurn: boolean;
  isMe?: boolean;
  hand_count: number;
  last_bet: string;
  is_active: boolean;
  /** False while the player has lost their connection (their seat is kept). */
  connected?: boolean;
  /** The emoji drawn above the name (the robot for bots). */
  avatar?: string;
  isBot?: boolean;
}

export interface TableReveal {
  /** Revealed hands keyed by player id. */
  hands: Record<string, BetCard[]>;
  check: BetCheck;
  /** Whether the bet turned out to be true. */
  betWasTrue: boolean;
  checkerId?: string;
  loserId?: string;
  loserName?: string;
}

interface TableViewProps {
  /** Everyone except the local player, in turn order. */
  opponents: TablePlayer[];
  me?: TablePlayer;
  betName?: string | null;
  bettorId?: string;
  /** Earlier bets in this deal, oldest first. */
  trail: string[];
  reveal?: TableReveal;
  winnerName?: string;
  iWon?: boolean;
  /** How far the reveal has played (see useRevealSequence); the end by default. */
  revealStep?: number;
  /** The reveal is being played out, rather than shown in its final state. */
  revealAnimated?: boolean;
  /** Holding this many cards puts a player out: one slot each. */
  outAt: number;
  /** Reactions players are showing right now, by player id. */
  reactions?: Record<string, ShownReaction>;
  /** How each opponent's seat is laid out (the experimental view tries others). */
  seatStyle?: SeatStyle;
  /** Replaces "X checks Y's bet" above a reveal (the tutorial shows what a check would have found). */
  revealCaption?: string;
}

const nameOf = (player: TablePlayer | undefined, fallback = 'Someone') =>
  player ? (player.isMe ? 'You' : player.name) : fallback;

/** Whether any card in this player's revealed hand counts towards the bet. */
const holdsMatch = (reveal: TableReveal | undefined, playerId: string) =>
  !!reveal?.hands[playerId]?.some((_, index) => reveal.check.matched.has(`${playerId}:${index}`));

/** Revealed hands are shown a size up, whatever the table size, so they read at a glance. */
const REVEAL_CARD: CardSize = 'md';
/** How far players whose cards decide the check come forward once the verdict lands. */
const FOREGROUND_SCALE = 1.14;
/** How much bigger the name of the player whose turn it is grows. */
const TURN_SCALE = 1.25;
/** Horizontal padding of a cell (both sides). */
const CELL_PADDING = 4;
/** One play of the robot's moving picture, two mouth movements (672 ms), plus a little slack. */
const BOT_BET_MS = 750;

/**
 * Counts up each time a bot makes a new bet, and is 0 again once the robot has played
 * through: its picture moves while this is above 0. A bet already on the table when the
 * seat first shows (joining mid-deal) doesn't count.
 */
function useBotBetFlourish(player: TablePlayer, isBettor: boolean) {
  const [playing, setPlaying] = useState(0);
  const [seen, setSeen] = useState(player.last_bet);
  const fresh = !!player.isBot && isBettor && !!player.last_bet && player.last_bet !== seen;
  if (player.last_bet !== seen) {
    setSeen(player.last_bet);
    if (fresh) setPlaying((n) => n + 1);
  }
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setPlaying(0), BOT_BET_MS);
    return () => clearTimeout(timer);
  }, [playing]);
  return playing;
}

/**
 * Space between `count` cards `width` wide so the row fits `budget`: the usual
 * `gap` when there is room, else a negative margin that overlaps them, never
 * covering more than two thirds of a card.
 */
const fitGap = (count: number, width: number, gap: number, budget: number) => {
  if (count < 2 || count * width + (count - 1) * gap <= budget) return gap;
  return Math.max(-width * 0.65, Math.floor((budget - count * width) / (count - 1)));
};

function OpponentCell({
  player,
  compact,
  reveal,
  isBettor,
  order,
  step,
  animated,
  outAt,
  width,
  reaction,
  seatStyle,
}: {
  player: TablePlayer;
  compact: boolean;
  reveal?: TableReveal;
  isBettor: boolean;
  /** Position at the table, so hands turn over one after another. */
  order: number;
  step: number;
  animated: boolean;
  outAt: number;
  /** Width of the cell, to fit the cards in. */
  width: number;
  reaction?: ShownReaction;
  seatStyle: SeatStyle;
}) {
  const faceRadius = useFaceRadius(REVEAL_CARD);
  const styles = useStyles();
  const c = useColors();
  const betFlourish = useBotBetFlourish(player, isBettor);
  const slotSize: CardSize = compact ? 'xs' : 'sm';
  /** Last bet drawn as cards above the picture. */
  const betAbove = seatStyle === 'bet_cards';
  const held = Math.min(player.hand_count, outAt);
  const avatarSize = compact ? 30 : 38;
  const arcRadius = Math.round(avatarSize * 0.6);
  const arcSize = 2 * (arcRadius + 2);
  const revealedHand = reveal?.hands[player.id];
  // The result is known from the first frame, but each part waits for its beat.
  const isLoser = !!reveal && reveal.loserId === player.id && step >= RevealStep.PENALTY;
  const isChecker = !!reveal && reveal.checkerId === player.id;
  const highlightMatches = step >= RevealStep.VERDICT;
  /** Holds cards that decide the check: brought forward once the verdict lands. */
  const inFocus = highlightMatches && holdsMatch(reveal, player.id);
  /** Out of the game because of this very deal: their hand stays on show for the reveal. */
  const knockedOut = isLoser && !player.is_active;
  /** Cards that count against their lives. In a reveal, go by the hand on show and take the life
   *  only when the penalty card lands, so the arc never gives the result away early. */
  const livesHeld = revealedHand ? revealedHand.length + (isLoser ? 1 : 0) : player.hand_count;

  /** A full hand on a crowded table: the cards overlap to fit their column. */
  // Counts the penalty card from the start, so the spacing never changes mid-reveal.
  const shownCount = revealedHand ? revealedHand.length + (reveal!.loserId === player.id ? 1 : 0) : held;
  const spacing = fitGap(
    shownCount,
    cardSize(revealedHand ? REVEAL_CARD : slotSize).w,
    revealedHand ? (compact ? 3 : 4) : compact ? 2 : 3,
    width - CELL_PADDING,
  );
  const overlap = spacing < 0 ? spacing : 0;
  const after = (index: number) => (index > 0 ? { marginLeft: spacing } : undefined);

  let slots: React.ReactNode;
  // Only the cards held: no outlines for the ones still to come before the player is out.
  if (!player.is_active && !revealedHand) {
    slots = null;
  } else if (revealedHand) {
    const isMatch = (index: number) => reveal!.check.matched.has(`${player.id}:${index}`);
    const faceOf = (card: BetCard, index: number) => (
      <PlayingCard
        rank={card.rank}
        suit={card.suit}
        size={REVEAL_CARD}
        highlighted={highlightMatches && isMatch(index)}
      />
    );
    const place = (index: number) => [
      after(index),
      // A matching card sits above its neighbours so its ring is never covered.
      highlightMatches && isMatch(index) ? { zIndex: 1 } : null,
    ];
    slots = (
      <>
        {revealedHand.map((card, index) => (
          // Once the verdict lands, cards that play no part in it fade back.
          <Focus key={index} dim={highlightMatches && !isMatch(index)} radius={faceRadius} style={place(index)}>
            {step < RevealStep.HANDS ? (
              <PlayingCard variant="back" size={REVEAL_CARD} />
            ) : animated ? (
              <FlipCard
                delay={order * 90 + index * 50}
                back={<PlayingCard variant="back" size={REVEAL_CARD} />}
                face={faceOf(card, index)}
              />
            ) : (
              faceOf(card, index)
            )}
          </Focus>
        ))}
        {isLoser && (
          // Filled when it overlaps, so the card beneath does not show through its outline.
          <View
            style={[
              revealedHand.length > 0 && { marginLeft: spacing },
              overlap ? { zIndex: 2, borderRadius: 6, backgroundColor: c.bg } : null,
            ]}
          >
            {animated ? (
              <Appear from={{ translateY: -18, scale: 1.4, rotate: -12 }} duration={320}>
                <PlayingCard variant="penalty" rank="+1" size={REVEAL_CARD} />
              </Appear>
            ) : (
              <PlayingCard variant="penalty" rank="+1" size={REVEAL_CARD} />
            )}
          </View>
        )}
      </>
    );
  } else {
    slots = Array.from({ length: held }).map((_, index) => (
      <PlayingCard key={index} variant="back" size={slotSize} style={after(index)} />
    ));
  }

  /** Something more pressing than the player's last bet, shown in its place. */
  let status: string | null = null;
  let detailColor: string = isBettor ? c.text : c.textMuted;
  if (knockedOut) {
    status = 'Knocked out';
    detailColor = c.red;
  } else if (!player.is_active && !revealedHand) {
    status = 'Out';
    detailColor = c.textMuted;
  } else if (isLoser) {
    status = 'Takes a card';
    detailColor = c.red;
  } else if (isChecker) {
    status = 'Checked';
    detailColor = c.text;
  } else if (player.connected === false) {
    status = player.isYourTurn ? 'Away · waiting' : 'Away';
    detailColor = c.amber;
  }
  const detail = status ?? (player.last_bet ? betShort(player.last_bet) : ' ');
  const detailText = (
    <Text style={[styles.cellDetail, { color: detailColor }]} numberOfLines={1}>
      {detail}
    </Text>
  );
  const withAvatar = !!player.avatar;
  const bubble = reaction && (
    // Hangs from the bottom of the row above the name (or, with a picture, from just above the
    // picture), so its tail points at the player; a new one replaces it.
    <ReactionBubble
      key={reaction.key}
      reaction={reaction.reaction}
      size={compact ? 'sm' : 'md'}
      style={[styles.cellReaction, withAvatar && styles.avatarReaction]}
    />
  );

  const emphasised = reveal ? isLoser || inFocus : player.isYourTurn;
  /** Whose turn it is: their name grows, like the artist in the middle of a carousel. */
  const onTurn = !reveal && player.isYourTurn && player.is_active;

  return (
    <Focus scale={inFocus ? FOREGROUND_SCALE : 1}>
    <Shake trigger={animated && isLoser} style={[styles.cell, !player.is_active && !revealedHand && styles.cellOut]}>
      {betAbove && (
        <View style={[styles.slots, { minHeight: compact ? 22 : 30 }]}>
          {status ? (
            detailText
          ) : player.last_bet && !reveal ? (
            // Earlier bets than the one on the table fade back.
            <BetCardsRow betName={player.last_bet} size={slotSize} width={width - CELL_PADDING} shows={isBettor ? 1 : 0.45} />
          ) : (
            // Hidden during a reveal, so the eye goes to the hands being turned over.
            <Text style={styles.cellDetail}> </Text>
          )}
        </View>
      )}
      {withAvatar ? (
        <View style={styles.avatar} accessibilityLabel={player.isBot ? `${player.name} is a bot` : undefined}>
          {/* The still picture stays put; the moving one plays on top of it and is removed after.
              Swapping one for the other made the picture blink while the still one loaded. */}
          <View>
            {(player.is_active || revealedHand) && (
              // Under the face, drawn first so the picture sits on top where they meet.
              <LivesArc
                lives={livesLeft(livesHeld, outAt)}
                total={livesAtStart(outAt)}
                size={arcSize}
                radius={arcRadius}
                pulse={player.isYourTurn && !reveal}
                style={{ position: 'absolute', left: (avatarSize - arcSize) / 2, top: (avatarSize - arcSize) / 2 }}
              />
            )}
            <Avatar emoji={player.avatar!} size={avatarSize} />
            {betFlourish > 0 && (
              // A new key per bet starts the moving picture from its first frame.
              <Avatar
                key={`bet-${betFlourish}`}
                emoji={player.avatar!}
                size={avatarSize}
                animated
                style={StyleSheet.absoluteFill}
              />
            )}
          </View>
          {bubble}
        </View>
      ) : (
        // No picture: the bubble hangs just above the name.
        bubble && <View style={styles.reactionAnchor}>{bubble}</View>
      )}
      {/* Narrower while grown, so the bigger name still fits its column. */}
      <Focus scale={onTurn ? TURN_SCALE : 1} style={{ maxWidth: onTurn ? `${100 / TURN_SCALE}%` : '100%' }}>
        <Text
          style={[
            styles.cellName,
            compact && styles.cellNameCompact,
            colorTransition,
            emphasised && styles.cellNameActive,
            isLoser && { color: c.red },
          ]}
          numberOfLines={1}
        >
          {player.name}
        </Text>
      </Focus>
      <View style={[styles.slots, { minHeight: revealedHand ? 40 : compact ? 20 : 28 }]}>{slots}</View>
      {!betAbove && detailText}
    </Shake>
    </Focus>
  );
}

/** Opacity of earlier bets on the table, newest first. */
const HISTORY_FADE = [0.8, 0.55, 0.35];

/**
 * A bet as small cards. `shows` (0 to 1) fades it back by laying a tint of the page
 * colour over each card rather than lowering its opacity: Safari leaves a smear of
 * faded cards behind while they slide in.
 */
function BetCardsRow({ betName, size, width, shows = 1 }: { betName: string; size: CardSize; width: number; shows?: number }) {
  const styles = useStyles();
  const c = useColors();
  const figure = findFigure(betName);
  if (!figure) return null;
  const { w } = cardSize(size);
  const r = useFaceRadius(size);
  const gap = fitGap(figure.cards.length, w, 2, width);
  return (
    <View style={styles.betCards} accessibilityLabel={`Bet ${betTitle(betName)}`}>
      {figure.cards.map((card, index) => (
        <View key={index} style={index > 0 ? { marginLeft: gap } : undefined}>
          <PlayingCard rank={card.rank} suit={card.suit} size={size} />
          {shows < 1 && (
            <View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundColor: c.bg, opacity: 1 - shows }]}
            />
          )}
        </View>
      ))}
    </View>
  );
}

/**
 * The cards a bet claims. During a reveal, `found` says which turned up and
 * `shown` how many of them have been looked for so far; the rest stay as outlines.
 */
function FigureCards({
  betName,
  found,
  shown,
  animated = false,
}: {
  betName: string;
  found?: boolean[];
  shown?: number;
  animated?: boolean;
}) {
  const styles = useStyles();
  const figure = findFigure(betName);
  if (!figure) return null;
  return (
    <View style={styles.figure}>
      {figure.cards.map((card, index) => {
        const ghost = <PlayingCard variant="ghost" rank={card.rank || card.suit} size="lg" />;
        if (!found) return <PlayingCard key={index} rank={card.rank} suit={card.suit} size="lg" />;
        if (shown !== undefined && index >= shown) return <React.Fragment key={index}>{ghost}</React.Fragment>;
        const result = found[index] ? (
          <PlayingCard rank={card.rank} suit={card.suit} size="lg" />
        ) : (
          <PlayingCard variant="ghost" rank={card.rank || card.suit} size="lg" style={styles.missing} />
        );
        if (!animated) return <React.Fragment key={index}>{result}</React.Fragment>;
        return found[index] ? (
          <Appear key={index} from={{ scale: 1.18, translateY: -10 }} duration={280}>
            {result}
          </Appear>
        ) : (
          <Shake key={index} trigger>
            {result}
          </Shake>
        );
      })}
    </View>
  );
}

/** Counts up to `total`, one every `every` ms, while `running`. */
function useCountUp(total: number, running: boolean, every: number) {
  const [count, setCount] = useState(0);
  // Reset as soon as a new run starts, during render: resetting in the effect
  // below would let one frame paint the last run's final count first.
  const [wasRunning, setWasRunning] = useState(running);
  if (running !== wasRunning) {
    setWasRunning(running);
    if (running) setCount(0);
  }
  useEffect(() => {
    if (!running) return;
    let n = 0;
    const timer = setInterval(() => {
      n += 1;
      setCount(n);
      if (n >= total) clearInterval(timer);
    }, every);
    return () => clearInterval(timer);
  }, [running, total]);
  return count;
}

export default function TableView({
  opponents,
  me,
  betName,
  bettorId,
  trail,
  reveal,
  winnerName,
  iWon,
  revealStep = REVEAL_FINAL,
  revealAnimated = false,
  outAt,
  reactions,
  seatStyle = 'classic',
  revealCaption,
}: TableViewProps) {
  const styles = useStyles();
  const c = useColors();
  const screen = useWindowDimensions();
  // Measured once laid out; until then, a guess from the screen.
  const [gridWidth, setGridWidth] = useState(() => Math.min(screen.width, theme.maxContentWidth) - 2 * theme.space.lg);
  const step = reveal ? revealStep : REVEAL_FINAL;
  const animated = !!reveal && revealAnimated;
  const needed = reveal?.check.needed ?? 0;
  const counted = useCountUp(needed, animated && step === RevealStep.COUNT, SLOT_MS);
  const everyone = me ? [...opponents, me] : opponents;
  const bettor = everyone.find((player) => player.id === bettorId);
  const turnPlayer = everyone.find((player) => player.isYourTurn);
  const compact = opponents.length > 3;
  const columns = compact ? 4 : Math.max(opponents.length, 1);

  let stage: React.ReactNode;
  // The winner's entrance, a once-a-game moment: the parts arrive 100ms apart.
  // No blur: on iPhone Safari a blurring line of text drew a stray coloured line above it.
  const enter = { translateY: 12, scale: 1.08 };
  if (winnerName && !reveal) {
    // The game ended without a check (everyone else left), so there is no reveal to keep.
    stage = (
      <>
        {iWon && <Flash color={c.lightGlow} />}
        <Appear from={enter} duration={300}>
          <Text style={styles.caption}>Game over</Text>
        </Appear>
        <Appear from={enter} duration={300} delay={100}>
          <Text style={[styles.verdict, balance]} accessibilityLiveRegion="polite">
            {iWon ? 'You win' : `${winnerName} wins`}
          </Text>
        </Appear>
        <Appear from={enter} duration={300} delay={200}>
          <Text style={styles.sub}>Last player standing</Text>
        </Appear>
      </>
    );
  } else if (reveal && betName) {
    const checker = everyone.find((player) => player.id === reveal.checkerId);
    const loser = everyone.find((player) => player.id === reveal.loserId);
    const loserLabel = loser ? nameOf(loser) : reveal.loserName;
    const loserOut = !!loser && !loser.is_active;
    const you = loserLabel === 'You';
    const outcome = loserOut
      ? `${loserLabel} ${you ? 'are' : 'is'} out of the game`
      : `${loserLabel} ${you ? 'take' : 'takes'} a card`;
    const checkerLabel = nameOf(checker);
    const bettorLabel = nameOf(bettor);
    const shown = step < RevealStep.COUNT ? 0 : step === RevealStep.COUNT && animated ? counted : needed;
    const foundSoFar = reveal.check.slots.slice(0, shown).filter(Boolean).length;
    const verdict = step >= RevealStep.VERDICT;
    const verdictText = reveal.betWasTrue ? "It's there" : 'Bluff';
    const verdictStyle = [styles.verdict, !reveal.betWasTrue && { color: c.red }];
    // The check that ended the game plays out, then its verdict gives way to the winner;
    // the cards that decided it stay above.
    const gameWon = !!winnerName && step >= RevealStep.DONE;
    stage = (
      <>
        {verdict && animated && !gameWon && (
          <Flash color={reveal.betWasTrue ? c.lightGlow : c.redGlow} />
        )}
        {gameWon && iWon && <Flash color={c.lightGlow} />}
        <Text style={styles.caption}>
          {revealCaption ??
            `${checkerLabel} ${checkerLabel === 'You' ? 'check' : 'checks'} ${bettorLabel === 'You' ? 'your' : `${bettorLabel}'s`} bet`}
        </Text>
        <FigureCards betName={betName} found={reveal.check.slots} shown={shown} animated={animated} />
        <Text style={[styles.count, tabularNums, shown === 0 && { opacity: 0 }]}>
          {`${foundSoFar} of ${needed} on the table`}
        </Text>
        {gameWon ? (
          <>
            <Appear from={enter} duration={300}>
              {/* Not clipped to one line: Safari draws a stray line along a clipped edge while it blurs. */}
              <Text style={[styles.verdict, balance]} accessibilityLiveRegion="assertive">
                {iWon ? 'You win' : `${winnerName} wins`}
              </Text>
            </Appear>
            <Appear from={enter} duration={300} delay={100}>
              <Text style={styles.sub}>Game over · last player standing</Text>
            </Appear>
          </>
        ) : verdict ? (
          animated ? (
            <Appear from={{ scale: 1.9, rotate: reveal.betWasTrue ? 0 : -8 }} duration={300}>
              <Text style={verdictStyle} accessibilityLiveRegion="assertive">
                {verdictText}
              </Text>
            </Appear>
          ) : (
            <Text style={verdictStyle}>{verdictText}</Text>
          )
        ) : (
          <Text style={[styles.verdict, styles.question]} numberOfLines={1} adjustsFontSizeToFit>
            {`${betTitle(betName)}?`}
          </Text>
        )}
        {/* Kept as a blank line until its beat, so the layout never jumps and nothing is announced early. */}
        {!gameWon && (
          <Text style={styles.sub} accessibilityLiveRegion="polite">
            {loserLabel && step >= RevealStep.PENALTY ? outcome : ' '}
          </Text>
        )}
      </>
    );
  } else if (betName) {
    const earlier = trail.slice(0, -1).slice(-3);
    // Each new bet settles in briefly (200ms, a 6px lift) so a change on the table is noticed, not missed.
    stage = (
      <Appear key={betName} from={{ translateY: 6 }} duration={200} style={styles.stageGroup}>
        <Text style={styles.caption}>{bettor ? (bettor.isMe ? 'You bet' : `${bettor.name} bets`) : 'Current bet'}</Text>
        <FigureCards betName={betName} />
        <Text style={styles.title}>{betTitle(betName)}</Text>
        {seatStyle === 'bet_cards' && earlier.length > 0 ? (
          // The bets before this one as cards, oldest first and faintest.
          <View style={styles.history} accessibilityLabel={`after ${earlier.map((name) => betTitle(name)).join(', ')}`}>
            <Text style={styles.sub}>after</Text>
            {earlier.map((name, index) => (
              <BetCardsRow
                key={`${index}:${name}`}
                betName={name}
                size="sm"
                width={Infinity}
                shows={HISTORY_FADE[earlier.length - 1 - index]}
              />
            ))}
          </View>
        ) : (
          <Text style={styles.sub}>
            {earlier.length > 0 ? `after ${earlier.map((name) => betShort(name)).join(', ')}` : ' '}
          </Text>
        )}
      </Appear>
    );
  } else {
    stage = (
      <>
        <Text style={styles.caption}>New deal</Text>
        <Text style={[styles.title, { color: c.textMuted }]}>No bet yet</Text>
        <Text style={styles.sub}>
          {turnPlayer ? (turnPlayer.isMe ? 'You open the betting' : `${turnPlayer.name} opens the betting`) : ' '}
        </Text>
      </>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.grid} onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}>
        {opponents.map((player, index) => (
          // Players brought forward in a reveal are drawn above their neighbours.
          <View
            key={player.id}
            style={{ width: `${100 / columns}%`, zIndex: reactions?.[player.id] ? 2 : holdsMatch(reveal, player.id) ? 1 : 0 }}
          >
            <OpponentCell
              player={player}
              compact={compact}
              reveal={reveal}
              isBettor={!!betName && player.id === bettorId}
              order={index}
              step={step}
              animated={animated}
              outAt={outAt}
              width={gridWidth / columns}
              reaction={reactions?.[player.id]}
              seatStyle={seatStyle}
            />
          </View>
        ))}
      </View>
      <View style={styles.stage}>{stage}</View>
    </ScrollView>
  );
}

const useStyles = createStyles((c, l) => ({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: l.g,
    // Room above the seats for a two-line reaction bubble over a picture, which the scroll view
    // would cut off (the web clips it; the pictures sit at the very top of each seat).
    paddingTop: 44,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 14,
  },
  cell: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 2,
  },
  cellOut: {
    opacity: 0.35,
  },
  cellReaction: {
    position: 'absolute',
    // Wider than the cards, centred on them (the bubble itself stays within the seat).
    left: -70,
    right: -70,
    // The tail's tip reaches into the gap above the name.
    bottom: -3,
    zIndex: 3,
  },
  avatar: {
    alignItems: 'center',
  },
  reactionAnchor: {
    alignSelf: 'stretch',
    height: 0,
  },
  // Sits just above the picture.
  avatarReaction: {
    bottom: '100%',
    marginBottom: 2,
  },
  slots: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  cellName: {
    fontSize: 13,
    color: c.textMuted,
    maxWidth: '100%',
  },
  cellNameCompact: {
    fontSize: 12,
  },
  cellNameActive: {
    color: c.text,
    fontWeight: '600',
  },
  betCards: {
    flexDirection: 'row',
  },
  history: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 10,
    rowGap: 6,
  },
  cellDetail: {
    fontSize: theme.font.caption,
    maxWidth: '100%',
  },
  stage: {
    flex: 1,
    minHeight: 170,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: theme.space.lg,
  },
  figure: {
    flexDirection: 'row',
    gap: 6,
  },
  caption: {
    fontSize: theme.font.small,
    color: c.textMuted,
    textAlign: 'center',
  },
  title: {
    fontSize: theme.font.title,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: c.text,
    textAlign: 'center',
  },
  sub: {
    fontSize: theme.font.caption,
    color: c.textMuted,
    textAlign: 'center',
  },
  count: {
    fontSize: theme.font.small,
    color: c.textMuted,
    textAlign: 'center',
  },
  stageGroup: {
    alignItems: 'center',
    gap: 12,
  },
  verdict: {
    fontSize: 40,
    lineHeight: 46,
    fontWeight: '700',
    letterSpacing: -0.8,
    color: c.text,
    textAlign: 'center',
  },
  // The bet as an open question until the verdict replaces it, at the same size so nothing jumps.
  question: {
    color: c.textFaint,
    fontWeight: '600',
    fontSize: 26,
  },
  missing: {
    borderColor: c.red,
  },
}));
