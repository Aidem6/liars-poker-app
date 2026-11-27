/**
 * Players this person blocked (App Store guideline 1.2). Saved on this device.
 * A blocked player's name shows as "Blocked player" and their reactions are
 * hidden; they can still sit at the same table, since rooms are joined by code.
 */
import type { RoomState } from '@/net/protocol';
import { createLocalStore, isRecord } from './localStore';

export interface BlockedPlayer {
  id: string;
  /** Their name when blocked, so the list in the report sheet can say who it is. */
  name: string;
}

export const BLOCKED_NAME = 'Blocked player';

export const blockedStore = createLocalStore<BlockedPlayer[]>('@liars_poker_blocked', (raw) =>
  Array.isArray(raw)
    ? raw.filter((p): p is BlockedPlayer => isRecord(p) && typeof p.id === 'string' && typeof p.name === 'string')
    : [],
);

export const isBlocked = (id: string) => blockedStore.get().some((p) => p.id === id);

export function block(player: BlockedPlayer) {
  blockedStore.set((list) => (list.some((p) => p.id === player.id) ? list : [...list, player]));
}

export function unblock(id: string) {
  blockedStore.set((list) => list.filter((p) => p.id !== id));
}

/** The room as this person should see it: blocked players' names replaced. */
export function hideBlocked(state: RoomState, blocked: BlockedPlayer[] = blockedStore.get()): RoomState {
  if (!blocked.length) return state;
  const ids = new Set(blocked.map((p) => p.id));
  if (ids.has(state.me.id)) ids.delete(state.me.id);
  const rename = <T extends { id: string; name: string }>(p: T): T => (ids.has(p.id) ? { ...p, name: BLOCKED_NAME } : p);
  return {
    ...state,
    players: state.players.map(rename),
    spectators: state.spectators.map(rename),
    final: state.final?.map(rename),
    log: state.log.map((entry) =>
      entry.player_id && ids.has(entry.player_id) ? { ...entry, player_name: BLOCKED_NAME } : entry,
    ),
  };
}
