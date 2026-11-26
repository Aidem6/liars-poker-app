import AsyncStorage from '@react-native-async-storage/async-storage';
import * as bots from '../bots';
import { Game, OVER, REVEAL } from '../engine';
import * as rules from '../rules';
import {
  BOT_DELAY,
  ME,
  setUpMiniGame,
  TRAINING_ROOM_ID,
  TrainingClient,
  trainingSave,
  UNATTENDED_REVEAL,
} from '../session';

/** A seeded Math.random stand-in, so every run plays the same games. */
function seeded(seed: number): rules.Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A training client on a clock the test moves by hand. */
function setUp(seed: number) {
  const time = { now: 1_000_000 };
  const rng = seeded(seed);
  const client = new TrainingClient(rng, () => time.now);
  return { client, time, rng };
}

/** Full games per table size; each bot move samples hundreds of hands, so keep this small. */
const GAMES_EACH = 2;

const internal = (client: TrainingClient) => (client as any).session as { game: Game; log: any[] };

/** Play as "you" with the bot logic, letting time pass, until the game ends. */
async function playToEnd(client: TrainingClient, time: { now: number }, rng: rules.Rng) {
  for (let i = 0; i < 5000; i++) {
    const game = internal(client).game;
    expect(game.problems()).toEqual([]);
    if (game.phase === OVER) return game;
    time.now += BOT_DELAY;
    if (game.phase === REVEAL && !game.seat(ME)!.out) {
      expect((await client.act('ready')).ok).toBe(true);
    } else if (game.currentId === ME) {
      const seat = game.seat(ME)!;
      const choice = bots.decide(seat.hand, game.cardsInPlay().length, game.lastBet, seat.cards, game.maxHand, rng);
      const reply = choice.kind === 'check' && game.bets.length ? await client.act('check') : await client.act('bet', choice.kind === 'bet' ? choice.bet : rules.betsAbove(game.lastBet)[0]);
      expect(reply).toEqual({ ok: true });
    } else {
      time.now += UNATTENDED_REVEAL;
      expect(client.tick()).toBe(true);
    }
  }
  throw new Error('the game never ended');
}

beforeEach(async () => {
  await AsyncStorage.clear();
  trainingSave.set(null);
});

describe('Training games', () => {
  it.each([1, 2, 3, 5, 7])('plays a full game with %i bots to the end with only legal bot moves', async (botCount) => {
    for (let seed = 0; seed < GAMES_EACH; seed++) {
      const { client, time, rng } = setUp(botCount * 100 + seed);
      client.start({ mode: 'full', bots: botCount });
      const game = await playToEnd(client, time, rng);
      expect(game.seats.length).toBe(botCount + 1);
      expect(game.winner).not.toBeNull();
      // A bot whose move was refused is moved for, which logs a timeout; that must never happen.
      expect(internal(client).log.filter((e) => e.type === 'turn_timeout')).toEqual([]);
    }
  });

  it('plays mini games to the end', async () => {
    for (let seed = 0; seed < 8; seed++) {
      const { client, time, rng } = setUp(9000 + seed);
      client.start({ mode: 'mini', bots: 1 + (seed % 7) });
      await playToEnd(client, time, rng);
      expect(internal(client).log.filter((e) => e.type === 'turn_timeout')).toEqual([]);
    }
  });

  it('starts mini games in a fair, random spot with you still in', () => {
    const deals = new Set<number>();
    for (let seed = 0; seed < 300; seed++) {
      const rng = seeded(seed);
      const players = 2 + (seed % 7);
      const ids = [ME, ...Array.from({ length: players - 1 }, (_, i) => `b${i + 1}`)];
      const game = new Game(rules.shuffled(ids, rng), 0, { rng, start: false, settings: { turn_seconds: null, reveal_seconds: null, max_hand: null } });
      setUpMiniGame(game, rng);
      game.startDeal(0);
      expect(game.problems()).toEqual([]);
      expect(game.seat(ME)!.out).toBe(false);
      expect(game.alive().length).toBeGreaterThanOrEqual(2);
      for (const seat of game.seats) {
        if (seat.out) expect(seat.cards).toBe(game.maxHand + 1);
        else expect(seat.cards).toBeGreaterThanOrEqual(1);
      }
      expect(game.deal_no).toBeGreaterThan(1);
      deals.add(game.deal_no);
    }
    expect(deals.size).toBeGreaterThan(3);
  });

  it('waits for you as long as it takes, with no clock', async () => {
    const { client, time } = setUp(42);
    client.start({ mode: 'full', bots: 3 });
    await client.openRoom(TRAINING_ROOM_ID);
    // Let the bots play until the game needs you: your turn, or your tap for the next deal.
    const waiting = (g: Game) => g.currentId === ME || g.phase === REVEAL;
    for (let i = 0; i < 20 && !waiting(internal(client).game); i++) {
      time.now += BOT_DELAY;
      client.tick();
    }
    const game = internal(client).game;
    expect(waiting(game)).toBe(true);
    expect(game.deadline).toBeNull();
    const before = JSON.stringify(game.toData());
    time.now += 3 * 24 * 3600; // three days later
    expect(client.tick()).toBe(false);
    expect(JSON.stringify(game.toData())).toBe(before);
    expect(client.getSnapshot().room!.game!.deadline).toBeNull();
    client.closeRoom(TRAINING_ROOM_ID);
  });

  it('saves after every move and picks up exactly where it stopped', async () => {
    const { client, time } = setUp(7);
    client.setName('Ada');
    client.start({ mode: 'mini', bots: 4 });
    await client.openRoom(TRAINING_ROOM_ID);
    for (let i = 0; i < 6; i++) {
      time.now += BOT_DELAY;
      client.tick();
    }
    const shown = client.getSnapshot().room!;
    client.closeRoom(TRAINING_ROOM_ID);

    // What reached the phone's storage is the game as it stands.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const stored = JSON.parse((await AsyncStorage.getItem('training.game.v1'))!);
    expect(stored.game).toEqual(internal(client).game.toData());

    // A fresh start of the app: a new client with nothing in memory.
    const later = new TrainingClient(seeded(8), () => time.now + 86400);
    later.setName('Ada');
    expect((await later.openRoom(TRAINING_ROOM_ID)).ok).toBe(true);
    const restored = later.getSnapshot().room!;
    expect({ ...restored, server_time: 0 }).toEqual({ ...shown, server_time: 0 });
    expect(restored.players.find((p) => p.id === ME)!.name).toBe('Ada');
    later.closeRoom(TRAINING_ROOM_ID);
  });

  it('ends the saved game when you end it', async () => {
    const { client } = setUp(3);
    client.start({ mode: 'full', bots: 2 });
    expect(trainingSave.get()).not.toBeNull();
    await client.leaveRoom();
    expect(trainingSave.get()).toBeNull();
    const fresh = new TrainingClient();
    expect(await fresh.openRoom(TRAINING_ROOM_ID)).toEqual({ ok: false, error: 'no_training' });
    expect(fresh.getSnapshot().roomError).toBe('no_training');
  });

  it('refuses moves out of turn and plays again after the end', async () => {
    const { client, time, rng } = setUp(11);
    client.start({ mode: 'full', bots: 1 });
    const game = internal(client).game;
    if (game.currentId !== ME) expect((await client.act('bet', rules.LOWEST_BET)).ok).toBe(false);
    expect((await client.host('start_game')).ok).toBe(false);
    await playToEnd(client, time, rng);
    expect((await client.host('start_game')).ok).toBe(true);
    expect(internal(client).game.phase).not.toBe(OVER);
    expect(internal(client).game.deal_no).toBe(1);
  });
});
