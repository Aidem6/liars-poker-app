/**
 * Is this phone app too old for the server?
 *
 * The server sends `{min, latest}` in `welcome` (both optional). Older than
 * `min` means it can't play any more ("Please update"); older than `latest`
 * means a newer version is in the stores ("Update available", dismissable).
 * The web app is deployed together with the server, so it is never behind.
 */
import { Platform } from 'react-native';
import Constants from 'expo-constants';

export type AppVersions = { min?: string; latest?: string };
export type UpdateNeed = 'none' | 'available' | 'required';

/** -1, 0 or 1, comparing "1.2.10" style versions number by number. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

export function updateNeed(current: string, versions: AppVersions | undefined): UpdateNeed {
  if (!versions || !current) return 'none';
  if (versions.min && compareVersions(current, versions.min) < 0) return 'required';
  if (versions.latest && compareVersions(current, versions.latest) < 0) return 'available';
  return 'none';
}

export const APP_VERSION: string = Constants.expoConfig?.version || '';

/** The store app first (opens in the player's own country), then the web page. */
export const STORE_URLS: string[] = Platform.select({
  ios: ['itms-apps://apps.apple.com/app/id6741585397', 'https://apps.apple.com/app/id6741585397'],
  android: ['market://details?id=com.tomczyk006.liarspokerapp', 'https://play.google.com/store/apps/details?id=com.tomczyk006.liarspokerapp'],
  default: [],
});

/** What this device should show for the server's versions. */
export function updateNeedHere(versions: AppVersions | undefined): UpdateNeed {
  return Platform.OS === 'web' ? 'none' : updateNeed(APP_VERSION, versions);
}
