/**
 * One sentence per statistic with the player's own numbers, sent by the share
 * button in the stat drawers (StatInfo.tsx) under a "Liar's Poker" title
 * line, so the sentences don't name the game themselves. Each returns undefined
 * while there is nothing of the player's to share yet, which hides the button.
 */
import { betLabel, favoriteBet, formatDuration, PlayStyle, ratio, Stats } from '@/utils/stats';

const times = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const pct = (value: number) => `${Math.round(value * 100)}%`;

export function winRateSummary(s: Stats) {
  const value = ratio(s.wins, s.games);
  if (value == null) return undefined;
  return `I win ${pct(value)} of my games.`;
}

export function timeSummary(s: Stats) {
  if (s.playMs <= 0) return undefined;
  return `I've played ${formatDuration(s.playMs)} over ${times(s.games, 'game', 'games')}.`;
}

export function caughtSummary(s: Stats) {
  const value = ratio(s.callsRight, s.calls);
  if (value == null) return undefined;
  return `When I check a bet, I catch a liar ${pct(value)} of the time.`;
}

export function heldSummary(s: Stats) {
  const value = ratio(s.betsCalled - s.bluffsCaught, s.betsCalled);
  if (value == null) return undefined;
  return `When someone checks my bet, the cards are there ${pct(value)} of the time.`;
}

export function checkRateSummary(s: Stats) {
  const moves = s.bets + s.calls;
  const value = ratio(s.calls, moves);
  if (value == null) return undefined;
  return `${pct(value)} of my moves are checks.`;
}

export function gamesSummary(s: Stats) {
  if (s.games === 0) return undefined;
  return `I've played ${times(s.games, 'game', 'games')} and won ${s.wins}.`;
}

export function dealsSummary(s: Stats) {
  const kept = ratio(s.deals - s.dealsLost, s.deals);
  if (kept == null) return undefined;
  return `I've played ${times(s.deals, 'deal', 'deals')} and kept my cards in ${pct(kept)} of them.`;
}

export function checksSummary(s: Stats) {
  const parts = [
    ['check rate', ratio(s.calls, s.bets + s.calls)],
    ['liars caught', ratio(s.callsRight, s.calls)],
    ['bets held', ratio(s.betsCalled - s.bluffsCaught, s.betsCalled)],
  ] as const;
  const known = parts.filter(([, v]) => v != null).map(([name, v]) => `${name} ${pct(v!)}`);
  if (known.length === 0) return undefined;
  return `My checks: ${known.join(', ')}.`;
}

export function streakSummary(s: Stats) {
  if (s.bestStreak === 0) return undefined;
  if (s.streak === 0) return `My best win streak is ${times(s.bestStreak, 'game', 'games')} in a row.`;
  return `I've won ${times(s.streak, 'game', 'games')} in a row. My best is ${s.bestStreak}.`;
}

export function bluffSummary(s: Stats) {
  if (s.betsCalled === 0) return undefined;
  return `I've been caught bluffing ${times(s.bluffsCaught, 'time', 'times')}, out of ${times(s.betsCalled, 'bet', 'bets')} checked.`;
}

export function timeoutSummary(s: Stats) {
  if (s.games === 0 && s.deals === 0) return undefined;
  return `My clock ran out ${times(s.timeouts, 'time', 'times')}.`;
}

export function betsSummary(s: Stats) {
  if (s.bets === 0) return undefined;
  const favorite = favoriteBet(s);
  const parts = [`I've made ${times(s.bets, 'bet', 'bets')}.`];
  if (s.boldestSafeBet) parts.push(`Boldest bet held: ${betLabel(s.boldestSafeBet)}.`);
  if (favorite) parts.push(`Favourite bet: ${betLabel(favorite)}.`);
  return parts.join(' ');
}

export function styleSummary(style: PlayStyle | null) {
  return style ? `My play style is ${style.title}.` : undefined;
}
