import { watchThemeExpiry } from '../../utils/themeExpiry';

jest.mock('expo-updates', () => ({ reloadAsync: jest.fn() }));

// A stand-in for react-native's AppState that lets the test fire its events.
const makeAppState = () => {
  const remove = jest.fn();
  let listener;
  return {
    remove,
    addEventListener: jest.fn((event, cb) => {
      expect(event).toBe('change');
      listener = cb;
      return { remove };
    }),
    emit: (state) => listener(state),
  };
};

const setup = ({ festiveAtLaunch, festiveNow, reload = jest.fn() }) => {
  const appState = makeAppState();
  let isFestiveNow = festiveNow;
  const stop = watchThemeExpiry({
    appState,
    reload,
    isFestiveNow: () => isFestiveNow,
    festiveAtLaunch,
  });
  return { appState, reload, stop, setNow: (v) => { isFestiveNow = v; } };
};

describe('watchThemeExpiry', () => {
  it('reloads when the app comes back after the festive period has ended', () => {
    const { appState, reload } = setup({ festiveAtLaunch: true, festiveNow: false });

    appState.emit('active');

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does nothing while the festive period is still running', () => {
    const { appState, reload } = setup({ festiveAtLaunch: true, festiveNow: true });

    appState.emit('active');

    expect(reload).not.toHaveBeenCalled();
  });

  it('does nothing when the app launched after the festive period', () => {
    const { appState, reload } = setup({ festiveAtLaunch: false, festiveNow: false });

    appState.emit('active');

    expect(reload).not.toHaveBeenCalled();
  });

  it('ignores the app going to the background or becoming inactive', () => {
    const { appState, reload } = setup({ festiveAtLaunch: true, festiveNow: false });

    appState.emit('background');
    appState.emit('inactive');

    expect(reload).not.toHaveBeenCalled();
  });

  it('checks the date each time the app returns, not once at start', () => {
    const { appState, reload, setNow } = setup({ festiveAtLaunch: true, festiveNow: true });

    appState.emit('active');
    expect(reload).not.toHaveBeenCalled();

    setNow(false); // midnight passes while the app is in the background
    appState.emit('active');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('survives a reload that rejects (development builds cannot reload)', async () => {
    const reload = jest.fn().mockRejectedValue(new Error('not supported'));
    const { appState } = setup({ festiveAtLaunch: true, festiveNow: false, reload });

    expect(() => appState.emit('active')).not.toThrow();
    await Promise.resolve();
    expect(reload).toHaveBeenCalled();
  });

  it('survives a reload that throws synchronously', () => {
    const reload = jest.fn(() => { throw new Error('not supported'); });
    const { appState } = setup({ festiveAtLaunch: true, festiveNow: false, reload });

    expect(() => appState.emit('active')).not.toThrow();
  });

  it('stops listening when unsubscribed', () => {
    const { appState, stop } = setup({ festiveAtLaunch: true, festiveNow: false });

    stop();

    expect(appState.remove).toHaveBeenCalledTimes(1);
  });
});

describe('watchThemeExpiry against the real theme and clock', () => {
  afterEach(() => jest.useRealTimers());

  it('reloads an app opened before midnight on 31 December once it is resumed after midnight', () => {
    jest.useFakeTimers({
      now: new Date(2026, 11, 31, 23, 59, 0),
      doNotFake: [
        'nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
        'setTimeout', 'clearTimeout', 'queueMicrotask', 'requestAnimationFrame',
        'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'hrtime', 'performance',
      ],
    });
    const appState = makeAppState();
    const reload = jest.fn();

    jest.isolateModules(() => {
      // Imported now, so the theme is chosen at this (festive) moment, as at app launch.
      const { watchThemeExpiry: watch } = require('../../utils/themeExpiry');
      watch({ appState, reload });
    });

    appState.emit('active');
    expect(reload).not.toHaveBeenCalled();

    jest.setSystemTime(new Date(2027, 0, 1, 0, 0, 1));
    appState.emit('active');
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
