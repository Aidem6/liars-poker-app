import { StyleSheet } from 'react-native';
import { useGutter, useResolvedSkin } from '@/app/lib/ThemeContext';
import type { Palette } from '@/constants/theme';
import { palettes } from '@/constants/theme';

/** Colour tokens for the skin in use. */
export function useColors(): Palette {
  return palettes[useResolvedSkin()];
}

/** Layout values the player can change. */
export type Layout = {
  /** Space between the screen edge and the content (0–16, default 16). */
  g: number;
  /**
   * Scales an edge space that was designed for the default 16 (for example a
   * drawer's 20 or a pop-up's 24) so it shrinks with the setting.
   */
  e: (base: number) => number;
};

/**
 * Declares a stylesheet that depends on the colour tokens and the side margin.
 * Returns a hook that gives the sheet for the current skin and margin. Each
 * combination's sheet is built once.
 */
export function createStyles<T extends StyleSheet.NamedStyles<T>>(build: (c: Palette, l: Layout) => T) {
  const cache: Record<string, T> = {};
  return function useStyles(): T {
    const skin = useResolvedSkin();
    const g = useGutter();
    const key = `${skin}:${g}`;
    return (cache[key] ??= StyleSheet.create(build(palettes[skin], { g, e: (base) => Math.round((base * g) / 16) })) as T);
  };
}
