/**
 * The one connection to the game server, independent of React.
 *
 * Built for bad networks:
 *  - Socket.IO starts on HTTP long-polling and upgrades to WebSocket when it
 *    can, so proxies and captive portals that block WebSockets still work.
 *  - It reconnects forever with backoff, and also immediately when the app or
 *    tab comes back to the foreground.
 *  - Identity is a token sent on every (re)connect, so a new socket is the same
 *    player and the server keeps their seat.
 *  - State is a full snapshot with a version; older snapshots are ignored and
 *    any reconnect fetches the latest one.
 *  - Moves carry an id and the turn they were made against, so they are resent
 *    after a dropped connection without ever being applied twice.
 */
import { AppState, Platform } from 'react-native';
import { io, Socket } from 'socket.io-client';
import { ReactionEvent, Reply, ReportReason, RoomState, RoomSummary, Welcome } from './protocol';
import { SessionStorage } from './storage';
import { reportError } from './errorReporter';
import { APP_VERSION } from '../utils/appVersion';
import { blockedStore, hideBlocked, isBlocked } from '../utils/blocking';

export type ConnectionStatus = 'connected' | 'connecting' | 'reconnecting' | 'disconnected';

export const SERVER_URL = process.env.EXPO_PUBLIC_SOCKET_URL || 'https://liarspoker-server.adamtomczyk.com';

const REQUEST_TIMEOUT_MS = 8000;
/** How long a move keeps being retried across reconnects before giving up. */
const MOVE_RETRY_WINDOW_MS = 45000;
const PING_EVERY_MS = 10000;

export interface ClientSnapshot {
  status: ConnectionStatus;
  latency: number | null;
  playerId: string | null;
  name: string;
  /** The emoji others see next to our name at the table. */
  avatar: string | null;
  /** The room the server says we are in (survives app restarts). */
  serverRoomId: string | null;
  /** Its name, once a state from it has arrived. */
  serverRoomName: string | null;
  /** We hold a seat at `serverRoomId` (not just watching, and not a self-running bot match). */
  seated: boolean;
  /** The room this client is showing. */
  roomId: string | null;
  room: RoomState | null;
  roomError: string | null;
  rooms: RoomSummary[];
  /** A move is on its way to the server. */
  sending: boolean;
  /** Phone app versions the server supports, from `welcome`. */
  appVersions: { min?: string; latest?: string } | null;
  /** A friends' room we walked out of, so Home can offer the way back in. */
  leftRoom: { id: string; name: string } | null;
}

type Listener = () => void;
type ReactionListener = (reaction: ReactionEvent) => void;

/** Holding a seat, or (at a public table) waiting to take a bot's seat at the next deal. */
const seatedIn = (state: RoomState) => (state.me.role === 'player' || !!state.room.public) && !state.room.autoplay;

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export class GameClient {
  private socket: Socket | null = null;
  private token: string | null = null;
  private listeners = new Set<Listener>();
  private reactionListeners = new Set<ReactionListener>();
  private watchingRooms = false;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private everConnected = false;
  private bestRtt = Infinity;
  /** serverTime - localTime, in ms. */
  private clockOffset = 0;
  private snap: ClientSnapshot = {
    status: 'connecting',
    latency: null,
    playerId: null,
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

  /** The room as the server sent it, before blocked players' names were hidden. */
  private rawRoom: RoomState | null = null;

  constructor(private url: string = SERVER_URL) {
    // Blocking or unblocking someone shows at once, without waiting for the next state.
    blockedStore.subscribe(() => {
      if (this.rawRoom && this.snap.room?.room.id === this.rawRoom.room.id) {
        this.update({ room: hideBlocked(this.rawRoom) });
      }
    });
  }

  /** Keep the room state, as this player should see it. */
  private showRoom(state: RoomState): RoomState {
    this.rawRoom = state;
    return hideBlocked(state);
  }

  // ----- store for React (useSyncExternalStore) -----------------------

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snap;

  private update(patch: Partial<ClientSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  /** Local time that corresponds to a server timestamp. */
  toLocalTime(serverMs: number) {
    return serverMs - this.clockOffset;
  }

  // ----- connection ----------------------------------------------------

  private starting = false;

  async start(name: string, avatar: string | null = null) {
    if (this.starting) {
      this.setName(name);
      if (avatar) this.setAvatar(avatar);
      return;
    }
    // Set synchronously: a second call during the await below must not open a second socket.
    this.starting = true;
    this.snap = { ...this.snap, name, avatar };
    this.token = await SessionStorage.get();
    blockedStore.load();

    const socket = io(this.url, {
      // Polling first, then upgrade: the most reliable start on hostile networks.
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5000,
      randomizationFactor: 0.5,
      timeout: 15000,
      // Read on every attempt so a reconnect always carries the latest token.
      auth: (cb) =>
        cb({ token: this.token, name: this.snap.name, avatar: this.snap.avatar, app_version: APP_VERSION, platform: Platform.OS }),
    });
    this.socket = socket;

    socket.on('connect', () => {
      this.everConnected = true;
      this.update({ status: 'connected' });
      this.startPinging();
    });

    socket.on('disconnect', (reason) => {
      this.stopPinging();
      this.update({ status: 'reconnecting', latency: null });
      // The server closed us on purpose (rare); the client must reconnect itself.
      if (reason === 'io server disconnect') socket.connect();
    });

    socket.io.on('reconnect_attempt', () => {
      if (this.snap.status !== 'connected') this.update({ status: this.everConnected ? 'reconnecting' : 'connecting' });
    });

    socket.on('connect_error', () => {
      this.update({ status: this.everConnected ? 'reconnecting' : 'disconnected' });
    });

    socket.on('welcome', (data: Welcome) => this.onWelcome(data));
    socket.on('state', (state: RoomState) => this.onState(state));
    socket.on('rooms', (data: { rooms: RoomSummary[] }) => this.update({ rooms: data.rooms || [] }));
    socket.on('reaction', (data: ReactionEvent) => {
      if (data?.room_id !== this.snap.roomId || isBlocked(data.player_id)) return;
      this.reactionListeners.forEach((listener) => listener(data));
    });
    socket.on('kicked', (data: { room_id: string }) => this.onRemoved(data.room_id, 'kicked'));
    socket.on('room_closed', (data: { room_id: string }) => this.onRemoved(data.room_id, 'room_closed'));

    // Phones suspend sockets in the background; reconnect the moment we are back.
    const wake = () => {
      if (!socket.connected) socket.connect();
      else this.sync();
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wake());
      window.addEventListener('online', wake);
    } else {
      AppState.addEventListener('change', (next) => next === 'active' && wake());
    }
  }

  private onWelcome(data: Welcome) {
    if (data.token && data.token !== this.token) {
      this.token = data.token;
      SessionStorage.set(data.token);
    }
    this.clockOffset = data.server_time - Date.now();
    // The welcome doesn't say whether we play or watch there; keep what we knew, else assume a seat.
    const seated = !!data.room_id && (data.room_id === this.snap.serverRoomId ? this.snap.seated : true);
    this.update({ playerId: data.player_id, serverRoomId: data.room_id, seated, appVersions: data.app_versions || null });

    const showing = this.snap.roomId;
    if (showing && data.room_id !== showing) {
      if (this.snap.room) {
        // We were removed while offline (kicked, room closed, dropped after a long absence).
        this.update({ roomError: 'not_in_room' });
      } else {
        // Still opening it (e.g. a room link on a fresh page): the join sent before we were
        // connected never went out, so join now.
        this.openRoom(showing);
      }
    } else if (showing) {
      this.sync();
    }
    if (this.watchingRooms) this.refreshRooms();
  }

  private onState(state: RoomState) {
    if (state.room.id !== this.snap.roomId) {
      // State for a room we navigated away from; remember we are still in it.
      this.update({ serverRoomId: state.room.id, serverRoomName: state.room.name, seated: seatedIn(state) });
      return;
    }
    const current = this.snap.room;
    if (current && current.room.id === state.room.id && state.v < current.v) return;
    this.update({ room: this.showRoom(state), roomError: null, serverRoomId: state.room.id, serverRoomName: state.room.name, seated: seatedIn(state) });
  }

  private onRemoved(roomId: string, reason: string) {
    if (this.snap.serverRoomId === roomId) this.update({ serverRoomId: null, seated: false });
    if (this.snap.roomId === roomId) this.update({ roomError: reason });
  }

  private startPinging() {
    this.stopPinging();
    const ping = async () => {
      const sent = Date.now();
      const reply = await this.request<{ server_time: number }>('ping', { t: sent }, 5000);
      if (!reply.ok) return;
      const rtt = Date.now() - sent;
      // Trust the fastest round trip most for the clock offset.
      if (rtt <= this.bestRtt * 1.5) {
        this.bestRtt = Math.min(this.bestRtt, rtt);
        this.clockOffset = reply.server_time - (sent + rtt / 2);
      }
      this.update({ latency: rtt });
    };
    ping();
    this.pingTimer = setInterval(ping, PING_EVERY_MS);
  }

  private stopPinging() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  /** Wait (briefly) for the socket to be connected. */
  private waitForConnection(ms: number): Promise<boolean> {
    const socket = this.socket;
    if (!socket) return Promise.resolve(false);
    if (socket.connected) return Promise.resolve(true);
    return new Promise((resolve) => {
      const done = (value: boolean) => {
        clearTimeout(timer);
        socket.off('connect', onConnect);
        resolve(value);
      };
      const onConnect = () => setTimeout(() => done(true), 0);
      const timer = setTimeout(() => done(false), ms);
      socket.on('connect', onConnect);
    });
  }

  /** Emit with an acknowledgement. Never throws; failures come back as `{ok: false}`. */
  async request<T = {}>(event: string, data: object = {}, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Reply<T>> {
    const started = Date.now();
    if (!(await this.waitForConnection(timeoutMs))) return { ok: false, error: 'offline' };
    let reply: Reply<T>;
    try {
      const left = Math.max(1000, timeoutMs - (Date.now() - started));
      reply = (await this.socket!.timeout(left).emitWithAck(event, data)) as Reply<T>;
    } catch {
      return { ok: false, error: 'timeout' };
    }
    // These mean a bug (ours or the server's), never a normal game situation.
    if (!reply.ok && (reply.error === 'server_error' || reply.error === 'bad_request')) {
      reportError(`request_${reply.error}`, `${event} failed with ${reply.error}`, { event, data });
    }
    return reply;
  }

  // ----- identity ------------------------------------------------------

  setName(name: string) {
    if (!name || name === this.snap.name) return;
    this.update({ name });
    if (this.socket?.connected) this.request('set_name', { name });
  }

  setAvatar(avatar: string) {
    if (!avatar || avatar === this.snap.avatar) return;
    this.update({ avatar });
    if (this.socket?.connected) this.request('set_avatar', { avatar });
  }

  // ----- lobby ---------------------------------------------------------

  watchRooms() {
    this.watchingRooms = true;
    this.refreshRooms();
  }

  unwatchRooms() {
    this.watchingRooms = false;
    if (this.socket?.connected) this.request('unwatch_rooms');
  }

  async refreshRooms() {
    const reply = await this.request<{ rooms: RoomSummary[] }>('rooms');
    if (reply.ok) this.update({ rooms: reply.rooms });
  }

  async createRoom(): Promise<Reply<{ room_id: string }>> {
    const reply = await this.request<{ room_id: string; state: RoomState }>('create_room');
    if (reply.ok) this.update({ roomId: reply.room_id, room: this.showRoom(reply.state), roomError: null, serverRoomId: reply.room_id, serverRoomName: reply.state.room.name, seated: seatedIn(reply.state), leftRoom: null });
    return reply;
  }

  /** Sit down at a public table the server picks, with bots in the seats nobody holds. */
  async play(): Promise<Reply<{ room_id: string }>> {
    const reply = await this.request<{ room_id: string; state: RoomState }>('play');
    if (reply.ok) this.update({ roomId: reply.room_id, room: this.showRoom(reply.state), roomError: null, serverRoomId: reply.room_id, serverRoomName: reply.state.room.name, seated: true, leftRoom: null });
    return reply;
  }

  // ----- room ----------------------------------------------------------

  /** Show a room, joining it if we are not a member yet. */
  async openRoom(roomId: string): Promise<Reply> {
    if (this.snap.roomId !== roomId) this.update({ roomId, room: null, roomError: null });
    const reply = await this.request<{ room_id: string; state: RoomState }>('join_room', { room_id: roomId });
    if (this.snap.roomId !== roomId) return reply; // navigated away meanwhile
    if (reply.ok) {
      this.onState(reply.state);
      this.update({ serverRoomId: roomId, roomError: null, leftRoom: null });
    } else if (reply.error !== 'offline' && reply.error !== 'timeout') {
      this.update({ roomError: reply.error, leftRoom: this.snap.leftRoom?.id === roomId ? null : this.snap.leftRoom });
    }
    return reply;
  }

  /** Start a room where only bots play, and watch it. */
  async watchBots(bots = 4): Promise<Reply<{ room_id: string }>> {
    const reply = await this.request<{ room_id: string; state: RoomState }>('watch_bots', { bots });
    if (reply.ok) this.update({ roomId: reply.room_id, room: this.showRoom(reply.state), roomError: null, serverRoomId: reply.room_id, seated: false, leftRoom: null });
    return reply;
  }

  /** Stop showing the room without leaving it (e.g. the screen unmounted). */
  closeRoom(roomId: string) {
    if (this.snap.roomId === roomId) this.update({ roomId: null, room: null, roomError: null });
  }

  async leaveRoom(): Promise<Reply> {
    // Friends' rooms keep going after you walk out (lost a game, left by mistake): remember the way back.
    // Public tables and bot matches have nothing to return to.
    // The server closes a room once no person is left in it, so only offer it when someone else stays.
    const raw = this.rawRoom;
    const room = raw?.room;
    const me = raw?.me.id;
    const othersStay = !!raw && [...raw.players.filter((p) => !p.is_bot && p.present), ...raw.spectators].some((p) => p.id !== me);
    const leftRoom = room && othersStay && room.id === this.snap.serverRoomId && !room.public && !room.autoplay && !room.training
      ? { id: room.id, name: room.name }
      : null;
    this.update({ roomId: null, room: null, roomError: null, serverRoomId: null, serverRoomName: null, seated: false, leftRoom });
    return this.request('leave_room');
  }

  /** Forget the room we left (the Home bar was dismissed). */
  forgetLeftRoom() {
    if (this.snap.leftRoom) this.update({ leftRoom: null });
  }

  async sync() {
    const roomId = this.snap.roomId;
    if (!roomId) return;
    const reply = await this.request<{ state: RoomState }>('sync', { room_id: roomId });
    if (reply.ok) this.onState(reply.state);
    else if (reply.error === 'not_in_room' && this.snap.roomId === roomId) this.update({ roomError: 'not_in_room' });
  }

  host(event: 'start_game' | 'add_bot' | 'shuffle_seats' | 'sit' | 'stand'): Promise<Reply> {
    return this.request(event);
  }

  /** Host only, in the lobby: how many cards a player may hold before they are out, or null for auto. */
  setMaxHand(maxHand: number | null): Promise<Reply> {
    return this.request('set_max_hand', { max_hand: maxHand });
  }

  /** Reactions from people in the room on screen; they come and go, outside the room state. */
  onReaction = (listener: ReactionListener) => {
    this.reactionListeners.add(listener);
    return () => {
      this.reactionListeners.delete(listener);
    };
  };

  /** Show a quick reaction to everyone in the room. Never retried: a late reaction is worse than none. */
  react(reaction: string): Promise<Reply> {
    return this.request('react', { reaction }, 4000);
  }

  kick(playerId: string): Promise<Reply> {
    return this.request('kick', { player_id: playerId });
  }

  /** Tell the admin about someone who sat in this room. */
  reportPlayer(playerId: string, reason: ReportReason): Promise<Reply> {
    return this.request('report_player', { player_id: playerId, reason });
  }

  /**
   * Bet, check or confirm the next deal. Retries the same move across
   * reconnects until the server answers or the table has moved on.
   */
  async act(type: 'bet' | 'check' | 'ready', bet?: string): Promise<Reply> {
    const game = this.snap.room?.game;
    if (!game) return { ok: false, error: 'no_game' };
    const move = { type, bet, turn_seq: game.turn_seq, move_id: newId() };
    const deadline = Date.now() + MOVE_RETRY_WINDOW_MS;
    this.update({ sending: true });
    try {
      while (true) {
        const reply = await this.request('act', move);
        if (reply.ok || (reply.error !== 'timeout' && reply.error !== 'offline')) {
          if (!reply.ok && reply.error === 'stale') this.sync();
          return reply;
        }
        const now = this.snap.room?.game;
        if (Date.now() > deadline || !now || now.turn_seq !== move.turn_seq) {
          this.sync();
          return reply;
        }
      }
    } finally {
      this.update({ sending: false });
    }
  }
}

export const gameClient = new GameClient();

/**
 * What the game screen needs from a client: the server one above, or a
 * Training game played on this phone (training/session.ts).
 */
export type TableClient = Pick<
  GameClient,
  | 'subscribe'
  | 'getSnapshot'
  | 'toLocalTime'
  | 'setName'
  | 'openRoom'
  | 'closeRoom'
  | 'leaveRoom'
  | 'sync'
  | 'host'
  | 'setMaxHand'
  | 'kick'
  | 'onReaction'
  | 'react'
  | 'act'
>;
