/**
 * Training's copy of the server's game engine (liars-poker/server/engine.py):
 * a state machine with no I/O. Time (`now`, seconds) is passed in and cards come
 * from an injected dealer, so every step can be replayed against the answer keys
 * in training/fixtures. Keep it in step with the Python version.
 *
 * Phases: betting (players raise or check), reveal (someone checked; hands are
 * shown until the next deal), over (one player left; `winner` is set).
 */
import * as rules from './rules';
import type { Card, Rng } from './rules';

export const BETTING = 'betting';
export const REVEAL = 'reveal';
export const OVER = 'over';
export type Phase = typeof BETTING | typeof REVEAL | typeof OVER;

/** A refused move. `code` matches the server's error codes. */
export class GameError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export interface Settings {
  /** Null: no turn clock (Training). */
  turn_seconds: number | null;
  /** Null: the reveal waits until someone moves the game on. */
  reveal_seconds: number | null;
  /** Most cards a player may hold; null means auto (see rules.handLimit). */
  max_hand: number | null;
}

export const DEFAULT_SETTINGS: Settings = { turn_seconds: 60, reveal_seconds: 10, max_hand: null };

export type OutReason = 'cards' | 'left' | 'kicked';

export interface Seat {
  id: string;
  cards: number;
  out: boolean;
  out_reason: OutReason | null;
  hand: Card[];
  last_bet: string | null;
}

export interface Reveal {
  checker_id: string;
  bettor_id: string;
  bet: string;
  held: boolean;
  loser_id: string;
  eliminated: boolean;
  hands: Record<string, Card[]>;
}

export interface GameEvent {
  type: string;
  [key: string]: unknown;
}

/** The saved form; the same shape as the server's `Game.to_dict`. */
export interface GameData {
  seats: Seat[];
  phase: Phase;
  deal_no: number;
  turn_seq: number;
  turn: number;
  starter: number;
  bets: { player_id: string; bet: string }[];
  deadline: number | null;
  turn_started_at: number;
  reveal: Reveal | null;
  winner: string | null;
  ready: string[];
  settings: Settings;
}

export type Dealer = (sizes: number[]) => Card[][];

const newSeat = (id: string): Seat => ({ id, cards: 1, out: false, out_reason: null, hand: [], last_bet: null });

export class Game {
  settings: Settings;
  seats: Seat[];
  phase: Phase = BETTING;
  deal_no = 0;
  /** Bumped on every accepted move or deal, so a move made against an old state is refused. */
  turn_seq = 0;
  turn = 0;
  starter = 0;
  bets: { player_id: string; bet: string }[] = [];
  deadline: number | null = null;
  turn_started_at: number;
  reveal: Reveal | null = null;
  winner: string | null = null;
  ready = new Set<string>();
  events: GameEvent[] = [];
  /** Where cards come from; replaced in tests to deal recorded hands. */
  dealer: Dealer;

  constructor(
    playerIds: string[],
    now: number,
    options: { rng?: Rng; settings?: Settings; start?: boolean; dealer?: Dealer } = {},
  ) {
    if (playerIds.length < 2) throw new GameError('not_enough_players');
    if (playerIds.length > rules.MAX_PLAYERS) throw new GameError('too_many_players');
    if (new Set(playerIds).size !== playerIds.length) throw new GameError('duplicate_players');
    const rng = options.rng ?? Math.random;
    this.dealer = options.dealer ?? ((sizes) => rules.dealHands(sizes, rng));
    const base = options.settings ?? DEFAULT_SETTINGS;
    this.settings = { ...base, max_hand: rules.handLimit(playerIds.length, base.max_hand) };
    this.seats = playerIds.map(newSeat);
    this.turn_started_at = now;
    if (options.start ?? true) this.startDeal(now);
  }

  // ----- queries -------------------------------------------------------

  seat(pid: string): Seat | undefined {
    return this.seats.find((s) => s.id === pid);
  }

  alive(): Seat[] {
    return this.seats.filter((s) => !s.out);
  }

  get maxHand(): number {
    return this.settings.max_hand!;
  }

  get currentId(): string | null {
    return this.phase === BETTING ? this.seats[this.turn].id : null;
  }

  get lastBet(): string | null {
    return this.bets.length ? this.bets[this.bets.length - 1].bet : null;
  }

  get lastBettor(): string | null {
    return this.bets.length ? this.bets[this.bets.length - 1].player_id : null;
  }

  cardsInPlay(): Card[] {
    return this.alive().flatMap((s) => s.hand);
  }

  private nextAlive(index: number, includeSelf = false): number {
    const n = this.seats.length;
    for (let step = includeSelf ? 0 : 1; step <= n; step++) {
      const i = (index + step) % n;
      if (!this.seats[i].out) return i;
    }
    throw new GameError('no_players_left');
  }

  private index(pid: string): number {
    const i = this.seats.findIndex((s) => s.id === pid);
    if (i < 0) throw new GameError('not_in_game');
    return i;
  }

  private emit(type: string, data: Record<string, unknown> = {}) {
    this.events.push({ type, ...data });
  }

  drainEvents(): GameEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  private clock(now: number, seconds: number | null): number | null {
    return seconds === null ? null : now + seconds;
  }

  // ----- transitions ---------------------------------------------------

  startDeal(now: number): void {
    const alive = this.alive();
    const hands = this.dealer(alive.map((s) => s.cards));
    for (const s of this.seats) {
      s.hand = [];
      s.last_bet = null;
    }
    alive.forEach((s, i) => (s.hand = hands[i].slice()));
    this.phase = BETTING;
    this.deal_no += 1;
    this.turn_seq += 1;
    this.bets = [];
    this.reveal = null;
    this.ready = new Set();
    this.turn = this.nextAlive(this.starter, true);
    this.turn_started_at = now;
    this.deadline = this.clock(now, this.settings.turn_seconds);
    this.emit('new_deal', {
      deal_no: this.deal_no,
      starter_id: this.seats[this.turn].id,
      cards: Object.fromEntries(alive.map((s) => [s.id, s.cards])),
    });
  }

  private requireTurn(pid: string): Seat {
    if (this.phase !== BETTING) throw new GameError('wrong_phase');
    const seat = this.seat(pid);
    if (!seat) throw new GameError('not_in_game');
    if (seat.out) throw new GameError('you_are_out');
    if (this.seats[this.turn].id !== pid) throw new GameError('not_your_turn');
    return seat;
  }

  bet(pid: string, bet: string, now: number, auto = false): void {
    const seat = this.requireTurn(pid);
    if (!rules.isBet(bet)) throw new GameError('invalid_bet');
    if (!rules.beats(bet, this.lastBet)) throw new GameError('bet_too_low');
    this.bets.push({ player_id: pid, bet });
    seat.last_bet = bet;
    this.turn = this.nextAlive(this.turn);
    this.turn_seq += 1;
    this.turn_started_at = now;
    this.deadline = this.clock(now, this.settings.turn_seconds);
    this.emit('bet', { player_id: pid, bet, auto });
  }

  check(pid: string, now: number, auto = false): void {
    this.requireTurn(pid);
    if (!this.bets.length) throw new GameError('nothing_to_check');
    const bet = this.lastBet!;
    const bettor = this.lastBettor!;
    const held = rules.betHolds(bet, this.cardsInPlay());
    const loserId = held ? pid : bettor;
    const hands = Object.fromEntries(this.alive().map((s) => [s.id, s.hand.slice()]));
    this.emit('check', { player_id: pid, bet, bettor_id: bettor, auto });

    const loser = this.seat(loserId)!;
    loser.cards += 1;
    const eliminated = loser.cards > this.maxHand;
    const loserIndex = this.index(loserId);
    if (eliminated) {
      loser.out = true;
      loser.out_reason = 'cards';
    }

    this.reveal = { checker_id: pid, bettor_id: bettor, bet, held, loser_id: loserId, eliminated, hands };
    this.emit('deal_result', { loser_id: loserId, held, bet, eliminated, hands });
    if (eliminated) this.emit('player_eliminated', { player_id: loserId, reason: 'cards' });

    this.turn_seq += 1;
    // The loser opens the next deal; if they are out, the next player does.
    if (this.finishIfWon(now)) return;
    this.starter = this.nextAlive(loserIndex, true);
    this.phase = REVEAL;
    this.ready = new Set();
    this.turn_started_at = now;
    this.deadline = this.clock(now, this.settings.reveal_seconds);
  }

  markReady(pid: string): void {
    if (this.phase !== REVEAL) throw new GameError('wrong_phase');
    if (!this.seat(pid)) throw new GameError('not_in_game');
    this.ready.add(pid);
  }

  nextDeal(now: number): void {
    if (this.phase !== REVEAL) throw new GameError('wrong_phase');
    this.startDeal(now);
  }

  /** Apply whatever the clock demands. True if the state changed. */
  timeout(now: number): boolean {
    if (this.deadline === null || now < this.deadline) return false;
    if (this.phase === BETTING) {
      this.autoPlay(now);
      return true;
    }
    if (this.phase === REVEAL) {
      this.nextDeal(now);
      return true;
    }
    return false;
  }

  /** Move for the current player: open with the lowest bet, otherwise check. */
  autoPlay(now: number): void {
    const pid = this.seats[this.turn].id;
    this.emit('turn_timeout', { player_id: pid });
    if (this.bets.length) this.check(pid, now, true);
    else this.bet(pid, rules.LOWEST_BET, now, true);
  }

  /** A player quits. Mid-deal the deal is voided and dealt again. */
  remove(pid: string, now: number, reason: OutReason = 'left'): void {
    const seat = this.seat(pid);
    if (!seat || seat.out || this.phase === OVER) return;
    const index = this.index(pid);
    seat.out = true;
    seat.out_reason = reason;
    this.ready.delete(pid);
    this.emit('player_eliminated', { player_id: pid, reason });
    this.turn_seq += 1;
    if (this.finishIfWon(now)) return;
    if (this.phase === BETTING) {
      // Whoever was about to act opens the redeal.
      this.starter = this.nextAlive(this.turn, index !== this.turn);
      this.emit('deal_voided', { player_id: pid });
      this.startDeal(now);
    } else if (this.phase === REVEAL && this.starter === index) {
      this.starter = this.nextAlive(index);
    }
  }

  private finishIfWon(now: number): boolean {
    const alive = this.alive();
    if (alive.length > 1) return false;
    this.phase = OVER;
    this.deadline = null;
    this.turn_started_at = now;
    this.winner = alive.length ? alive[0].id : null;
    this.emit('game_won', { player_id: this.winner });
    return true;
  }

  // ----- self-checks ---------------------------------------------------

  /** Invariants that must always hold. Anything returned is a bug. */
  problems(): string[] {
    const found: string[] = [];
    const alive = this.alive();
    if (this.phase !== OVER && alive.length < 2) found.push(`${alive.length} players alive but phase is ${this.phase}`);
    if (this.phase === OVER && alive.length > 1) found.push('game over with more than one player alive');
    if (this.phase === OVER && !(alive.length ? alive.map((s) => s.id).includes(this.winner!) : this.winner === null)) {
      found.push(`winner ${this.winner} is not the last player alive`);
    }
    if (this.phase === BETTING) {
      if (!(this.turn >= 0 && this.turn < this.seats.length) || this.seats[this.turn].out) {
        found.push(`turn ${this.turn} points at a missing or eliminated player`);
      }
      if (this.deadline === null && this.settings.turn_seconds !== null) found.push('betting without a deadline');
      for (const s of alive) {
        if (s.hand.length !== s.cards) found.push(`${s.id} holds ${s.hand.length} cards but should hold ${s.cards}`);
      }
      const cards = this.cardsInPlay();
      if (new Set(cards).size !== cards.length) found.push('duplicate cards in play');
      if (cards.some((c) => !rules.DECK.includes(c))) found.push('unknown card in play');
    }
    for (const s of this.seats) {
      if (s.out && s.hand.length && this.phase === BETTING) found.push(`eliminated ${s.id} still holds cards`);
      if (!s.out && s.cards > this.maxHand) found.push(`${s.id} has ${s.cards} cards and is still in`);
    }
    const ranks = this.bets.filter((b) => rules.isBet(b.bet)).map((b) => rules.betRank(b.bet));
    if (ranks.length !== this.bets.length || ranks.some((r, i) => i > 0 && r <= ranks[i - 1])) {
      found.push('bets are not strictly increasing');
    }
    return found;
  }

  // ----- persistence ---------------------------------------------------

  toData(): GameData {
    return {
      seats: this.seats.map((s) => ({ ...s, hand: s.hand.slice() })),
      phase: this.phase,
      deal_no: this.deal_no,
      turn_seq: this.turn_seq,
      turn: this.turn,
      starter: this.starter,
      bets: this.bets.map((b) => ({ ...b })),
      deadline: this.deadline,
      turn_started_at: this.turn_started_at,
      reveal: this.reveal ? JSON.parse(JSON.stringify(this.reveal)) : null,
      winner: this.winner,
      ready: [...this.ready].sort(),
      settings: { ...this.settings },
    };
  }

  static fromData(d: GameData, options: { rng?: Rng; dealer?: Dealer } = {}): Game {
    const game = new Game(
      d.seats.map((s) => s.id),
      d.turn_started_at,
      { rng: options.rng, dealer: options.dealer, settings: d.settings, start: false },
    );
    game.settings = { ...d.settings, max_hand: d.settings.max_hand ?? rules.handLimit(d.seats.length) };
    game.seats = d.seats.map((s) => ({ ...s, hand: s.hand.slice() }));
    game.phase = d.phase;
    game.deal_no = d.deal_no;
    game.turn_seq = d.turn_seq;
    game.turn = d.turn;
    game.starter = d.starter;
    game.bets = d.bets.map((b) => ({ ...b }));
    game.deadline = d.deadline;
    game.turn_started_at = d.turn_started_at;
    game.reveal = d.reveal;
    game.winner = d.winner;
    game.ready = new Set(d.ready);
    return game;
  }
}
