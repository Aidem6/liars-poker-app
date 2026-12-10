import { shareText } from '@/components/profile/StatInfo';
import {
  betsSummary,
  checksSummary,
  streakSummary,
  timeSummary,
  winRateSummary,
} from '@/components/profile/summaries';
import { emptyStats } from '@/utils/stats';

const stats = (over: Partial<ReturnType<typeof emptyStats>>) => ({ ...emptyStats(), ...over });

describe('stat share text', () => {
  it('has nothing to share before the first game', () => {
    const s = emptyStats();
    expect(winRateSummary(s)).toBeUndefined();
    expect(timeSummary(s)).toBeUndefined();
    expect(checksSummary(s)).toBeUndefined();
    expect(streakSummary(s)).toBeUndefined();
    expect(betsSummary(s)).toBeUndefined();
  });

  it('puts the number in one plain sentence', () => {
    expect(winRateSummary(stats({ games: 25, wins: 8 }))).toBe('I win 32% of my games.');
  });

  it('leaves out checks numbers that have no value yet', () => {
    expect(checksSummary(stats({ bets: 6, calls: 4, callsRight: 3 }))).toBe(
      "My checks: check rate 40%, liars caught 75%.",
    );
  });

  it('counts in the singular for one', () => {
    expect(streakSummary(stats({ streak: 1, bestStreak: 3 }))).toBe("I've won 1 game in a row. My best is 3.");
  });

  it('names the game, then ends with a link to the game', () => {
    expect(shareText('Hello.')).toBe("Liar's Poker\n\nHello.\n\nPlay with me: https://liarspoker.adamtomczyk.com");
  });
});
