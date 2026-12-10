import React, { createContext, useContext } from 'react';
import { StyleSheet } from 'react-native';
import { useGutter, useResolvedSkin } from '@/app/lib/ThemeContext';
import type { Palette } from '@/constants/theme';
import { palettes, raisedPalettes } from '@/constants/theme';

/** True inside a page that opens as a sheet, which takes the raised colours. */
const RaisedContext = createContext(false);

/** Gives a screen the raised colours of a sheet (see raisedPalettes). */
export function asSheet<P extends object>(Screen: React.ComponentType<P>) {
  function Sheet(props: P) {
    return React.createElement(RaisedContext.Provider, { value: true }, React.createElement(Screen, props));
  }
  Sheet.displayName = `Sheet(${Screen.displayName ?? Screen.name})`;
  return Sheet;
}

/** Colour tokens for the skin in use. */
export function useColors(): Palette {
  const skin = useResolvedSkin();
  return (useContext(RaisedContext) ? raisedPalettes : palettes)[skin];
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
    const raised = useContext(RaisedContext);
    const key = `${skin}:${g}:${raised}`;
    const c = (raised ? raisedPalettes : palettes)[skin];
    return (cache[key] ??= StyleSheet.create(build(c, { g, e: (base) => Math.round((base * g) / 16) })) as T);
  };
}
