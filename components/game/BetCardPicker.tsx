import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutAnimation,
  PanResponder,
  PanResponderGestureState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Icon } from 'react-native-elements';
import PlayingCard from '@/components/ui/PlayingCard';
import { theme } from '@/constants/theme';
import { createStyles, useColors } from '@/hooks/useThemedStyles';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { BET_CATEGORIES, betTitle, categoryForIndex, figureIndex, figures } from '@/utils/bets';
import { pathOf, resolve } from './BetSelect';
import { hoverTick, openTick, pickTick } from './HoldSelect';

interface BetCardPickerProps {
  /** The bet the card shows, every time it changes ('' when there is none). It is always a legal bet. */
  onChange: (figureName: string) => void;
  /** Index of the lowest bet that beats the current one. */
  firstAvailableFigure: number;
  /** Not the player's turn: the card shows but can't be changed. */
  disabled?: boolean;
}

const LAST = figures.length - 1;
const LAST_COL = BET_CATEGORIES.length - 1;

/** One bet in the open list, and the list's padding around them. */
const OPTION_H = 48;
const LIST_PAD = 6;
/** The open list's bar of hand types, along its bottom. */
const BAR_H = 52;
/** How far the open list's bets follow a sideways swipe, and arrive from as the hand type changes. */
const SHIFT = 24;

/** Movement before a touch counts as a swipe rather than a tap. */
const SLOP = 8;
/** Finger travel for one bet on the card; the bet travels with it, fading out as the next fades in. */
const FACE_STEP = 64;
/** A card swipe of this many bets, or this fast (px/ms), moves on to the next one. */
const COMMIT_ROWS = 0.3;
const COMMIT_V = 0.35;
/** A sideways swipe this long moves to the next hand type. */
const COMMIT_X = 48;
/** How far past either end the content follows a finger, in bets or hand types. */
const EDGE_ROWS = 0.5;
const EDGE_COLS = 0.12;

/** Critically damped, so it lands without passing the bet; the finger's speed carries into it. */
const SPRING = { stiffness: 300, damping: 2 * Math.sqrt(300), mass: 1, overshootClamping: true };
const MAX_VELOCITY = 12;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const nativeDriver = Platform.OS !== 'web';

/** Follows the finger less the further it goes, and never past `limit`. */
const rubber = (distance: number, limit: number) => limit * (1 - Math.exp(-distance / limit));
/** `value` kept to [lo, hi], with a rubber band past either end. */
const band = (value: number, lo: number, hi: number, limit: number) =>
  value < lo ? lo - rubber(lo - value, limit) : value > hi ? hi + rubber(value - hi, limit) : value;
const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));
const clampIndex = (index: number, first: number) => Math.max(first, Math.min(LAST, index));

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// The bets as a grid: one column per hand type, left to right, its bets stacked with the highest on top.
const colOf = (index: number) => BET_CATEGORIES.indexOf(categoryForIndex(Math.min(index, LAST)));
const localOf = (index: number) => index - categoryForIndex(index).startIndex;
const indexAt = (col: number, local: number) => BET_CATEGORIES[col].startIndex + local;
/** The lowest bet still legal in a column, counted from its bottom. */
const lowOf = (col: number, first: number) => Math.max(0, first - BET_CATEGORIES[col].startIndex);
const highOf = (col: number) => BET_CATEGORIES[col].endIndex - BET_CATEGORIES[col].startIndex;

// Two pair and full house name two ranks, and each gets its own picker: the first ranks on the
// left, the second on the right. Ranks count from nines (0) to aces (5).
const RANKS = ['9', 'T', 'J', 'Q', 'K', 'A'];
const RANK_NAMES = ['Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'];
type Split = { counts: [number, number]; joiner: string; parts: [string, string] };
const SPLITS: Record<string, Split> = {
  two_pair: { counts: [2, 2], joiner: 'and', parts: ['Higher pair', 'Lower pair'] },
  full: { counts: [3, 2], joiner: 'over', parts: ['Three of a kind', 'Pair'] },
};
const splitOf = (col: number): Split | undefined => SPLITS[BET_CATEGORIES[col].key];
type Part = 'a' | 'b';

/** A two-rank bet's ranks: "full_A_K" -> [5, 4]. */
export function partsOf(index: number): [number, number] {
  const [a, b] = figures[index].name.split('_').slice(-2);
  return [RANKS.indexOf(a), RANKS.indexOf(b)];
}

/** The bet in a two-rank column with ranks `a` and `b`; null if there is none, or it is too low. */
export function splitIndex(col: number, a: number, b: number, first: number): number | null {
  const index = figureIndex(`${BET_CATEGORIES[col].key}_${RANKS[a]}_${RANKS[b]}`);
  return index >= 0 && index >= first ? index : null;
}

/** The lowest first rank that still makes a legal bet. */
const lowestFirst = (col: number, first: number) => {
  for (let a = 0; a < RANKS.length; a++) if (RANKS.some((_, b) => splitIndex(col, a, b, first) !== null)) return a;
  return RANKS.length - 1;
};

/** Second ranks that make a legal bet with first rank `a`: two pair needs a lower one, a full house another one. */
const secondsFor = (col: number, a: number, first: number) => RANKS.map((_, b) => splitIndex(col, a, b, first) !== null);

/**
 * The second rank to go with first rank `a`: `b` if it fits, or else the
 * nearest one that does, trying the `prefer` side first. Raising a full
 * house's three onto its pair's rank swaps them over.
 */
export function fitSecond(col: number, a: number, b: number, first: number, prefer = -1): number {
  for (let distance = 0; distance < RANKS.length; distance++) {
    for (const side of distance === 0 ? [0] : [prefer, -prefer]) {
      const x = b + side * distance;
      if (x >= 0 && x < RANKS.length && splitIndex(col, a, x, first) !== null) return x;
    }
  }
  return b;
}

/** Where a bet sits in its column: [its row, -1], or in a two-rank column [first rank, second rank]. */
const targetsOf = (index: number): [number, number] => (splitOf(colOf(index)) ? partsOf(index) : [localOf(index), -1]);

/** What sets this bet apart within its hand type: "Aces over kings", "Queens", "Spades". */
export function detailOf(name: string): string {
  const title = betTitle(name);
  if (name === 'small_straight') return 'Nine to king';
  if (name === 'big_straight') return 'Ten to ace';
  if (name.startsWith('small_poker_')) return `Nine to king, ${title.replace('Small poker in ', '')}`;
  if (name.startsWith('big_poker_')) return `Ten to ace, ${title.replace('Big poker in ', '')}`;
  for (const prefix of ['Pair of ', 'Two pair, ', 'Three ', 'Full house, ', 'Four ', 'Flush in ']) {
    if (title.startsWith(prefix)) return capitalize(title.slice(prefix.length));
  }
  return title; // "Ace high"
}

/** Hand types that still hold a legal bet. */
const categoriesFrom = (first: number) => BET_CATEGORIES.filter((category) => category.endIndex >= first);

/** One bet up or down (`dir` 1 or -1), across hand types; null past either end. */
export function stepFrom(index: number, dir: number, first: number): number | null {
  const next = index + dir;
  return next < first || next > LAST ? null : next;
}

/** The last bet picked in each hand type this turn, to go back to. */
type Memory = Record<string, number>;

/**
 * The next or previous hand type's bet: the one last picked there, or else one
 * keeping the ranks already picked where it can (a pair of kings becomes three
 * kings); null past either end.
 */
export function categoryFrom(index: number, dir: number, first: number, memory: Memory = {}): number | null {
  const categories = categoriesFrom(first);
  const at = categories.findIndex((category) => category.key === categoryForIndex(index).key);
  const next = categories[at + dir];
  if (!next) return null;
  const remembered = memory[next.key];
  if (remembered !== undefined && remembered >= first) return remembered;
  const found = figureIndex(resolve({ category: next.key, path: pathOf(figures[index].name) }, first).figure?.name);
  return found < 0 ? next.startIndex : clampIndex(found, first);
}

/** The bet each column nearby would show: this one, and what a sideways swipe lands on. */
function columnBets(current: number, first: number, memory: Memory): Map<number, number> {
  const bets = new Map([[colOf(current), current]]);
  for (const dir of [1, -1]) {
    let index: number | null = current;
    for (let step = 0; step < 2 && index !== null; step++) {
      index = categoryFrom(index, dir, first, memory);
      if (index !== null) bets.set(colOf(index), index);
    }
  }
  return bets;
}

type Axis = 'x' | 'y';
/** Which way a swipe goes, from how far it has come: a swipe sticks to one axis. */
const axisOf = (s: { dx: number; dy: number }): Axis => (Math.abs(s.dx) > Math.abs(s.dy) ? 'x' : 'y');

/**
 * The bet as one outlined card, a window onto a grid of bets: a column for each
 * hand type, its bets stacked with the highest on top. Swipe down for the next
 * bet up and up for the next one down; past the end of a hand type the card
 * slides on to the next one. Swipe sideways for the next hand type. Tap it for
 * a taller window onto the same grid, which answers the same swipes.
 */
export default function BetCardPicker({ onChange, firstAvailableFigure: first, disabled = false }: BetCardPickerProps) {
  const styles = useStyles();
  const c = useColors();
  const reduced = useReducedMotion();
  const screen = useWindowDimensions();
  const exhausted = first > LAST;

  const [at, setAt] = useState(first);
  const current = clampIndex(at, first);

  const memory = useRef<Memory>({});
  if (!exhausted) memory.current[categoryForIndex(current).key] = current;

  // A new bet to beat: start again from the lowest one that does.
  useEffect(() => {
    memory.current = {};
    setAt(first);
  }, [first]);

  // What the card shows is the bet: the lowest one is ready to place without touching it.
  const shownName = exhausted ? '' : figures[current].name;
  useEffect(() => onChange(shownName), [shownName]);

  /** One column's width: the card's inside. */
  const [width, setWidth] = useState(Math.min(screen.width, theme.maxContentWidth) - 32 - 2 * OUTLINE);

  // ----- where the grid sits -----------------------------------------------------
  // All of it moves on the native thread; nothing re-renders while a finger moves.

  /** The column in view, fractional while it slides. */
  const colPos = useRef(new Animated.Value(colOf(first))).current;
  /** Each column's bet in view, counted from its bottom, fractional while it rolls. */
  const rowPos = useRef(BET_CATEGORIES.map(() => new Animated.Value(0))).current;
  /** Two pair and full house: the second rank in view; `rowPos` holds the first. */
  const bPos = useRef(BET_CATEGORIES.map(() => new Animated.Value(0))).current;
  /** Where each of those is headed (-1: not placed yet). */
  const rowTarget = useRef(BET_CATEGORIES.map(() => -1)).current;
  const bTarget = useRef(BET_CATEGORIES.map(() => -1)).current;
  const colTarget = useRef(-1);
  /** Reduced motion: the grid jumps and the content fades back in instead. */
  const fade = useRef(new Animated.Value(1)).current;
  const press = useRef(new Animated.Value(1)).current;
  const lastTick = useRef(current);

  /** What the gesture handlers (made once) need to know now. `open` is false from the moment the list starts closing. */
  const live = useRef({ current, first, disabled, reduced, width, open: false, left: 0 });
  live.current = { ...live.current, current, first, disabled, reduced, width };

  const bets = exhausted ? new Map<number, number>() : columnBets(current, first, memory.current);

  // Columns out of view wait on the bet a sideways swipe lands on; a new turn puts the grid back.
  useLayoutEffect(() => {
    if (exhausted) return;
    const col = colOf(current);
    if (colTarget.current !== col) {
      colTarget.current = col;
      colPos.setValue(col);
    }
    bets.forEach((index, column) => {
      const [row, b] = targetsOf(index);
      if (rowTarget[column] !== row) {
        rowTarget[column] = row;
        rowPos[column].setValue(row);
      }
      if (b >= 0 && bTarget[column] !== b) {
        bTarget[column] = b;
        bPos[column].setValue(b);
      }
    });
  });

  const animateTo = (value: Animated.Value, to: number, velocity = 0) => {
    if (live.current.reduced) return value.setValue(to);
    Animated.spring(value, {
      toValue: to,
      velocity: clamp(velocity, -MAX_VELOCITY, MAX_VELOCITY),
      ...SPRING,
      useNativeDriver: nativeDriver,
    }).start();
  };

  const tick = (index: number) => {
    if (index === lastTick.current) return;
    lastTick.current = index;
    hoverTick();
  };

  /**
   * Shows bet `next`: rolls its column to it, or slides sideways to its column.
   * `velocity` is in bets or columns a second, and belongs to `part` in a two-rank column.
   */
  const goTo = (next: number, velocity = 0, part: Part = 'a') => {
    const prev = live.current.current;
    const from = colOf(prev);
    const to = colOf(next);
    const [row, b] = targetsOf(next);
    if (to !== from) {
      // Still out of view.
      if (rowTarget[to] !== row) rowPos[to].setValue(row);
      if (b >= 0 && bTarget[to] !== b) bPos[to].setValue(b);
      rowTarget[to] = row;
      if (b >= 0) bTarget[to] = b;
      // Back from past its end.
      const [prevRow, prevB] = targetsOf(prev);
      rowTarget[from] = prevRow;
      animateTo(rowPos[from], prevRow);
      if (prevB >= 0) {
        bTarget[from] = prevB;
        animateTo(bPos[from], prevB);
      }
      colTarget.current = to;
      animateTo(colPos, to, velocity);
    } else {
      rowTarget[to] = row;
      animateTo(rowPos[to], row, part === 'a' ? velocity : 0);
      if (b >= 0) {
        bTarget[to] = b;
        animateTo(bPos[to], b, part === 'b' ? velocity : 0);
      }
    }
    if (live.current.reduced && next !== prev) {
      fade.setValue(0.3);
      Animated.timing(fade, { toValue: 1, duration: 160, easing: EASE_OUT, useNativeDriver: nativeDriver }).start();
    }
    tick(next);
    if (next !== prev) {
      live.current.current = next;
      setAt(next);
    }
  };

  /** The next or previous hand type; false if there is none. */
  const jumpColumn = useRef((dir: number) => {
    const { current: from, first: low } = live.current;
    const next = categoryFrom(from, dir, low, memory.current);
    if (next === null) return false;
    goTo(next);
    return true;
  }).current;

  /** Swipes on the card: the bet follows the finger, and lands on the next one. */
  const cardResponder = useRef(
    (() => {
    const step = FACE_STEP;
    const g = { axis: null as Axis | null, col: 0, part: 'a' as Part, startCol: 0, startRow: 0 };
    const wants = (s: PanResponderGestureState) =>
      !live.current.disabled && !live.current.open && (Math.abs(s.dx) > SLOP || Math.abs(s.dy) > SLOP);
    /** What a vertical swipe moves, and how far it can go. */
    const picker = () => {
      const low = live.current.first;
      if (!splitOf(g.col)) return { value: rowPos[g.col], lo: lowOf(g.col, low), hi: highOf(g.col) };
      if (g.part === 'a') return { value: rowPos[g.col], lo: lowestFirst(g.col, low), hi: RANKS.length - 1 };
      const fits = secondsFor(g.col, rowTarget[g.col], low);
      return { value: bPos[g.col], lo: fits.indexOf(true), hi: fits.lastIndexOf(true) };
    };
    /** The bet a vertical swipe would land on at row `row`, in bounds. */
    const betAt = (row: number, prefer: number) => {
      const low = live.current.first;
      if (!splitOf(g.col)) return indexAt(g.col, row);
      const [a, b] = g.part === 'a' ? [row, bTarget[g.col]] : [rowTarget[g.col], row];
      const second = g.part === 'a' ? fitSecond(g.col, a, b, low, row > rowTarget[g.col] ? -1 : 1) : fitSecond(g.col, a, b, low, prefer);
      return splitIndex(g.col, a, second, low) ?? live.current.current;
    };
    const settle = () => {
      animateTo(colPos, colTarget.current);
      animateTo(rowPos[g.col], rowTarget[g.col]);
      if (bTarget[g.col] >= 0) animateTo(bPos[g.col], bTarget[g.col]);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_, s) => wants(s),
      onMoveShouldSetPanResponder: (_, s) => wants(s),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_, s) => {
        g.axis = null;
        g.col = colTarget.current;
        // Two-rank columns: the left half picks the first rank, the right half the second.
        g.part = splitOf(g.col) && s.x0 - live.current.left > live.current.width / 2 ? 'b' : 'a';
        const value = g.part === 'b' ? bPos[g.col] : rowPos[g.col];
        g.startCol = g.col;
        g.startRow = g.part === 'b' ? bTarget[g.col] : rowTarget[g.col];
        lastTick.current = live.current.current;
        // Caught mid-flight: carry on from where it is.
        colPos.stopAnimation((at) => (g.startCol = at));
        value.stopAnimation((at) => (g.startRow = at));
      },
      onPanResponderMove: (_, s) => {
        const { first: low, width: w } = live.current;
        g.axis ??= axisOf(s);
        if (g.axis === 'x') {
          // Finger left brings the next hand type in from the right.
          colPos.setValue(band(g.startCol - s.dx / w, colOf(low), LAST_COL, EDGE_COLS));
          return;
        }
        // Finger down brings the higher bets, above, into view.
        const { value, lo, hi } = picker();
        const at = band(g.startRow + s.dy / step, lo, hi, EDGE_ROWS);
        value.setValue(at);
      },
      onPanResponderRelease: (_, s) => {
        const { current: from, first: low, width: w } = live.current;
        const axis = g.axis ?? axisOf(s);
        g.axis = null;

        if (axis === 'x') {
          const flung = Math.abs(s.vx) > COMMIT_V && Math.sign(s.vx) === Math.sign(s.dx);
          const next = Math.abs(s.dx) > COMMIT_X || flung ? categoryFrom(from, s.dx < 0 ? 1 : -1, low, memory.current) : null;
          const velocity = (-s.vx * 1000) / w;
          if (next === null) return animateTo(colPos, colTarget.current, velocity);
          return goTo(next, velocity);
        }

        const { lo, hi } = picker();
        const moved = g.startRow + s.dy / step;
        const base = Math.round(g.startRow);
        const flung = Math.abs(s.vy) > COMMIT_V && Math.sign(s.vy) === Math.sign(s.dy);
        const velocity = (s.vy * 1000) / step;
        let target = Math.round(moved);
        if (target === base && (Math.abs(moved - g.startRow) > COMMIT_ROWS || flung)) target = base + (s.dy > 0 ? 1 : -1);

        // Past the end of this hand type: slide sideways to the next one. A second rank just stops.
        const up = target > hi;
        const past = up ? band(moved, lo, hi, EDGE_ROWS) - hi : target < lo ? lo - band(moved, lo, hi, EDGE_ROWS) : 0;
        const fromEdge = up ? base >= hi : base <= lo;
        if (g.part === 'a' && past > 0 && fromEdge) {
          const category = BET_CATEGORIES[g.col];
          const next = up ? stepFrom(category.endIndex, 1, low) : stepFrom(Math.max(category.startIndex, low), -1, low);
          if (next !== null) return goTo(next);
        }
        goTo(betAt(clamp(target, lo, hi), s.dy > 0 ? 1 : -1), velocity, g.part);
      },
      onPanResponderTerminate: () => {
        g.axis = null;
        settle();
      },
    });
    })(),
  ).current;

  const pressTo = (value: number) =>
    Animated.timing(press, { toValue: value, duration: 150, easing: EASE_OUT, useNativeDriver: nativeDriver }).start();

  // ----- the open list: every bet of this hand type, to tap ------------------

  const [open, setOpen] = useState(false);
  const appear = useRef(new Animated.Value(0)).current;
  /** The options follow a sideways swipe a little, and arrive from the side of a new hand type. */
  const shift = useRef(new Animated.Value(0)).current;
  const cardRef = useRef<View>(null);

  const openList = () => {
    if (disabled || open) return;
    live.current.open = true;
    setOpen(true);
    openTick();
    shift.setValue(0);
    appear.setValue(0);
    Animated.timing(appear, { toValue: 1, duration: 200, easing: EASE_OUT, useNativeDriver: nativeDriver }).start();
  };

  const closeList = () => {
    if (!live.current.open) return;
    live.current.open = false;
    Animated.timing(appear, { toValue: 0, duration: 140, easing: EASE_OUT, useNativeDriver: nativeDriver }).start(({ finished }) => {
      if (finished) setOpen(false);
    });
  };

  // The turn passed while the list was open.
  useEffect(() => {
    if (disabled) closeList();
  }, [disabled]);

  /** Another hand type in the open list: it grows or shrinks to fit, its bar staying put. */
  const switchKind = useRef((dir: number) => {
    const { current: from, first: low, reduced: still } = live.current;
    if (categoryFrom(from, dir, low, memory.current) === null) {
      animateTo(shift, 0);
      return;
    }
    if (!still) LayoutAnimation.configureNext({ duration: 220, update: { type: LayoutAnimation.Types.easeOut } });
    jumpColumn(dir);
    if (still) return shift.setValue(0);
    shift.setValue(dir * SHIFT);
    Animated.timing(shift, { toValue: 0, duration: 220, easing: EASE_OUT, useNativeDriver: nativeDriver }).start();
  }).current;

  const listResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      // Only sideways swipes: taps and vertical touches belong to the options.
      onMoveShouldSetPanResponderCapture: (_, s) => Math.abs(s.dx) > SLOP && Math.abs(s.dx) > Math.abs(s.dy),
      onMoveShouldSetPanResponder: (_, s) => Math.abs(s.dx) > SLOP && Math.abs(s.dx) > Math.abs(s.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => shift.stopAnimation(),
      onPanResponderMove: (_, s) => shift.setValue(Math.sign(s.dx) * rubber(Math.abs(s.dx), SHIFT)),
      onPanResponderRelease: (_, s) => {
        const flung = Math.abs(s.vx) > COMMIT_V && Math.sign(s.vx) === Math.sign(s.dx);
        if (Math.abs(s.dx) > COMMIT_X || flung) switchKind(s.dx < 0 ? 1 : -1);
        else animateTo(shift, 0);
      },
      onPanResponderTerminate: () => animateTo(shift, 0),
    }),
  ).current;

  /** A tapped bet: picked, and the list closes. */
  const pick = (index: number) => {
    pickTick();
    lastTick.current = index;
    goTo(index);
    closeList();
  };

  /**
   * A tapped rank of two pair or a full house. The first rank leaves the list
   * open for the second; the second picks the bet and closes it.
   */
  const pickPart = (part: Part, rank: number) => {
    const { current: now, first: low } = live.current;
    const column = colOf(now);
    const [a, b] = partsOf(now);
    const next =
      part === 'a' ? splitIndex(column, rank, fitSecond(column, rank, b, low, rank > a ? -1 : 1), low) : splitIndex(column, a, rank, low);
    if (next === null) return;
    pickTick();
    lastTick.current = next;
    goTo(next, 0, part);
    if (part === 'b') closeList();
  };

  if (exhausted) {
    return (
      <View style={styles.exhausted}>
        <Text style={styles.exhaustedText}>No higher bet exists. Check is the only move.</Text>
      </View>
    );
  }

  const col = colOf(current);
  const firstCol = colOf(first);
  const near = (reach: number) =>
    Array.from({ length: 2 * reach + 1 }, (_, k) => col - reach + k).filter((column) => column >= firstCol && column <= LAST_COL);
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, k) => from + k);

  /** A column slides in from the right as `colPos` passes it. */
  const slide = (column: number) => ({
    transform: [{ translateX: colPos.interpolate({ inputRange: [column - 1, column, column + 1], outputRange: [width, 0, -width] }) }],
  });

  const split = splitOf(col);
  const canUp = stepFrom(current, 1, first) !== null;
  const canDown = stepFrom(current, -1, first) !== null;

  /** A bet on the card: in view at `at`, sliding and fading as `value` passes it. */
  const faceMotion = (value: Animated.Value, at: number) => ({
    opacity: value.interpolate({ inputRange: [at - 0.6, at, at + 0.6], outputRange: [0, 1, 0], extrapolate: 'clamp' }),
    transform: [{ translateY: value.interpolate({ inputRange: [at - 1, at, at + 1], outputRange: [-FACE_STEP, 0, FACE_STEP] }) }],
  });
  return (
    <View style={[styles.container, opacityTransition, disabled && styles.disabled]} accessibilityState={{ disabled }}>
      <View style={[styles.slot, open && styles.slotOpen]}>
        <Animated.View style={{ transform: [{ scale: press }] }} {...cardResponder.panHandlers}>
          <Pressable
            ref={cardRef}
            disabled={disabled}
            onPress={openList}
            onPressIn={() => pressTo(0.98)}
            onPressOut={() => pressTo(1)}
            onLayout={(e) => {
              setWidth(e.nativeEvent.layout.width - 2 * OUTLINE);
              cardRef.current?.measureInWindow((x) => (live.current.left = x + OUTLINE));
            }}
            style={styles.card}
            accessibilityRole="adjustable"
            accessibilityLabel={`Bet: ${betTitle(figures[current].name)}`}
            accessibilityHint="Swipe up or down for the next bet, left or right for another hand type. Double-tap for the list."
            accessibilityState={{ disabled, expanded: open }}
            accessibilityActions={[
              { name: 'increment' },
              { name: 'decrement' },
              { name: 'activate' },
              { name: 'nextKind', label: 'Next hand type' },
              { name: 'prevKind', label: 'Previous hand type' },
            ]}
            onAccessibilityAction={({ nativeEvent }) => {
              const action = nativeEvent.actionName;
              if (action === 'activate') return openList();
              if (action === 'nextKind' || action === 'prevKind') return jumpColumn(action === 'nextKind' ? 1 : -1);
              const next = stepFrom(current, action === 'increment' ? 1 : -1, first);
              if (next !== null) goTo(next);
            }}
          >
            <Animated.View style={[styles.fill, { opacity: fade }]} pointerEvents="none">
              {near(2).map((column) => {
                const shown = bets.get(column) ?? indexAt(column, lowOf(column, first));
                const split = splitOf(column);
                if (split) {
                  const fits = secondsFor(column, partsOf(shown)[0], first);
                  return (
                    <Animated.View key={column} style={[StyleSheet.absoluteFill, slide(column)]}>
                      <Strip col={column} first={first} />
                      <View style={styles.halves}>
                        <View style={styles.faces}>
                          {range(lowestFirst(column, first), RANKS.length - 1).map((rank) => (
                            <Animated.View key={rank} style={[StyleSheet.absoluteFill, faceMotion(rowPos[column], rank)]}>
                              <PartFace rank={rank} count={split.counts[0]} side="a" />
                            </Animated.View>
                          ))}
                        </View>
                        <View style={styles.faces}>
                          {RANKS.map((_, rank) => (
                            <Animated.View key={rank} style={[StyleSheet.absoluteFill, faceMotion(bPos[column], rank)]}>
                              <PartFace rank={rank} count={split.counts[1]} side="b" dim={!fits[rank]} />
                            </Animated.View>
                          ))}
                        </View>
                        <View style={styles.joiner}>
                          <View style={styles.joinerCards} />
                          <Text style={styles.joinerText}>{split.joiner}</Text>
                        </View>
                      </View>
                    </Animated.View>
                  );
                }
                const local = localOf(shown);
                return (
                  <Animated.View key={column} style={[StyleSheet.absoluteFill, slide(column)]}>
                    <Strip col={column} first={first} />
                    <View style={styles.faces}>
                      {range(Math.max(lowOf(column, first), local - 3), Math.min(highOf(column), local + 3)).map((row) => (
                        <Animated.View key={row} style={[StyleSheet.absoluteFill, faceMotion(rowPos[column], row)]}>
                          <CardFace index={indexAt(column, row)} />
                        </Animated.View>
                      ))}
                    </View>
                  </Animated.View>
                );
              })}
            </Animated.View>

            {/* More bets above or below, in this hand type or the next. */}
            <View style={styles.updown} pointerEvents="none">
              <Icon name="expand-less" size={16} color={canUp ? c.textFaint : 'transparent'} style={styles.up} />
              <Icon name="expand-more" size={16} color={canDown ? c.textFaint : 'transparent'} />
            </View>
          </Pressable>
        </Animated.View>

        {open && (
          <>
            {/* Dims the table and catches a tap anywhere else, to close the list. */}
            <Animated.View style={[styles.backdrop, styles.scrim, { opacity: appear }]} pointerEvents="none" />
            <Pressable style={styles.backdrop} onPress={closeList} accessibilityLabel="Close the list" />

            <Animated.View
              accessibilityViewIsModal
              onAccessibilityEscape={closeList}
              style={[
                styles.panel,
                {
                  opacity: appear,
                  transform: [
                    { translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 0 : 6, 0] }) },
                    { scale: appear.interpolate({ inputRange: [0, 1], outputRange: [reduced ? 1 : 0.97, 1] }) },
                  ],
                },
              ]}
              {...listResponder.panHandlers}
            >
              <Animated.View
                style={{
                  opacity: shift.interpolate({ inputRange: [-SHIFT, 0, SHIFT], outputRange: [0.4, 1, 0.4], extrapolate: 'clamp' }),
                  transform: [{ translateX: shift }],
                }}
              >
                {split ? (
                  <View style={styles.halves}>
                    {(['a', 'b'] as const).map((part, side) => {
                      const [a, b] = partsOf(current);
                      const picked = part === 'a' ? a : b;
                      const fits = part === 'a' ? RANKS.map((_, rank) => RANKS.some((__, x) => splitIndex(col, rank, x, first) !== null)) : secondsFor(col, a, first);
                      return (
                        <View key={part} style={styles.half}>
                          <Text style={styles.partLabel} numberOfLines={1}>
                            {split.parts[side]}
                          </Text>
                          <View style={styles.options}>
                            {RANKS.map((_, rank) => (
                              <Pressable
                                key={rank}
                                disabled={!fits[rank]}
                                onPress={() => pickPart(part, rank)}
                                style={[styles.option, rank === picked && styles.optionCurrent]}
                                accessibilityRole="button"
                                accessibilityLabel={`${split.parts[side]}: ${RANK_NAMES[rank].toLowerCase()}`}
                                accessibilityState={{ selected: rank === picked, disabled: !fits[rank] }}
                              >
                                <PartRow rank={rank} count={split.counts[side]} dim={!fits[rank]} />
                              </Pressable>
                            ))}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.options}>
                    {range(Math.max(first, BET_CATEGORIES[col].startIndex), BET_CATEGORIES[col].endIndex).map((index) => (
                      <Pressable
                        key={index}
                        onPress={() => pick(index)}
                        style={[styles.option, index === current && styles.optionCurrent]}
                        accessibilityRole="button"
                        accessibilityLabel={betTitle(figures[index].name)}
                        accessibilityState={{ selected: index === current }}
                      >
                        <BetRow index={index} />
                      </Pressable>
                    ))}
                  </View>
                )}
              </Animated.View>

              {/* At the bottom, where the card was: it stays put as the list above grows and shrinks. */}
              <View style={styles.bar}>
                <Strip col={col} first={first} onStep={switchKind} tall />
              </View>
            </Animated.View>
          </>
        )}
      </View>
    </View>
  );
}

/**
 * A column's heading: its hand type, with the ones either side small and muted.
 * In the open list the sides are buttons.
 */
const Strip = memo(function Strip({
  col,
  first,
  onStep,
  tall = false,
}: {
  col: number;
  first: number;
  onStep?: (dir: number) => unknown;
  tall?: boolean;
}) {
  const styles = useStyles();
  const c = useColors();
  const prev = col - 1 >= colOf(first) ? BET_CATEGORIES[col - 1] : undefined;
  const next = BET_CATEGORIES[col + 1];

  const side = (dir: number, category?: (typeof BET_CATEGORIES)[number]) => {
    const style = [styles.side, dir > 0 && styles.sideRight];
    if (!category) return <View style={style} />;
    const content = (
      <>
        {dir < 0 && <Icon name="chevron-left" size={tall ? 20 : 14} color={c.textMuted} />}
        <Text style={[styles.sideText, tall && styles.sideTextTall]} numberOfLines={1}>
          {category.label}
        </Text>
        {dir > 0 && <Icon name="chevron-right" size={tall ? 20 : 14} color={c.textMuted} />}
      </>
    );
    if (!onStep) {
      return (
        <View style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {content}
        </View>
      );
    }
    return (
      <Pressable
        style={style}
        hitSlop={8}
        onPress={() => onStep(dir)}
        accessibilityRole="button"
        accessibilityLabel={`${dir < 0 ? 'Previous' : 'Next'} hand type: ${category.label}`}
      >
        {content}
      </Pressable>
    );
  };

  return (
    <View style={[styles.strip, tall && styles.stripTall]}>
      {side(-1, prev)}
      <Text style={styles.stripTitle} numberOfLines={1} accessibilityRole="header">
        {BET_CATEGORIES[col].label}
      </Text>
      {side(1, next)}
    </View>
  );
});

/** One bet on the card: the cards it needs, and what sets it apart. */
const CardFace = memo(function CardFace({ index }: { index: number }) {
  const styles = useStyles();
  const figure = figures[index];
  return (
    <View style={styles.face}>
      <View style={styles.cards}>
        {figure.cards.map((card, at) => (
          <PlayingCard key={at} rank={card.rank} suit={card.suit} size="lg" />
        ))}
      </View>
      <Text style={styles.detail} numberOfLines={1}>
        {detailOf(figure.name)}
      </Text>
    </View>
  );
});

/** One bet in the open list: its cards, then what sets it apart. */
const BetRow = memo(function BetRow({ index }: { index: number }) {
  const styles = useStyles();
  const figure = figures[index];
  return (
    <>
      <View style={styles.rowCards}>
        {figure.cards.map((card, at) => (
          <PlayingCard key={at} rank={card.rank} suit={card.suit} size="md" />
        ))}
      </View>
      <Text style={styles.rowTitle} numberOfLines={1}>
        {detailOf(figure.name)}
      </Text>
    </>
  );
});

const rankCards = (rank: number, count: number, size: 'md' | 'lg') =>
  Array.from({ length: count }, (_, at) => (
    <PlayingCard key={at} rank={RANKS[rank] === 'T' ? '10' : RANKS[rank]} suit="" size={size} />
  ));

/** One rank of a two-rank bet on the card; the first sits left of the middle, the second right of it. */
const PartFace = memo(function PartFace({ rank, count, side, dim = false }: { rank: number; count: number; side: Part; dim?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.face, side === 'a' ? styles.faceA : styles.faceB, dim && styles.dim]}>
      <View style={styles.cards}>{rankCards(rank, count, 'lg')}</View>
      <Text style={styles.detail} numberOfLines={1}>
        {RANK_NAMES[rank]}
      </Text>
    </View>
  );
});

/** One rank in a two-rank column of the open list. */
const PartRow = memo(function PartRow({ rank, count, dim = false }: { rank: number; count: number; dim?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.partRowInner, dim && styles.dim]}>
      <View style={[styles.partCards, { width: count * 26 + (count - 1) * 3 }]}>{rankCards(rank, count, 'md')}</View>
      <Text style={styles.rowTitle} numberOfLines={1}>
        {RANK_NAMES[rank]}
      </Text>
    </View>
  );
});

/** Web-only fade when the turn passes in or out; native snaps. */
const opacityTransition = Platform.select({
  web: { transitionProperty: 'opacity', transitionDuration: '200ms', transitionTimingFunction: 'ease' },
  default: {},
}) as object;

const CARD_H = 152;
const CARD_STRIP_H = 34;
const FACE_GAP = 8;
const FACE_PAD_BOTTOM = 6;
const DETAIL_LINE = 24;
/** Room either side of the middle of a two-rank bet, for the word between its ranks. */
const HALF_GAP = 22;
/** The outline: a touch heavier than a hairline, so the empty card still reads as a shape. */
const OUTLINE = 1.5;
const RADIUS = 24;

const useStyles = createStyles((c, l) => ({
  container: {
    paddingHorizontal: l.g,
  },
  disabled: {
    opacity: 0.4,
  },
  slot: {
    height: CARD_H,
    ...(Platform.OS === 'web' ? ({ userSelect: 'none', touchAction: 'none' } as object) : null),
  },
  slotOpen: {
    zIndex: 10,
    elevation: 10,
  },
  card: {
    height: CARD_H,
    borderRadius: RADIUS,
    borderWidth: OUTLINE,
    borderColor: c.hairlineStrong,
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null),
  },
  fill: {
    flex: 1,
  },

  strip: {
    height: CARD_STRIP_H,
    paddingTop: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stripTall: {
    height: BAR_H,
    paddingTop: 0,
  },
  stripTitle: {
    fontSize: theme.font.label,
    fontWeight: '500',
    color: c.textSoft,
    flexShrink: 0,
  },
  side: {
    flex: 1,
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  sideRight: {
    justifyContent: 'flex-end',
  },
  // In the open list's bar the sides are buttons, sized to hit.
  sideTextTall: {
    fontSize: theme.font.body,
  },
  sideText: {
    fontSize: theme.font.caption,
    color: c.textMuted,
    flexShrink: 1,
  },

  faces: {
    flex: 1,
    overflow: 'hidden',
  },
  face: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: FACE_GAP,
    paddingBottom: FACE_PAD_BOTTOM,
  },
  cards: {
    flexDirection: 'row',
    gap: 4,
  },
  detail: {
    fontSize: 20,
    lineHeight: DETAIL_LINE,
    fontWeight: '500',
    letterSpacing: -0.2,
    color: c.text,
  },

  // Two-rank bets: the first rank left of the middle, the second right of it, a word between.
  halves: {
    flex: 1,
    flexDirection: 'row',
  },
  faceA: {
    alignItems: 'flex-end',
    paddingRight: HALF_GAP,
  },
  faceB: {
    alignItems: 'flex-start',
    paddingLeft: HALF_GAP,
  },
  dim: {
    opacity: 0.3,
  },
  joiner: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: FACE_GAP,
    paddingBottom: FACE_PAD_BOTTOM,
  },
  joinerCards: {
    height: 64,
  },
  joinerText: {
    fontSize: theme.font.small,
    lineHeight: DETAIL_LINE,
    color: c.textMuted,
  },
  partRowInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  partCards: {
    flexDirection: 'row',
    gap: 3,
  },
  updown: {
    position: 'absolute',
    right: 10,
    top: CARD_STRIP_H,
    bottom: 0,
    justifyContent: 'center',
  },
  up: {
    marginBottom: -6,
  },

  backdrop: {
    position: 'absolute',
    top: -3000,
    bottom: -3000,
    left: -3000,
    right: -3000,
  },
  scrim: {
    backgroundColor: c.scheme === 'light' ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.5)',
  },
  // The card grows into the list: same outline and corners, anchored at the card's bottom.
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: RADIUS,
    borderWidth: OUTLINE,
    borderColor: c.hairlineStrong,
    backgroundColor: c.bg,
    overflow: 'hidden',
    transformOrigin: 'bottom',
  },
  // Opens upwards from its bar; column-reverse puts the lowest bet at the bottom, by the bar.
  options: {
    flexDirection: 'column-reverse',
    padding: LIST_PAD,
    paddingBottom: 0,
  },
  option: {
    height: OPTION_H,
    borderRadius: RADIUS - LIST_PAD,
    borderWidth: OUTLINE,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 12,
  },
  // The bet the card shows: outlined like the card.
  optionCurrent: {
    borderColor: c.hairlineStrong,
    backgroundColor: c.scheme === 'light' ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)',
  },
  half: {
    flex: 1,
  },
  partLabel: {
    fontSize: theme.font.caption,
    color: c.textMuted,
    paddingTop: 10,
    paddingHorizontal: LIST_PAD + 12,
  },
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.hairline,
    marginTop: LIST_PAD,
  },
  // Five card spots wide, so the names line up.
  rowCards: {
    width: 5 * 26 + 4 * 3,
    flexDirection: 'row',
    gap: 3,
  },
  rowTitle: {
    flex: 1,
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  exhausted: {
    paddingHorizontal: theme.space.lg,
    paddingVertical: theme.space.md,
  },
  exhaustedText: {
    fontSize: theme.font.small,
    color: c.textMuted,
    textAlign: 'center',
  },
}));
