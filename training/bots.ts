/**
 * Training's copy of the server's bots (liars-poker/server/bots.py).
 *
 * A bot sees only what a person in its seat would: its own hand, how many cards
 * are in play and the bets so far. It estimates each bet's odds by sampling the
 * unseen cards. Bots use chance, so they cannot match the server's move for
 * move; the tests check they only ever make legal moves.
 */
import * as rules from './rules';
import type { Card, Rng } from './rules';

export const SAMPLES = 300;
/** How many bets above the current one a bot considers. */
export const LOOKAHEAD = 30;

const uniform = (rng: Rng, a: number, b: number) => a + (b - a) * rng();
const randint = (rng: Rng, a: number, b: number) => a + Math.floor(rng() * (b - a + 1));

/** `count` distinct items picked at random. */
function sample<T>(items: T[], count: number, rng: Rng): T[] {
  const pool = items.slice();
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

/** Probability, for each bet, that it holds over all cards in play. */
export function estimate(hand: Card[], totalCards: number, bets: string[], rng: Rng, samples = SAMPLES): Record<string, number> {
  const mine = new Set(hand);
  const unseen = rules.DECK.filter((c) => !mine.has(c));
  const hidden = Math.max(0, Math.min(totalCards - hand.length, unseen.length));
  const hits: Record<string, number> = Object.fromEntries(bets.map((bet) => [bet, 0]));
  for (let n = 0; n < samples; n++) {
    const { ranks, suits, held } = rules.countCards([...hand, ...sample(unseen, hidden, rng)]);
    for (const bet of bets) if (rules.holdsCounted(bet, ranks, suits, held)) hits[bet] += 1;
  }
  return Object.fromEntries(bets.map((bet) => [bet, hits[bet] / samples]));
}

/** The first of `items` with the highest score. */
const best = (items: string[], score: (item: string) => number) =>
  items.reduce((top, item) => (score(item) > score(top) ? item : top));

export type Decision = { kind: 'bet'; bet: string } | { kind: 'check' };

export function decide(
  hand: Card[],
  totalCards: number,
  lastBet: string | null,
  myCards: number,
  maxHand: number,
  rng: Rng,
): Decision {
  const candidates = rules.betsAbove(lastBet).slice(0, LOOKAHEAD);
  const odds = estimate(hand, totalCards, lastBet ? [...candidates, lastBet] : candidates, rng);

  // The closer to elimination, the less the bot is willing to bluff.
  const danger = (myCards - 1) / Math.max(1, maxHand - 1);
  const confidence = 0.55 + 0.15 * danger + uniform(rng, -0.1, 0.1);

  if (lastBet !== null && odds[lastBet] < 0.35 + uniform(rng, -0.1, 0.1)) return { kind: 'check' };

  // Lowest bet the bot is confident in; raising minimally keeps it safest.
  for (let index = 0; index < candidates.length; index++) {
    if (odds[candidates[index]] >= confidence) {
      // Now and then bluff a step or two higher to stay unpredictable.
      if (rng() < 0.2 * (1 - danger)) {
        return { kind: 'bet', bet: candidates[Math.min(index + randint(rng, 1, 2), candidates.length - 1)] };
      }
      return { kind: 'bet', bet: candidates[index] };
    }
  }

  // Must open: take the likeliest bet.
  if (lastBet === null) return { kind: 'bet', bet: best(candidates, (b) => odds[b]) };
  if (!candidates.length) return { kind: 'check' };
  // Checking loses if the last bet holds; raising (roughly) loses if ours does not.
  const top = best(candidates, (b) => odds[b]);
  if (odds[lastBet] < 1 - odds[top]) return { kind: 'check' };
  return { kind: 'bet', bet: top };
}
