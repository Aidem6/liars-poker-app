/**
 * Training: you against bots, played entirely on this phone. No server, no turn
 * clock, and the game is saved after every move so it can be picked up days later.
 *
 * `TrainingClient` looks like the server client (net/client.ts) to the game
 * screen: it hands out the same `RoomState` snapshots and takes the same moves,
 * so the screen needs no special path. It plays the part of the server's room
 * layer (liars-poker/server/rooms.py): bot turns, the room log and snapshots.
 *
 * Removing Training: delete this folder, app/training.tsx and
 * __tests__/training-screen.test.tsx; then remove the Training button, sheet
 * and "Continue" banner from app/(tabs)/index.tsx, the "training" screen in
 * app/_layout.tsx, and the `training` field and `no_training` text in
 * net/protocol.ts. In the server project, delete
 * scripts/export_training_fixtures.py and tests/test_training_fixtures.py.
 * What can stay: the game screen's `training` checks, the menu's optional
 * back button and the table-client hooks in socket.tsx do nothing without it.
 */
import type { ClientSnapshot, TableClient } from '@/net/client';
import type { LogEntry, Reply, RoomState } from '@/net/protocol';
import { createLocalStore, isRecord } from '@/utils/localStore';
import * as bots from './bots';
import { BETTING, Game, GameData, GameError, OVER, REVEAL } from './engine';
import * as rules from './rules';
import type { Rng } from './rules';

export const TRAINING_ROOM_ID = 'TRAINING';
export const ME = 'you';

/** Seconds a bot "thinks" before moving, so you can follow. */
export const BOT_DELAY = 1.4;
/** How long the reveal shows before the next deal once you are out and only bots play on. */
export const UNATTENDED_REVEAL = 4;
const TICK_MS = 250;
const LOG_LIMIT = 200;
const SNAPSHOT_LOG = 60;

export const MIN_BOTS = 1;
export const MAX_BOTS = rules.MAX_PLAYERS - 1;
export const DEFAULT_BOTS = 3;

/** full: from the first deal. mini: dropped into a random spot in the middle of a game. */
export type TrainingMode = 'full' | 'mini';

export interface TrainingOptions {
  mode: TrainingMode;
  bots: number;
}

const BOT_NAMES = [
  'Bluffotron', 'Robo Rex', 'Beep Boop', 'Ace-9000', 'Tin Tony', 'Sprocket',
  'Glitchy', 'Wobblebot', 'R2-Deal', 'Clanky', 'Pixel', 'Chip', 'Gizmo',
  'Bolt', 'Nano', 'Turbo', 'Dr. Fibbs', 'Bleep', 'Rusty', 'Byte', 'Widget',
  'Zappy', 'Sparky', 'Botley', 'Robo Rita', 'Fibbot', 'Circuit', 'Gadget',
  'Dealbot', 'Unit 7',
];

/** What is kept on the phone between visits. */
export interface SavedTraining {
  version: 1;
  options: TrainingOptions;
  names: Record<string, string>;
  game: GameData;
  log: LogEntry[];
  logSeq: number;
  gamesPlayed: number;
  v: number;
}

function cleanSave(raw: unknown): SavedTraining | null {
  if (!isRecord(raw) || raw.version !== 1 || !isRecord(raw.game) || !Array.isArray(raw.game.seats)) return null;
  if (!isRecord(raw.options) || !isRecord(raw.names) || !Array.isArray(raw.log)) return null;
  if (!raw.game.seats.some((s: any) => s?.id === ME)) return null;
  return raw as SavedTraining;
}

/** The saved training game, if any. Home reads it to offer "Continue". */
export const trainingSave = createLocalStore<SavedTraining | null>('training.game.v1', cleanSave);

/** A saved game worth continuing: one that has not ended. */
export const canContinue = (save: SavedTraining | null) => !!save && save.game.phase !== OVER;

export const clampBots = (n: number) => Math.max(MIN_BOTS, Math.min(MAX_BOTS, Math.round(n)));

const randint = (rng: Rng, a: number, b: number) => a + Math.floor(rng() * (b - a + 1));

/**
 * Turn a fresh, undealt game into a random spot in the middle of one: some bots
 * already out, everyone else holding between 1 and the limit, a few deals in.
 * You are always still in.
 */
export function setUpMiniGame(game: Game, rng: Rng): void {
  const limit = game.maxHand;
  const n = game.seats.length;
  const botIndexes = game.seats.map((s, i) => (s.id === ME ? -1 : i)).filter((i) => i >= 0);
  const alive = randint(rng, 2, n);
  const out = new Set(rules.shuffled(botIndexes, rng).slice(0, n - alive));
  game.seats.forEach((seat, i) => {
    if (out.has(i)) {
      seat.cards = limit + 1;
      seat.out = true;
      seat.out_reason = 'cards';
    } else {
      seat.cards = randint(rng, 1, limit);
    }
  });
  const inPlay = game.seats.map((_, i) => i).filter((i) => !out.has(i));
  game.deal_no = randint(rng, 2, 4) + out.size * 2;
  game.starter = inPlay[Math.floor(rng() * inPlay.length)];
}

interface Session {
  options: TrainingOptions;
  names: Record<string, string>;
  game: Game;
  log: LogEntry[];
  logSeq: number;
  gamesPlayed: number;
  v: number;
}

export class TrainingClient implements TableClient {
  private listeners = new Set<() => void>();
  private session: Session | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private snap: ClientSnapshot = {
    status: 'connected',
    latency: null,
    playerId: ME,
    name: '',
    avatar: null,
    serverRoomId: null,
    serverRoomName: null,
    seated: false,
    roomId: null,
    room: null,
    roomError: null,
    rooms: [],
    sending: false,
    appVersions: null,
    leftRoom: null,
  };

  constructor(
    private rng: Rng = Math.random,
    /** Seconds; replaced in tests. */
    private clock: () => number = () => Date.now() / 1000,
  ) {}

  // ----- store for React ----------------------------------------------

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snap;

  private update(patch: Partial<ClientSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  /** There is no server clock: times are this phone's. */
  toLocalTime(ms: number) {
    return ms;
  }

  // ----- starting, opening, leaving -----------------------------------

  /** Start a new training game, replacing any saved one. */
  start(options: TrainingOptions): void {
    const opts = { mode: options.mode, bots: clampBots(options.bots) };
    const names: Record<string, string> = { [ME]: this.myName() };
    rules.shuffled(BOT_NAMES, this.rng)
      .slice(0, opts.bots)
      .forEach((name, i) => (names[`b${i + 1}`] = name));
    const session: Session = {
      options: opts,
      names,
      game: null as unknown as Game,
      log: [],
      logSeq: 0,
      gamesPlayed: 0,
      // Keeps counting up across games, like a room's version.
      v: (this.session?.v ?? 0) + 1,
    };
    this.session = session;
    this.newGame(session);
    this.changed();
  }

  private newGame(session: Session) {
    const now = this.clock();
    const ids = Object.keys(session.names);
    // Your seat is somewhere random at the table, like it would be in a room.
    const order = rules.shuffled(ids, this.rng);
    const game = new Game(order, now, {
      rng: this.rng,
      settings: { turn_seconds: null, reveal_seconds: null, max_hand: null },
      start: false,
    });
    if (session.options.mode === 'mini') setUpMiniGame(game, this.rng);
    session.game = game;
    session.gamesPlayed += 1;
    this.log(session, now, 'game_start', null, { players: order, max_hand: game.maxHand });
    game.startDeal(now);
    this.drain(session, now);
  }

  /** Show the training game, restoring the saved one if this is a fresh start of the app. */
  async openRoom(roomId: string): Promise<Reply> {
    if (this.snap.roomId !== roomId) this.update({ roomId, room: null, roomError: null });
    if (roomId !== TRAINING_ROOM_ID) {
      this.update({ roomError: 'room_not_found' });
      return { ok: false, error: 'room_not_found' };
    }
    if (!this.session) {
      await trainingSave.load();
      // Read the current value: `load` resolves with whatever was on disk at first use.
      const saved = trainingSave.get();
      if (this.snap.roomId !== roomId) return { ok: true };
      if (!this.session && saved) this.session = this.restore(saved);
    }
    if (!this.session) {
      this.update({ roomError: 'no_training' });
      return { ok: false, error: 'no_training' };
    }
    if (this.snap.name) this.session.names[ME] = this.snap.name;
    this.push();
    this.startTicking();
    return { ok: true };
  }

  closeRoom(roomId: string) {
    if (this.snap.roomId !== roomId) return;
    this.stopTicking();
    this.update({ roomId: null, room: null, roomError: null });
  }

  /** End the training game for good. */
  async leaveRoom(): Promise<Reply> {
    this.stopTicking();
    this.session = null;
    trainingSave.set(null);
    this.update({ roomId: null, room: null, roomError: null });
    return { ok: true };
  }

  async sync() {
    this.push();
  }

  setName(name: string) {
    if (!name || name === this.snap.name) return;
    this.update({ name });
    if (this.session && this.session.names[ME] !== name) {
      this.session.names[ME] = name;
      this.changed();
    }
  }

  private myName() {
    return this.snap.name || 'You';
  }

  // ----- moves --------------------------------------------------------

  async act(type: 'bet' | 'check' | 'ready', bet?: string): Promise<Reply> {
    const session = this.session;
    if (!session) return { ok: false, error: 'no_game' };
    const game = session.game;
    const now = this.clock();
    try {
      if (type === 'bet') game.bet(ME, bet ?? '', now);
      else if (type === 'check') game.check(ME, now);
      else {
        game.markReady(ME);
        // You are the only person here, so nobody else needs to be ready.
        game.nextDeal(now);
      }
    } catch (error) {
      if (error instanceof GameError) return { ok: false, error: error.code };
      throw error;
    }
    this.drain(session, now);
    this.changed();
    return { ok: true };
  }

  /** "Play again" after a game ends; the other room controls do not apply here. */
  async host(event: 'start_game' | 'add_bot' | 'shuffle_seats' | 'sit' | 'stand'): Promise<Reply> {
    const session = this.session;
    if (event !== 'start_game' || !session) return { ok: false, error: 'game_in_progress' };
    if (session.game.phase !== OVER) return { ok: false, error: 'game_in_progress' };
    session.log = [];
    this.newGame(session);
    this.changed();
    return { ok: true };
  }

  async setMaxHand(): Promise<Reply> {
    return { ok: false, error: 'game_in_progress' };
  }

  async kick(): Promise<Reply> {
    return { ok: false, error: 'game_in_progress' };
  }

  /** Bots don't react, and nobody else is here to see yours. */
  onReaction = () => () => {};

  async react(): Promise<Reply> {
    return { ok: true };
  }

  // ----- the clock ------------------------------------------------------

  private startTicking() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  private stopTicking() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Let bots move and the game run on when it is not waiting for you. True if anything changed. */
  tick(now = this.clock()): boolean {
    const session = this.session;
    if (!session) return false;
    const game = session.game;
    let moved = false;
    if (game.phase === BETTING && game.currentId !== ME && now >= game.turn_started_at + BOT_DELAY) {
      this.botMove(session, game.currentId!, now);
      moved = true;
    } else if (game.phase === REVEAL && game.seat(ME)!.out && now >= game.turn_started_at + UNATTENDED_REVEAL) {
      // You are out and watching: nobody needs to confirm the next deal.
      game.nextDeal(now);
      moved = true;
    }
    if (moved) {
      this.drain(session, now);
      this.changed();
    }
    return moved;
  }

  private botMove(session: Session, botId: string, now: number) {
    const game = session.game;
    const seat = game.seat(botId)!;
    const choice = bots.decide(seat.hand, game.cardsInPlay().length, game.lastBet, seat.cards, game.maxHand, this.rng);
    try {
      if (choice.kind === 'check' && game.bets.length) game.check(botId, now);
      else game.bet(botId, choice.kind === 'bet' ? choice.bet : rules.betsAbove(game.lastBet)[0], now);
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
      // A bot must never stall the table.
      game.autoPlay(now);
    }
  }

  // ----- log, saving, snapshots ----------------------------------------

  private log(session: Session, now: number, type: string, pid: string | null, data: Record<string, unknown> = {}) {
    session.logSeq += 1;
    const entry: LogEntry = { id: session.logSeq, type, ts: Math.round(now * 1000) };
    if (pid !== null) {
      entry.player_id = pid;
      entry.player_name = session.names[pid] ?? 'Someone';
    }
    Object.assign(entry, data);
    session.log.push(entry);
    if (session.log.length > LOG_LIMIT) session.log.splice(0, session.log.length - LOG_LIMIT);
  }

  private drain(session: Session, now: number) {
    for (const { type, ...event } of session.game.drainEvents()) {
      const { player_id, ...rest } = event as Record<string, any>;
      const pid = player_id || rest.starter_id || rest.loser_id || null;
      this.log(session, now, type, pid, rest);
    }
  }

  private changed() {
    const session = this.session;
    if (!session) return;
    session.v += 1;
    trainingSave.set(this.toSave(session));
    this.push();
  }

  private toSave(session: Session): SavedTraining {
    return {
      version: 1,
      options: session.options,
      names: { ...session.names },
      game: session.game.toData(),
      log: session.log.slice(),
      logSeq: session.logSeq,
      gamesPlayed: session.gamesPlayed,
      v: session.v,
    };
  }

  private restore(saved: SavedTraining): Session {
    return {
      options: saved.options,
      names: { ...saved.names },
      game: Game.fromData(saved.game, { rng: this.rng }),
      log: saved.log.slice(),
      logSeq: saved.logSeq,
      gamesPlayed: saved.gamesPlayed,
      v: saved.v,
    };
  }

  private push() {
    if (!this.session || this.snap.roomId !== TRAINING_ROOM_ID) return;
    this.update({ room: this.snapshot(this.session), roomError: null });
  }

  /** The same shape the server sends (Lobby.snapshot in rooms.py). */
  snapshot(session: Session = this.session!, now = this.clock()): RoomState {
    const game = session.game;
    const status = game.phase === OVER ? 'finished' : 'playing';
    const playing = status === 'playing';
    const name = (pid: string) => session.names[pid] ?? 'Someone';
    const seated = game.seats.length;
    const mySeat = game.seat(ME);
    return {
      v: session.v,
      server_time: Math.round(now * 1000),
      room: {
        id: TRAINING_ROOM_ID,
        name: session.options.mode === 'mini' ? 'Mini game' : 'Training',
        host_id: ME,
        status,
        max_players: rules.MAX_PLAYERS,
        max_hand: game.maxHand,
        hand_limit: {
          choice: null,
          value: rules.handLimit(seated),
          auto: rules.autoHandLimit(seated),
          max: rules.deckHandLimit(seated),
          max_choice: rules.MAX_HAND_CHOICE,
        },
        games_played: session.gamesPlayed,
        autoplay: false,
        training: session.options.mode,
      },
      me: { id: ME, role: 'player', is_host: true },
      players: game.seats.map((seat) => ({
        id: seat.id,
        name: name(seat.id),
        is_bot: seat.id !== ME,
        present: true,
        connected: true,
        cards: seat.cards,
        out: playing ? seat.out : false,
        out_reason: playing ? seat.out_reason : null,
        last_bet: playing ? seat.last_bet : null,
        ready: game.ready.has(seat.id),
      })),
      spectators: [],
      game: {
        deal_no: game.deal_no,
        turn_seq: game.turn_seq,
        phase: game.phase,
        turn_id: game.currentId,
        deadline: game.deadline === null ? null : Math.round(game.deadline * 1000),
        phase_started: Math.round(game.turn_started_at * 1000),
        turn_seconds: game.settings.turn_seconds ?? 0,
        reveal_seconds: game.settings.reveal_seconds ?? 0,
        bets: game.bets.map((b) => ({ ...b })),
        last_bet: game.lastBet,
        bettor_id: game.lastBettor,
        cards_in_play: game.phase !== OVER ? game.cardsInPlay().length : 0,
        my_hand: mySeat && !mySeat.out && game.phase !== OVER ? mySeat.hand.slice() : [],
        reveal: game.phase === REVEAL || game.phase === OVER ? game.reveal : null,
        winner_id: game.winner,
        ready_ids: [...game.ready].sort(),
      },
      final: playing
        ? undefined
        : game.seats.map((s) => ({ id: s.id, name: name(s.id), cards: s.cards, out: s.out, out_reason: s.out_reason })),
      log: session.log.slice(-SNAPSHOT_LOG),
    };
  }
}

export const trainingClient = new TrainingClient();
