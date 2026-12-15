/**
 * Theme / Design System
 * Pentecostal Protestant Church app color scheme and typography
 */

export const originalColors = {
  // Primary Colors - PPC Branding (Blue, White, Red)
  darkBlue: '#0A1F44',        // Deep navy blue
  blue: '#1A3A8F',            // Main blue
  lightBlue: '#2D5BE3',       // Light blue
  red: '#CC1E1E',             // Main red
  darkRed: '#8B0000',         // Deep red
  white: '#FFFFFF',

  // Secondary Colors
  darkGreen: '#1A7A4A',
  green: '#2EAD6F',
  gold: '#D4A017',

  // Neutrals
  background: '#F4F6FB',      // Light blue-tinted background
  surface: '#FFFFFF',
  surfaceLight: '#E8EDF8',
  border: '#D0D9EE',
  textPrimary: '#0A1F44',
  textSecondary: '#4A5878',
  textTertiary: '#8A95B0',
  placeholder: '#B0BAD0',

  // Status Colors
  success: '#2EAD6F',
  error: '#CC1E1E',
  warning: '#D4A017',
  info: '#1A3A8F',

  // Opacity variants
  overlayDark: 'rgba(10, 31, 68, 0.7)',
  overlayLight: 'rgba(255, 255, 255, 0.1)',

  // Aliases so existing code referencing purple/orangeRed still works
  purple: '#1A3A8F',
  lightPurple: '#2D5BE3',
  darkPurple: '#0A1F44',
  orangeRed: '#CC1E1E',

  // Roles that a single colour cannot serve in every theme. A theme can make
  // `blue` a button fill and `accent` the colour of highlighted text, borders
  // and icons, or make `surface` a dark card while `white` stays white.
  accent: '#1A3A8F',          // Highlighted text / outlines / active tab
  tabBar: '#FFFFFF',
  tabBarBorder: '#D0D9EE',
  splash: '#0A1F44',          // Must match the native splash baked into the binary
  successTint: '#F0FBF6',     // Pale status banners and chips
  warningTint: '#FFFBEB',
  pendingTint: '#FFF4D6',
  pendingText: '#8A5A00',
  errorTint: '#FFF0EE',
  errorBorder: '#FFD4C9',
  categoryText: null,         // null = event tags are written in their own category colour
  roleAll: '#0A1F44',         // Admin role chips: text AND the fill behind white text
  roleMember: '#4A5878',
  inputText: '#000000',       // TextInputs that never set a colour fall back to platform black
};

// Temporary festive theme (Dec 2026): white screens, evergreen headers and
// buttons, a gold tab-bar line, with the tree and snow on the Home header.
// Every key of originalColors must be present here; the tests enforce it.
export const festiveColors = {
  // Primary colors. `blue` fills the primary buttons (white text on it reads at
  // 5.3:1) and `accent` colours highlighted text and outlines on white; both are
  // evergreen, because gold is too pale to read as text on white (2.4:1).
  darkBlue: '#14402E',        // Evergreen headers
  blue: '#1F7A4D',
  lightBlue: '#A8324A',       // Cranberry: carries white text (Worship events)
  red: '#CC1E1E',
  darkRed: '#8B0000',
  white: '#FFFFFF',

  darkGreen: '#1A7A4A',
  green: '#2EAD6F',
  gold: '#D4A017',

  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceLight: '#EEF5F0',
  border: '#CADBCF',
  textPrimary: '#10291D',
  textSecondary: '#4A6355',
  textTertiary: '#6B8076',
  placeholder: '#9AAAA0',

  success: '#2EAD6F',
  error: '#CC1E1E',
  warning: '#D4A017',
  info: '#1F7A4D',

  overlayDark: 'rgba(8, 30, 20, 0.7)',
  overlayLight: 'rgba(255, 255, 255, 0.1)',

  purple: '#1F7A4D',
  lightPurple: '#A8324A',
  darkPurple: '#14402E',
  orangeRed: '#CC1E1E',

  accent: '#1F7A4D',
  tabBar: '#FFFFFF',
  tabBarBorder: '#D4A017',
  splash: '#0A1F44',
  successTint: '#F0FBF6',
  warningTint: '#FFFBEB',
  pendingTint: '#FFF4D6',
  pendingText: '#8A5A00',
  errorTint: '#FFF0EE',
  errorBorder: '#FFD4C9',
  categoryText: null,         // category colours read fine as text on white
  roleAll: '#14402E',         // Admin role chips: text AND the fill behind white text
  roleMember: '#4A6355',
  inputText: '#10291D',
};

// Local midnight at the start of 1 January 2027: the festive theme ends here
// and the original theme is back, with no new release needed.
// Built from numbers, not a date string, so every JS engine reads it as local time.
export const FESTIVE_THEME_END = new Date(2027, 0, 1, 0, 0, 0, 0);

export const isFestiveThemeActive = (now = new Date()) =>
  now.getTime() < FESTIVE_THEME_END.getTime();

export const getColorsForDate = (now = new Date()) =>
  isFestiveThemeActive(now) ? festiveColors : originalColors;

// Chosen once per app launch. StyleSheets are built from it at import time, so
// a running app cannot change theme; App.js reloads when it returns to the
// foreground after the end date (see usesFestiveTheme).
export const colors = getColorsForDate();
export const usesFestiveTheme = colors === festiveColors;

export const typography = {
  // Font families (using system fonts)
  fontFamily: {
    regular: 'System',
    medium: 'System',
    bold: 'System',
  },
  
  // Sizes — floor raised from 8pt to 11pt and body from 12pt to 14pt for readability
  sizes: {
    xs: 11,
    sm: 12,
    base: 14,
    md: 15,
    lg: 16,
    xl: 18,
    xxl: 20,
    xxxl: 24,
    h1: 28,
    h2: 20,
    h3: 16,
    h4: 14,
  },
  
  // Font weights
  weights: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
    extrabold: '800',
  },
  
  // Line heights
  lineHeights: {
    tight: 1.0,
    normal: 1.2,
    relaxed: 1.5,
    loose: 1.8,
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
};

export const borderRadius = {
  none: 0,
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 20,
  full: 99999,
};

export const shadows = {
  none: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 6,
  },
};

export default {
  colors,
  typography,
  spacing,
  borderRadius,
  shadows,
};
