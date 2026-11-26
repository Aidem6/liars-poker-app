/**
 * Training's rules must match the server's exactly. The answer keys in
 * training/fixtures come from the Python server (scripts/export_training_fixtures.py
 * there): if any of these fail, the two copies disagree.
 */
import * as rules from '../rules';
import { Game, GameError, OutReason } from '../engine';

const rulesKey = require('../fixtures/rules.json');
const gamesKey = require('../fixtures/games.json');

describe('rules match the server', () => {
  it('has the same deck and bets, in the same order', () => {
    expect(rules.RANKS).toEqual(rulesKey.ranks);
    expect(rules.SUITS).toEqual(rulesKey.suits);
    expect(rules.DECK).toEqual(rulesKey.deck);
    expect(rules.BETS).toEqual(rulesKey.bets);
    expect(rules.MAX_HAND).toBe(rulesKey.max_hand);
    expect(rules.AUTO_POOL).toBe(rulesKey.auto_pool);
    expect(rules.MAX_PLAYERS).toBe(rulesKey.max_players);
    expect(rules.MAX_HAND_CHOICE).toBe(rulesKey.max_hand_choice);
  });

  it('has the same hand limits for every table size', () => {
    for (const [players, limit] of Object.entries<any>(rulesKey.hand_limits)) {
      const n = Number(players);
      expect([n, rules.autoHandLimit(n)]).toEqual([n, limit.auto]);
      expect([n, rules.deckHandLimit(n)]).toEqual([n, limit.deck]);
      expect([n, rules.handLimit(n, null)]).toEqual([n, limit.auto]);
      limit.chosen.forEach((expected: number, i: number) => expect([n, i + 1, rules.handLimit(n, i + 1)]).toEqual([n, i + 1, expected]));
    }
  });

  it('judges every bet the same way on thousands of random hands', () => {
    let mismatches: string[] = [];
    for (const { cards, result } of rulesKey.holds as { cards: string[]; result: string }[]) {
      const mine = rules.BETS.map((bet) => (rules.betHolds(bet, cards) ? '1' : '0')).join('');
      if (mine !== result) {
        const wrong = rules.BETS.filter((_, i) => mine[i] !== result[i]);
        mismatches.push(`${cards.join(' ')}: ${wrong.join(', ')}`);
      }
    }
    expect(mismatches.slice(0, 10)).toEqual([]);
    expect(rulesKey.holds.length).toBeGreaterThan(1000);
  });
});

type Action = { type: string; now: number; player_id?: string; bet?: string; reason?: OutReason };

function apply(game: Game, action: Action): string | null {
  try {
    switch (action.type) {
      case 'bet':
        game.bet(action.player_id!, action.bet!, action.now);
        break;
      case 'check':
        game.check(action.player_id!, action.now);
        break;
      case 'ready':
        game.markReady(action.player_id!);
        break;
      case 'next_deal':
        game.nextDeal(action.now);
        break;
      case 'timeout':
        game.timeout(action.now);
        break;
      case 'remove':
        game.remove(action.player_id!, action.now, action.reason ?? 'left');
        break;
      default:
        throw new Error(`unknown action ${action.type}`);
    }
  } catch (error) {
    if (error instanceof GameError) return error.code;
    throw error;
  }
  return null;
}

describe('games replay exactly like on the server', () => {
  const games: any[] = gamesKey.games;

  it('has games to replay, including ones that start mid-game', () => {
    expect(games.length).toBeGreaterThan(50);
    expect(games.some((g) => g.setup)).toBe(true);
  });

  games.forEach((key, index) => {
    it(`game ${index} (${key.players.length} players${key.setup ? ', mid-game start' : ''})`, () => {
      const deals: string[][][] = key.deals.map((d: string[][]) => d.map((h) => h.slice()));
      const dealer = () => {
        const next = deals.shift();
        if (!next) throw new Error('dealt more often than the server did');
        return next;
      };
      const start = key.steps[0];
      const game = new Game(key.players, start.action.now, { settings: key.settings, start: false, dealer });
      if (key.setup) {
        game.seats.forEach((seat, i) => {
          if (key.setup.out.includes(i)) {
            seat.cards = game.maxHand + 1;
            seat.out = true;
            seat.out_reason = 'cards';
          } else {
            seat.cards = key.setup.cards[i];
          }
        });
        game.deal_no = key.setup.deal_no;
        game.starter = key.setup.starter;
      }
      game.startDeal(start.action.now);
      expect(game.drainEvents()).toEqual(start.events);
      expect(game.toData()).toEqual(start.state);

      key.steps.slice(1).forEach((step: any, n: number) => {
        const where = `step ${n + 1}: ${JSON.stringify(step.action)}`;
        expect([where, apply(game, step.action)]).toEqual([where, step.error]);
        expect([where, game.drainEvents()]).toEqual([where, step.events]);
        expect([where, game.toData()]).toEqual([where, step.state]);
        expect([where, game.problems()]).toEqual([where, []]);
      });
      expect(deals).toEqual([]);
    });
  });
});
