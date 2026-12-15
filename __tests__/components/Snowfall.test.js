import React from 'react';
import { Animated, AccessibilityInfo } from 'react-native';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import Snowfall, { makeFlakes } from '../../components/Snowfall';

const layout = (el, width = 390, height = 220) =>
  act(() => { fireEvent(el, 'layout', { nativeEvent: { layout: { width, height } } }); });

const hidden = { includeHiddenElements: true };

describe('makeFlakes', () => {
  it('gives the same flakes every time', () => {
    expect(makeFlakes(10)).toEqual(makeFlakes(10));
  });

  it('keeps every flake inside the ranges the animation relies on', () => {
    makeFlakes(200).forEach((f) => {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.x).toBeLessThanOrEqual(1);
      // the wrap point is 1 - phase and must stay inside (0, 1)
      expect(f.phase).toBeGreaterThan(0.01);
      expect(f.phase).toBeLessThan(0.99);
      expect(f.size).toBeGreaterThanOrEqual(2);
      expect(f.size).toBeLessThanOrEqual(5);
      expect(f.opacity).toBeGreaterThan(0.3);
      expect(f.opacity).toBeLessThanOrEqual(0.9);
      expect(f.duration).toBeGreaterThan(5000);
    });
  });
});

describe('Snowfall', () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  });
  afterEach(() => jest.restoreAllMocks());

  it('draws no flakes until it knows how big the area is', async () => {
    const { getByTestId, queryAllByTestId } = render(<Snowfall />);
    await waitFor(() => expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalled());

    expect(getByTestId('snowfall', hidden)).toBeTruthy();
    expect(queryAllByTestId('snowflake', hidden)).toHaveLength(0);
    await act(async () => {});
  });

  it('fills the area with the requested number of flakes', async () => {
    const { getByTestId, findAllByTestId } = render(<Snowfall count={12} />);
    layout(getByTestId('snowfall', hidden));

    expect(await findAllByTestId('snowflake', hidden)).toHaveLength(12);
  });

  it('animates each flake with a looping fall', async () => {
    const loop = jest.spyOn(Animated, 'loop');
    const { getByTestId, findAllByTestId } = render(<Snowfall count={9} />);
    layout(getByTestId('snowfall', hidden));
    await findAllByTestId('snowflake', hidden);

    expect(loop).toHaveBeenCalledTimes(9);
  });

  it('stops every animation when it leaves the screen', async () => {
    const stops = [];
    jest.spyOn(Animated, 'loop').mockImplementation(() => {
      const stop = jest.fn();
      stops.push(stop);
      return { start: jest.fn(), stop };
    });
    const { getByTestId, findAllByTestId, unmount } = render(<Snowfall count={6} />);
    layout(getByTestId('snowfall', hidden));
    await findAllByTestId('snowflake', hidden);

    unmount();

    expect(stops).toHaveLength(6);
    stops.forEach((stop) => expect(stop).toHaveBeenCalled());
  });

  it('holds still, but still shows snow, for someone who reduces motion', async () => {
    AccessibilityInfo.isReduceMotionEnabled.mockResolvedValue(true);
    const loop = jest.spyOn(Animated, 'loop');
    const { getByTestId, findAllByTestId } = render(<Snowfall count={8} />);
    layout(getByTestId('snowfall', hidden));

    expect(await findAllByTestId('snowflake', hidden)).toHaveLength(8);
    expect(loop).not.toHaveBeenCalled();
  });

  it('never takes a touch or screen-reader focus', async () => {
    const { getByTestId } = render(<Snowfall />);
    await act(async () => {});
    const layer = getByTestId('snowfall', hidden);

    expect(layer.props.pointerEvents).toBe('none');
    expect(layer.props.accessibilityElementsHidden).toBe(true);
    expect(layer.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});
