/**
 * How the game screen looks, saved on this device. One store, so the Settings
 * screen and a game that is open at the same time always agree.
 */
import { createLocalStore, isRecord, useLocalStore } from './localStore';

/**
 * How the experimental table picks a bet: the usual row of hand types ('classic'),
 * bigger dropdowns below the Check and Bet buttons that open a list of hands drawn
 * as cards ('list'), or one card you swipe through, bet by bet and hand type by
 * hand type ('card').
 */
export type PickerStyle = 'classic' | 'list' | 'card';
const PICKER_STYLES: readonly PickerStyle[] = ['classic', 'list', 'card'];

export type TablePrefs = {
  /** A list of moves instead of the table (advanced). */
  timeline: boolean;
  /** The trial table: bets drawn as cards above each seat, and a choice of bet pickers (advanced). */
  experimental: boolean;
  /** The bet picker the experimental table uses. */
  picker: PickerStyle;
};

export const DEFAULT_TABLE_PREFS: TablePrefs = { timeline: false, experimental: false, picker: 'classic' };

export const tablePrefsStore = createLocalStore<TablePrefs>('@liars_poker_table_prefs', (raw) => {
  if (!isRecord(raw)) return DEFAULT_TABLE_PREFS;
  return {
    timeline: raw.timeline === true,
    experimental: raw.experimental === true,
    picker: PICKER_STYLES.includes(raw.picker) ? raw.picker : DEFAULT_TABLE_PREFS.picker,
  };
});

export const useTablePrefs = () => useLocalStore(tablePrefsStore);

export const setTablePrefs = (change: Partial<TablePrefs>) =>
  tablePrefsStore.set((prev) => ({ ...prev, ...change }));
