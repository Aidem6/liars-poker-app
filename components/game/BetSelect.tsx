import React, { useEffect, useMemo, useState } from 'react';
import { LayoutChangeEvent, Platform, Text, View } from 'react-native';
import PlayingCard, { CardSize } from '@/components/ui/PlayingCard';
import { theme } from '@/constants/theme';
import { createStyles } from '@/hooks/useThemedStyles';
import { useGutter } from '@/app/lib/ThemeContext';
import { BET_CATEGORIES, BetCard, betTitle, categoryForIndex, figures, findFigure, Figure } from '@/utils/bets';
import HoldSelect, { SelectItem } from './HoldSelect';
import WheelColumn from './WheelColumn';

interface BetSelectProps {
  /** The bet the selects show, every time it changes ('' when there is none). It is always a legal bet. */
  onChange: (figureName: string) => void;
  /** Index of the lowest bet that beats the current one. */
  firstAvailableFigure: number;
  /** Not the player's turn: the choices show but can't be changed. */
  disabled?: boolean;
  /**
   * Scroll wheels (opening in place, or floating to mid-screen), hold-and-slide dropdowns,
   * or 'list': bigger dropdowns that open a full-width list of hands drawn as cards.
   */
  variant?: 'wheel' | 'wheel_float' | 'dropdown' | 'list';
}

/** Short names, so the hand-type column stays narrow. */
const LABEL: Record<string, string> = {
  high: 'High card',
  pair: 'Pair',
  two_pair: 'Two pair',
  straight: 'Straight',
  three: 'Three',
  full: 'Full house',
  quad: 'Four',
  flush: 'Flush',
  poker: 'Poker',
};

/** Full names and what each hand needs, for the hand list. */
const TITLE: Record<string, string> = Object.fromEntries(BET_CATEGORIES.map((item) => [item.key, item.label]));
const DETAIL: Record<string, string> = {
  high: 'One card of the rank',
  pair: '2 cards of the same rank',
  two_pair: '2 pairs of different ranks',
  straight: '5 cards in sequence',
  three: '3 cards of the same rank',
  full: 'Three of a kind with a pair',
  quad: '4 cards of the same rank',
  flush: '5 cards of the same suit',
  poker: 'A straight in one suit',
};

/**
 * Hand-list sizes. The buttons and the options in the open list are one size
 * (rows shrink only if the screen is too short for the whole list), and both
 * use medium cards and the same text, so the picker reads as one piece.
 */
const LIST_BUTTON_H = 72;
const LIST_ROW_H = LIST_BUTTON_H;
const LIST_CARD: CardSize = 'md';
/** Every hand in the list takes five card spots, so the names line up. */
const HAND_SPOTS = 5;

const RANKS = ['9', 'T', 'J', 'Q', 'K', 'A'];
const SUITS = ['♠', '♣', '♦', '♥'];
const KINDS = ['small', 'big'];
const orderOf = (value: string) => {
  for (const list of [RANKS, SUITS, KINDS]) if (list.includes(value)) return list.indexOf(value);
  return 0;
};

/**
 * What each select after the first picks for a bet: "pair_Q" -> ["Q"],
 * "full_A_K" -> ["A", "K"], "big_poker_♥" -> ["big", "♥"].
 */
function pathOf(name: string): string[] {
  const parts = name.split('_');
  if (name.startsWith('high_card_')) return [parts[2]];
  if (name.endsWith('_straight')) return [parts[0]];
  if (name.includes('_poker_')) return [parts[0], parts[2]];
  if (name.startsWith('two_pair_')) return [parts[2], parts[3]];
  return parts.slice(1);
}

/** Cards in one rank's row, per hand type and select. */
const RANK_COUNT: Record<string, number[]> = {
  high: [1],
  pair: [2],
  two_pair: [2, 2],
  three: [3],
  full: [3, 2],
  quad: [4],
};

type Route = { path: string[]; figure: Figure };
type Choice = { category: string; path: string[] };

/** Every legal bet of a hand type, by the values its selects pick. Two pair reads either way round. */
function routesOf(category: string, firstAvailable: number): Route[] {
  const range = BET_CATEGORIES.find((item) => item.key === category);
  const routes: Route[] = [];
  if (!range) return routes;
  figures.forEach((figure, index) => {
    if (index < range.startIndex || index > range.endIndex || index < firstAvailable) return;
    const path = pathOf(figure.name);
    routes.push({ path, figure });
    if (category === 'two_pair') routes.push({ path: [path[1], path[0]], figure });
  });
  return routes;
}

const uniqueSorted = (values: string[]) => Array.from(new Set(values)).sort((a, b) => orderOf(a) - orderOf(b));

/** The nearest legal bet to what the selects ask for: unknown values fall back to the lowest one left. */
export function resolve(wanted: Choice, firstAvailable: number) {
  const categories = BET_CATEGORIES.filter((item) => item.endIndex >= firstAvailable).map((item) => item.key);
  const category = categories.includes(wanted.category) ? wanted.category : categories[0];
  const routes = routesOf(category, firstAvailable);
  const depth = routes[0]?.path.length ?? 0;
  const columns: string[][] = [];
  const path: string[] = [];
  let remaining = routes;
  for (let level = 0; level < depth; level += 1) {
    const values = uniqueSorted(remaining.map((route) => route.path[level]));
    const value = values.includes(wanted.path[level]) ? wanted.path[level] : values[0];
    columns.push(values);
    path.push(value);
    remaining = remaining.filter((route) => route.path[level] === value);
  }
  return { categories, category, columns, path, figure: remaining[0]?.figure };
}

export const lowestChoice = (firstAvailable: number): Choice => {
  const figure = figures[Math.min(firstAvailable, figures.length - 1)];
  return { category: categoryForIndex(firstAvailable).key, path: pathOf(figure.name) };
};

/**
 * Bet selection as side-by-side dropdowns: the hand type on the left, then the
 * rank (or suit) on the right. Two pair, full house and poker take two on the
 * right. Only bets that still beat the current one are offered.
 */
export default function BetSelect({ onChange, firstAvailableFigure, disabled = false, variant = 'dropdown' }: BetSelectProps) {
  const styles = useStyles();
  const [wanted, setWanted] = useState<Choice>(() => lowestChoice(firstAvailableFigure));
  const layoutGutter = useGutter();
  /** The hand list spans the whole picker, so it needs the row's width and each column's place in it. */
  const [rowWidth, setRowWidth] = useState(0);
  const [columnX, setColumnX] = useState<number[]>([]);
  const placeColumn = (column: number) => (event: LayoutChangeEvent) => {
    const x = event.nativeEvent.layout.x;
    setColumnX((all) => (all[column] === x ? all : Object.assign([...all], { [column]: x })));
  };

  // A new bet to beat: start again from the lowest one that does.
  useEffect(() => {
    setWanted(lowestChoice(firstAvailableFigure));
  }, [firstAvailableFigure]);

  const choice = useMemo(() => resolve(wanted, firstAvailableFigure), [wanted, firstAvailableFigure]);
  const shown = choice.figure?.name ?? '';

  // What the selects show is the bet: the lowest one is ready to place without touching them.
  useEffect(() => {
    onChange(shown);
  }, [shown]);

  if (firstAvailableFigure >= figures.length) {
    return (
      <View style={styles.exhausted}>
        <Text style={styles.exhaustedText}>No higher bet exists. Check is the only move.</Text>
      </View>
    );
  }

  const pick = (next: Choice) => setWanted(next);

  const list = variant === 'list';

  const categoryItems: SelectItem[] = choice.categories.map((key) => {
    const short = (
      <Text style={list ? styles.handTitle : styles.categoryLabel} numberOfLines={1}>
        {LABEL[key]}
      </Text>
    );
    if (!list) return { key, label: LABEL[key], node: short };
    // The bet this hand type would become, keeping the ranks already picked where it can.
    const figure = resolve({ category: key, path: choice.path }, firstAvailableFigure).figure;
    const cards = findFigure(figure?.name)?.cards ?? [];
    return {
      key,
      label: `${TITLE[key]}, ${DETAIL[key]}`,
      button: short,
      node: <HandRow cards={cards} spots={HAND_SPOTS} title={TITLE[key]} detail={DETAIL[key]} />,
    };
  });

  const valueItems = (level: number): SelectItem[] =>
    choice.columns[level].map((value) => {
      if (!list) {
        const node = <ValueRow category={choice.category} level={level} value={value} />;
        return { key: value, label: valueLabel(choice.category, level, value), node };
      }
      const path = [...choice.path];
      path[level] = value;
      const figure = resolve({ category: choice.category, path }, firstAvailableFigure).figure;
      // Only this column's own cards, in their place in the hand: the second pair's
      // options show that pair after two empty spots, not the first pair too.
      const part = partOf(choice.category, level, value, figure);
      const { lead, trail } = spotsAround(choice.category, level);
      return {
        key: value,
        label: part.title,
        button: <ButtonValue category={choice.category} value={value} cards={part.cards} trail={trail} />,
        node: <HandRow cards={part.cards} lead={lead} spots={HAND_SPOTS} title={part.title} />,
      };
    });

  const Column = variant === 'dropdown' ? HoldSelect : WheelColumn;
  const float = variant === 'wheel_float';
  /** Wheels look like the dropdowns at rest, one row each, and open when touched. */
  const compact = variant === 'wheel';

  type ColumnProps = { items: SelectItem[]; index: number; onSelect: (row: number) => void; style: object };
  const column = (place: number, props: ColumnProps) =>
    list ? (
      // Bigger rows, a list as wide as the picker, and a dimmed table behind it.
      <HoldSelect
        key={place}
        {...props}
        disabled={disabled}
        buttonHeight={LIST_BUTTON_H}
        rowHeight={LIST_ROW_H}
        scrim
        // The hand type lines up with the options' cards; values sit centred in their buttons.
        align={place === 0 ? 'start' : 'center'}
        listFrame={rowWidth ? { left: layoutGutter - (columnX[place] ?? layoutGutter), width: rowWidth } : undefined}
        onLayout={placeColumn(place)}
      />
    ) : (
      <Column key={place} {...props} disabled={disabled} float={float} compact={compact} />
    );

  return (
    <View
      style={[styles.container, opacityTransition, disabled && styles.disabled]}
      onLayout={(event) => setRowWidth(event.nativeEvent.layout.width - 2 * layoutGutter)}
      accessibilityState={{ disabled }}
    >
      {column(0, {
        items: categoryItems,
        index: choice.categories.indexOf(choice.category),
        onSelect: (row) => pick({ category: choice.categories[row], path: choice.path }),
        style: list ? styles.categoryColumnLarge : styles.categoryColumn,
      })}
      {choice.columns.map((_, level) =>
        column(level + 1, {
          items: valueItems(level),
          index: choice.columns[level].indexOf(choice.path[level]),
          onSelect: (row) => {
            const path = [...choice.path];
            path[level] = choice.columns[level][row];
            pick({ category: choice.category, path });
          },
          // In the hand list the value buttons share out five card spots: all but the last
          // hug their cards, and the last takes the rest of the row.
          style: list && level < choice.columns.length - 1 ? styles.valueColumnHug : styles.valueColumn,
        }),
      )}
    </View>
  );
}

/**
 * The cards and name one select contributes to a bet: "pair_K" in the second
 * two-pair column is two kings, "Pair of kings"; a suit column shows the whole hand.
 */
function partOf(category: string, level: number, value: string, figure?: Figure): { cards: BetCard[]; title: string } {
  const count = RANK_COUNT[category]?.[level];
  if (count) {
    const name = ['', 'high_card', 'pair', 'three', 'quad'][count];
    return { cards: Array.from({ length: count }, () => ({ rank: value, suit: '' })), title: betTitle(`${name}_${value}`) };
  }
  if (KINDS.includes(value)) {
    const straight = `${value}_straight`;
    return { cards: findFigure(straight)?.cards ?? [], title: betTitle(straight) };
  }
  return { cards: figure?.cards ?? [], title: betTitle(figure?.name) };
}

/**
 * One option in the hand list, laid out like a rankings chart: the cards,
 * then a name and what it takes. Hand types pad to `spots` with empty
 * outlines for any other cards, so their names line up.
 */
function HandRow({
  cards,
  lead = 0,
  spots = cards.length,
  title,
  detail,
}: {
  cards: BetCard[];
  /** Empty spots before the cards: where an earlier column's cards go. */
  lead?: number;
  spots?: number;
  title: string;
  detail?: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.handRow}>
      <View style={styles.cardRow}>
        {Array.from({ length: Math.max(spots, lead + cards.length) }).map((_, index) => {
          const card = cards[index - lead];
          return (
            <PlayingCard
              key={index}
              rank={card?.rank}
              suit={card?.suit}
              variant={card ? 'face' : 'empty'}
              size={LIST_CARD}
            />
          );
        })}
      </View>
      <View style={styles.handText}>
        <Text style={styles.handTitle} numberOfLines={1}>
          {title}
        </Text>
        {detail ? (
          <Text style={styles.handDetail} numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * A hand-list button's value, drawn like the options: the same cards, or for
 * poker (three columns, little room) just "Small"/"Big" and one suit card.
 */
function ButtonValue({ category, value, cards, trail }: { category: string; value: string; cards: BetCard[]; trail: number }) {
  const styles = useStyles();
  if (category === 'poker') {
    if (KINDS.includes(value)) return <Text style={styles.handTitle}>{value === 'small' ? 'Small' : 'Big'}</Text>;
    return <PlayingCard suit={value} size={LIST_CARD} />;
  }
  return (
    <View style={styles.cardRow}>
      {cards.map((card, index) => (
        <PlayingCard key={index} rank={card.rank} suit={card.suit} size={LIST_CARD} />
      ))}
      {Array.from({ length: trail }).map((_, index) => (
        <PlayingCard key={`empty${index}`} variant="empty" size={LIST_CARD} />
      ))}
    </View>
  );
}

/**
 * Where a column's cards sit in a five-card hand: how many empty spots come
 * before them (earlier columns' cards) and, for the last column, after them.
 * Straights, flushes and pokers are whole hands, so they need neither.
 */
function spotsAround(category: string, level: number) {
  const counts = RANK_COUNT[category];
  if (!counts) return { lead: 0, trail: 0 };
  const lead = counts.slice(0, level).reduce((sum, count) => sum + count, 0);
  const total = counts.reduce((sum, count) => sum + count, 0);
  return { lead, trail: level === counts.length - 1 ? HAND_SPOTS - total : 0 };
}

function ValueRow({ category, level, value }: { category: string; level: number; value: string }) {
  const styles = useStyles();
  const count = RANK_COUNT[category]?.[level];
  if (count) {
    return (
      <>
        {Array.from({ length: count }).map((_, index) => (
          <PlayingCard key={index} rank={value} size="md" />
        ))}
      </>
    );
  }
  if (SUITS.includes(value)) return <PlayingCard suit={value} size="md" />;
  if (category === 'straight') {
    return (
      <Text style={styles.valueLabel}>
        {value === 'small' ? 'Small' : 'Big'}
        <Text style={styles.valueDetail}>{value === 'small' ? '  9–K' : '  10–A'}</Text>
      </Text>
    );
  }
  return <Text style={styles.valueLabel}>{value === 'small' ? 'Small' : 'Big'}</Text>;
}

function valueLabel(category: string, level: number, value: string) {
  if (SUITS.includes(value)) return betTitle(`flush_${value}`).replace('Flush in ', '');
  if (KINDS.includes(value)) return value === 'small' ? 'Small' : 'Big';
  const word = betTitle(`pair_${value}`).replace('Pair of ', '');
  if (category === 'full') return level === 0 ? `Three ${word}` : `Pair of ${word}`;
  return word;
}

/** Web-only fade when the turn passes in or out; native snaps. */
const opacityTransition = Platform.select({
  web: { transitionProperty: 'opacity', transitionDuration: '200ms', transitionTimingFunction: 'ease' },
  default: {},
}) as object;

const useStyles = createStyles((c, l) => ({
  container: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: l.g,
  },
  disabled: {
    opacity: 0.4,
  },
  categoryColumn: {
    width: 112,
  },
  categoryColumnLarge: {
    width: 124,
  },
  valueColumnHug: {
    flexShrink: 0,
  },
  valueColumn: {
    flex: 1,
  },
  categoryLabel: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },

  handRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 10,
  },
  cardRow: {
    flexDirection: 'row',
    gap: 3,
  },
  handText: {
    flex: 1,
    gap: 1,
  },
  // The Check and Bet buttons' label size, for the picker's buttons and its options alike.
  handTitle: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  handDetail: {
    fontSize: theme.font.small,
    color: c.textMuted,
  },
  valueLabel: {
    fontSize: theme.font.label,
    fontWeight: '600',
    color: c.text,
  },
  valueDetail: {
    fontSize: theme.font.small,
    fontWeight: '400',
    color: c.textMuted,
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
