import type { RoomState } from '../net/protocol';
import { BLOCKED_NAME, hideBlocked } from '../utils/blocking';

const seat = (id: string, name: string) => ({
  id, name, is_bot: false, present: true, connected: true, cards: 1, out: false, out_reason: null,
  last_bet: null, ready: false,
});

const state = {
  v: 1,
  server_time: 0,
  room: { id: 'R', name: 'The Sly Fox', host_id: 'me', status: 'playing', max_players: 8, max_hand: 3, games_played: 1 },
  me: { id: 'me', role: 'player', is_host: true },
  players: [seat('me', 'Ada'), seat('rude', 'BadName')],
  spectators: [{ id: 'rude2', name: 'Other', connected: true }],
  game: null,
  final: [{ id: 'rude', name: 'BadName', cards: 2, out: false, out_reason: null }],
  log: [{ id: 1, type: 'bet', ts: 0, player_id: 'rude', player_name: 'BadName' }],
} as unknown as RoomState;

describe('blocking', () => {
  it('hides blocked names everywhere, and never my own', () => {
    const out = hideBlocked(state, [{ id: 'rude', name: 'BadName' }, { id: 'me', name: 'Ada' }]);
    expect(out.players.map((p) => p.name)).toEqual(['Ada', BLOCKED_NAME]);
    expect(out.final![0].name).toBe(BLOCKED_NAME);
    expect(out.log[0].player_name).toBe(BLOCKED_NAME);
    expect(out.spectators[0].name).toBe('Other');
  });

  it('leaves the state alone when no one is blocked', () => {
    expect(hideBlocked(state, [])).toBe(state);
  });
});
