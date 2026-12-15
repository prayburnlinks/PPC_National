import {
  FESTIVE_THEME_END,
  colors,
  festiveColors,
  getColorsForDate,
  isFestiveThemeActive,
  originalColors,
  usesFestiveTheme,
} from '../../constants/theme';

// The palette exactly as it was before the festive theme existed. When the
// festive period ends the app must land on precisely this, so any change to
// these values is a change to the permanent look and has to be deliberate.
const ORIGINAL_BEFORE_FESTIVE = {
  darkBlue: '#0A1F44',
  blue: '#1A3A8F',
  lightBlue: '#2D5BE3',
  red: '#CC1E1E',
  darkRed: '#8B0000',
  white: '#FFFFFF',
  darkGreen: '#1A7A4A',
  green: '#2EAD6F',
  gold: '#D4A017',
  background: '#F4F6FB',
  surface: '#FFFFFF',
  surfaceLight: '#E8EDF8',
  border: '#D0D9EE',
  textPrimary: '#0A1F44',
  textSecondary: '#4A5878',
  textTertiary: '#8A95B0',
  placeholder: '#B0BAD0',
  success: '#2EAD6F',
  error: '#CC1E1E',
  warning: '#D4A017',
  info: '#1A3A8F',
  overlayDark: 'rgba(10, 31, 68, 0.7)',
  overlayLight: 'rgba(255, 255, 255, 0.1)',
  purple: '#1A3A8F',
  lightPurple: '#2D5BE3',
  darkPurple: '#0A1F44',
  orangeRed: '#CC1E1E',
};

// WCAG contrast ratio between two #rrggbb colours.
const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const channel = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('original palette (what the app returns to)', () => {
  it('keeps every colour it had before the festive theme', () => {
    expect(originalColors).toMatchObject(ORIGINAL_BEFORE_FESTIVE);
  });

  it('gives the new role tokens the values the old code used, so nothing shifts', () => {
    expect(originalColors.accent).toBe(ORIGINAL_BEFORE_FESTIVE.blue);
    expect(originalColors.tabBar).toBe(ORIGINAL_BEFORE_FESTIVE.white);
    expect(originalColors.tabBarBorder).toBe(ORIGINAL_BEFORE_FESTIVE.border);
    expect(originalColors.splash).toBe(ORIGINAL_BEFORE_FESTIVE.darkBlue);
    expect(originalColors.successTint).toBe('#F0FBF6');
    expect(originalColors.warningTint).toBe('#FFFBEB');
    expect(originalColors.pendingTint).toBe('#FFF4D6');
    expect(originalColors.pendingText).toBe('#8A5A00');
    expect(originalColors.errorTint).toBe('#FFF0EE');
    expect(originalColors.errorBorder).toBe('#FFD4C9');
    expect(originalColors.categoryText).toBeNull();
    expect(originalColors.roleAll).toBe(ORIGINAL_BEFORE_FESTIVE.textPrimary);
    expect(originalColors.roleMember).toBe(ORIGINAL_BEFORE_FESTIVE.textSecondary);
    expect(originalColors.inputText).toBe('#000000');
    // Card surfaces used to be `white`; they are `surface` now and must match.
    expect(originalColors.surface).toBe(originalColors.white);
  });
});

describe('temporary festive theme', () => {
  it('defines exactly the same colour names as the original palette', () => {
    expect(Object.keys(festiveColors).sort()).toEqual(Object.keys(originalColors).sort());
  });

  it('ends at local midnight on 1 January 2027', () => {
    const end = new Date(FESTIVE_THEME_END);
    expect([end.getFullYear(), end.getMonth(), end.getDate()]).toEqual([2027, 0, 1]);
    expect([end.getHours(), end.getMinutes(), end.getSeconds()]).toEqual([0, 0, 0]);
  });

  it('uses the festive palette up to the last millisecond of 2026', () => {
    const beforeCutoff = new Date('2026-12-31T23:59:59.999');

    expect(isFestiveThemeActive(beforeCutoff)).toBe(true);
    expect(getColorsForDate(beforeCutoff)).toBe(festiveColors);
    expect(getColorsForDate(new Date('2026-12-15T09:00:00'))).toBe(festiveColors);
  });

  it('returns to the original palette at 1 January 2027 and stays there', () => {
    const cutoff = new Date(FESTIVE_THEME_END);

    expect(isFestiveThemeActive(cutoff)).toBe(false);
    expect(getColorsForDate(cutoff)).toBe(originalColors);
    expect(getColorsForDate(new Date('2027-01-01T00:00:00.001'))).toBe(originalColors);
    expect(getColorsForDate(new Date('2027-06-15T12:00:00'))).toBe(originalColors);
    expect(getColorsForDate(new Date('2030-01-01T00:00:00'))).toBe(originalColors);
  });

  it('selects the palette for the current app launch', () => {
    expect(colors).toBe(getColorsForDate());
    expect(usesFestiveTheme).toBe(colors === festiveColors);
  });
});

// Fakes only the clock, so the palette chosen at import time can be checked for
// a launch on either side of the end date.
const ONLY_THE_CLOCK = [
  'nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
  'setTimeout', 'clearTimeout', 'queueMicrotask', 'requestAnimationFrame',
  'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'hrtime', 'performance',
];
const loadThemeAt = (now) => {
  jest.useFakeTimers({ now, doNotFake: ONLY_THE_CLOCK });
  let theme;
  jest.isolateModules(() => {
    theme = require('../../constants/theme');
  });
  return theme;
};

describe('the palette a launch gets', () => {
  afterEach(() => jest.useRealTimers());

  it('is festive when the app starts in the last minute of 2026', () => {
    const theme = loadThemeAt(new Date(2026, 11, 31, 23, 59, 59));

    expect(theme.colors).toBe(theme.festiveColors);
    expect(theme.usesFestiveTheme).toBe(true);
  });

  it('is the original when the app starts at midnight on 1 January 2027', () => {
    const theme = loadThemeAt(new Date(2027, 0, 1, 0, 0, 0));

    expect(theme.colors).toBe(theme.originalColors);
    expect(theme.usesFestiveTheme).toBe(false);
  });

  it('stays the original long after', () => {
    const theme = loadThemeAt(new Date(2027, 11, 25, 12, 0, 0));

    expect(theme.colors).toBe(theme.originalColors);
  });
});

describe('festive palette legibility', () => {
  const f = festiveColors;
  const bodyTextPairs = [];
  ['background', 'surface', 'surfaceLight'].forEach((surface) => {
    ['textPrimary', 'textSecondary', 'accent'].forEach((text) => {
      bodyTextPairs.push([text, surface]);
    });
  });

  it.each(bodyTextPairs)('%s text reads on %s (AA, 4.5:1)', (text, surface) => {
    expect(contrast(f[text], f[surface])).toBeGreaterThanOrEqual(4.5);
  });

  // Tertiary text is the quiet metadata line, in the original too (3.0:1 there).
  it('keeps the quiet tertiary text above the original palette\'s own contrast', () => {
    expect(contrast(f.textTertiary, f.surface)).toBeGreaterThanOrEqual(
      contrast(originalColors.textTertiary, originalColors.surface),
    );
  });

  // The app writes white on every filled button, badge and header.
  it.each(['blue', 'red', 'darkBlue', 'darkRed', 'darkGreen', 'orangeRed', 'purple', 'lightBlue', 'roleAll', 'roleMember'])(
    'white text reads on a %s fill (AA, 4.5:1)',
    (fill) => {
      expect(contrast(f.white, f[fill])).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('reads dark text on the gold buttons', () => {
    expect(contrast(f.darkBlue, f.gold)).toBeGreaterThanOrEqual(4.5);
  });

  it('reads red error text on a card', () => {
    expect(contrast(f.red, f.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('reads the role chips as text on a card, not only as a fill', () => {
    expect(contrast(f.roleAll, f.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(f.roleMember, f.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('reads every event category colour as text on white', () => {
    ['red', 'blue', 'darkBlue', 'darkGreen', 'lightBlue'].forEach((c) => {
      expect(contrast(f[c], f.surface)).toBeGreaterThanOrEqual(4.5);
    });
    expect(f.categoryText).toBeNull();
  });

  it('keeps typed text and the tab bar labels readable', () => {
    expect(contrast(f.inputText, f.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(f.accent, f.tabBar)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(f.textSecondary, f.tabBar)).toBeGreaterThanOrEqual(4.5);
  });

  it('is a white theme: screens and cards are white', () => {
    expect(f.background).toBe('#FFFFFF');
    expect(f.surface).toBe('#FFFFFF');
    expect(luminance(f.surfaceLight)).toBeGreaterThan(0.85);
    expect(luminance(f.textPrimary)).toBeLessThan(0.05);
  });

  it('keeps the in-app loading screen the same navy as the native splash', () => {
    expect(f.splash).toBe(originalColors.splash);
  });
});
