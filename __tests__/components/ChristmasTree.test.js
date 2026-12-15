import React from 'react';
import { Animated, AccessibilityInfo } from 'react-native';
import { render, waitFor, act } from '@testing-library/react-native';
import ChristmasTree from '../../components/ChristmasTree';

const hidden = { includeHiddenElements: true };
const dims = (style) => Object.assign({}, ...[].concat(style).filter(Boolean));

describe('ChristmasTree', () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  });
  afterEach(() => jest.restoreAllMocks());

  it('shows the tree with two layers of lights over it', async () => {
    const { getByTestId } = render(<ChristmasTree />);
    await act(async () => {});

    expect(getByTestId('christmas-tree-base', hidden)).toBeTruthy();
    expect(getByTestId('christmas-tree-lights-a', hidden)).toBeTruthy();
    expect(getByTestId('christmas-tree-lights-b', hidden)).toBeTruthy();
  });

  it('keeps the proportions of the artwork and scales with the scale prop', async () => {
    const { getByTestId, rerender } = render(<ChristmasTree scale={1} />);
    await act(async () => {});
    const full = dims(getByTestId('christmas-tree', hidden).props.style);
    rerender(<ChristmasTree scale={0.5} />);
    const half = dims(getByTestId('christmas-tree', hidden).props.style);

    expect(full.height / full.width).toBeCloseTo(460 / 300, 1);
    expect(half.width).toBe(full.width / 2);
    expect(Math.abs(half.height - full.height / 2)).toBeLessThanOrEqual(1);
  });

  it('lays every layer over the same area', async () => {
    const { getByTestId } = render(<ChristmasTree />);
    await act(async () => {});
    const box = dims(getByTestId('christmas-tree', hidden).props.style);

    ['christmas-tree-base', 'christmas-tree-lights-a', 'christmas-tree-lights-b'].forEach((id) => {
      const layer = dims(getByTestId(id, hidden).props.style);
      expect([layer.width, layer.height, layer.top, layer.left]).toEqual([box.width, box.height, 0, 0]);
    });
  });

  it('twinkles with one looping animation', async () => {
    const loop = jest.spyOn(Animated, 'loop');
    render(<ChristmasTree />);

    await waitFor(() => expect(loop).toHaveBeenCalledTimes(1));
  });

  it('stops twinkling when it leaves the screen', async () => {
    const stop = jest.fn();
    jest.spyOn(Animated, 'loop').mockReturnValue({ start: jest.fn(), stop });
    const { unmount } = render(<ChristmasTree />);
    await act(async () => {});

    unmount();

    expect(stop).toHaveBeenCalled();
  });

  it('holds the lights still for someone who reduces motion', async () => {
    AccessibilityInfo.isReduceMotionEnabled.mockResolvedValue(true);
    const loop = jest.spyOn(Animated, 'loop');
    const { getByTestId } = render(<ChristmasTree />);
    await act(async () => {});

    expect(loop).not.toHaveBeenCalled();
    // both layers stay visible, so the tree is still lit
    expect(dims(getByTestId('christmas-tree-lights-a', hidden).props.style).opacity).toBeGreaterThan(0.5);
    expect(dims(getByTestId('christmas-tree-lights-b', hidden).props.style).opacity).toBeGreaterThan(0.5);
  });

  it('is decoration only: hidden from screen readers and never takes a touch', async () => {
    const { getByTestId } = render(<ChristmasTree />);
    await act(async () => {});
    const tree = getByTestId('christmas-tree', hidden);

    expect(tree.props.accessibilityElementsHidden).toBe(true);
    expect(tree.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(tree.props.pointerEvents).toBe('none');
  });
});
