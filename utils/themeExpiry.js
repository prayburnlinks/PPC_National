/**
 * The colour theme is chosen once per app launch (constants/theme), because
 * every StyleSheet is built from it at import time. This reloads the app when
 * it returns to the foreground after the festive period has ended, so the
 * original theme is back without the OS having to close the app first.
 */

import { AppState } from 'react-native';
import * as Updates from 'expo-updates';
import { isFestiveThemeActive, usesFestiveTheme } from '../constants/theme';

export function watchThemeExpiry({
  appState = AppState,
  reload = () => Updates.reloadAsync(),
  isFestiveNow = isFestiveThemeActive,
  festiveAtLaunch = usesFestiveTheme,
} = {}) {
  const subscription = appState.addEventListener('change', (state) => {
    if (state !== 'active' || isFestiveNow() === festiveAtLaunch) return;
    // Reload is unavailable in development builds; the theme then simply
    // switches at the next launch.
    try {
      Promise.resolve(reload()).catch(() => {});
    } catch {
      // ignored for the same reason
    }
  });
  return () => subscription.remove();
}
