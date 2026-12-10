/**
 * The bottom tabs float over the screens (see-through), so each tab
 * screen adds this much room at the end of its scroll content to keep the last
 * row reachable above the bar. It covers the "now playing" bar too.
 */
import { createContext, useContext } from 'react';

export const TabBarSpaceContext = createContext(0);

export function useTabBarSpace() {
  return useContext(TabBarSpaceContext);
}
