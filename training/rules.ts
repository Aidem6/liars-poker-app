/**
 * Training's copy of the server's rules (liars-poker/server/rules.py): cards,
 * bets and how bets are judged. Kept line for line with the Python version and
 * tested against answer keys made from it (training/fixtures, see
 * scripts/export_training_fixtures.py in the server project).
 *
 * A 24-card deck (9 to ace in four suits). A bet claims a poker combination can
 * be made from all cards in play, pooled together. Bets are strictly ordered.
 */

export type Card = string;
/** Returns a number in [0, 1), like Math.random. */
export type Rng = () => number;

export const RANKS = ['9', 'T', 'J', 'Q', 'K', 'A'];
export const SUITS = ['♠', '♣', '♦', '♥'];

const SMALL_STRAIGHT = ['9', 'T', 'J', 'Q', 'K'];
const BIG_STRAIGHT = ['T', 'J', 'Q', 'K', 'A'];

export const DECK: Card[] = RANKS.flatMap((rank) => SUITS.map((suit) => rank + suit));

/** A player is out when they would have to hold more than the table's hand limit. */
export const MAX_HAND = 3;
export const AUTO_POOL = 12;
export const MAX_PLAYERS = Math.floor(DECK.length / MAX_HAND);

/** The most cards each of `players` can hold before the deck runs out. */
export const deckHandLimit = (players: number) => Math.floor(DECK.length / Math.max(2, players));

export const autoHandLimit = (players: number) =>
  Math.min(deckHandLimit(players), Math.max(MAX_HAND, Math.floor(AUTO_POOL / Math.max(2, players))));

/** The limit a game of `players` plays with: the chosen one (null = auto), lowered to fit the deck. */
export function handLimit(players: number, chosen: number | null = null): number {
  if (chosen === null) return autoHandLimit(players);
  return Math.max(1, Math.min(chosen, deckHandLimit(players)));
}

export const MAX_HAND_CHOICE = deckHandLimit(2);

function buildBets(): string[] {
  const bets: string[] = [];
  const pairsAny: [string, string][] = [];
  RANKS.forEach((a) => RANKS.forEach((b) => a !== b && pairsAny.push([a, b])));
  const pairsDescending = pairsAny.filter(([a, b]) => RANKS.indexOf(a) > RANKS.indexOf(b));
  RANKS.forEach((r) => bets.push(`high_card_${r}`));
  RANKS.forEach((r) => bets.push(`pair_${r}`));
  pairsDescending.forEach(([a, b]) => bets.push(`two_pair_${a}_${b}`));
  bets.push('small_straight', 'big_straight');
  RANKS.forEach((r) => bets.push(`three_${r}`));
  pairsAny.forEach(([a, b]) => bets.push(`full_${a}_${b}`));
  RANKS.forEach((r) => bets.push(`quad_${r}`));
  SUITS.forEach((s) => bets.push(`flush_${s}`));
  SUITS.forEach((s) => bets.push(`small_poker_${s}`));
  SUITS.forEach((s) => bets.push(`big_poker_${s}`));
  return bets;
}

/** Every legal bet, lowest first. */
export const BETS: string[] = buildBets();
const BET_INDEX = new Map(BETS.map((bet, i) => [bet, i]));

export const LOWEST_BET = BETS[0];
export const HIGHEST_BET = BETS[BETS.length - 1];

export const isBet = (value: unknown): value is string => typeof value === 'string' && BET_INDEX.has(value);

export const betRank = (bet: string) => BET_INDEX.get(bet)!;

/** True if `bet` may follow `last` (null means no bet yet). */
export const beats = (bet: string, last: string | null) => last === null || betRank(bet) > betRank(last);

export const betsAbove = (last: string | null) => BETS.slice(last === null ? 0 : betRank(last) + 1);

export const rankOf = (card: Card) => card[0];
export const suitOf = (card: Card) => card.slice(1);

export type Counts = Record<string, number>;

export function countCards(cards: Iterable<Card>): { ranks: Counts; suits: Counts; held: Set<Card> } {
  const held = new Set(cards);
  const ranks: Counts = {};
  const suits: Counts = {};
  held.forEach((card) => {
    ranks[rankOf(card)] = (ranks[rankOf(card)] ?? 0) + 1;
    suits[suitOf(card)] = (suits[suitOf(card)] ?? 0) + 1;
  });
  return { ranks, suits, held };
}

/** Whether `bet` can be made from `cards` (the pooled cards in play). */
export function betHolds(bet: string, cards: Iterable<Card>): boolean {
  const { ranks, suits, held } = countCards(cards);
  return holdsCounted(bet, ranks, suits, held);
}

/** `betHolds` with the counts precomputed, for judging many bets against one set of cards. */
export function holdsCounted(bet: string, ranks: Counts, suits: Counts, held: Set<Card>): boolean {
  const parts = bet.split('_');
  const r = (rank: string) => ranks[rank] ?? 0;

  if (bet.startsWith('high_card_')) return r(parts[2]) >= 1;
  if (bet.startsWith('pair_')) return r(parts[1]) >= 2;
  if (bet.startsWith('two_pair_')) return r(parts[2]) >= 2 && r(parts[3]) >= 2;
  if (bet === 'small_straight') return SMALL_STRAIGHT.every((rank) => r(rank) >= 1);
  if (bet === 'big_straight') return BIG_STRAIGHT.every((rank) => r(rank) >= 1);
  if (bet.startsWith('three_')) return r(parts[1]) >= 3;
  if (bet.startsWith('full_')) return r(parts[1]) >= 3 && r(parts[2]) >= 2;
  if (bet.startsWith('quad_')) return r(parts[1]) >= 4;
  if (bet.startsWith('flush_')) return (suits[parts[1]] ?? 0) >= 5;
  if (bet.startsWith('small_poker_')) return SMALL_STRAIGHT.every((rank) => held.has(rank + parts[2]));
  if (bet.startsWith('big_poker_')) return BIG_STRAIGHT.every((rank) => held.has(rank + parts[2]));
  throw new Error(`unknown bet ${JSON.stringify(bet)}`);
}

/** A uniformly shuffled copy (Fisher-Yates). */
export function shuffled<T>(items: T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Shuffle a fresh deck and deal one hand per entry in `sizes`. */
export function dealHands(sizes: number[], rng: Rng): Card[][] {
  if (sizes.reduce((a, b) => a + b, 0) > DECK.length) throw new Error('not enough cards in the deck');
  const deck = shuffled(DECK, rng);
  let at = 0;
  return sizes.map((size) => {
    const hand = deck.slice(at, at + size);
    at += size;
    return hand;
  });
}
