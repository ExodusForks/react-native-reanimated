import React from 'react';
import { View, Button } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { renderHook } from '@testing-library/react-hooks';
import type { SharedValue } from '../src';
import Animated, {
  cancelAnimation,
  makeMutable,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from '../src';
import { getAnimatedStyle } from '../src/jestUtils';

interface Props {
  sharedValue: SharedValue<number>;
}

const AnimatedSharedValueComponent = (props: Props) => {
  const widthSV = props.sharedValue;

  const style = useAnimatedStyle(() => {
    return {
      width: withTiming(widthSV.value, { duration: 500 }),
    };
  });

  return (
    <View style={{ flex: 1, flexDirection: 'column' }}>
      <Animated.View
        testID="view"
        style={[
          { width: 0, height: 80, backgroundColor: 'black', margin: 30 },
          style,
        ]}
      />
      <Button
        testID="button"
        title="toggle"
        onPress={() => {
          widthSV.value = 100;
        }}
      />
    </View>
  );
};

const AnimatedComponent = () => {
  return <AnimatedSharedValueComponent sharedValue={useSharedValue(0)} />;
};

const getDefaultStyle = () => ({
  width: 0,
  height: 80,
  backgroundColor: 'black',
  margin: 30,
});

describe('Tests of animations', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  test('cancelAnimation preserves a write queued before cancellation', () => {
    // Native JS reads see the last UI value until queued writes run.
    const ui = makeMutable(5);
    const pending: Array<() => void> = [];
    const js: SharedValue<number> = {
      get: () => ui.get(),
      set: (value) => ui.set(value),
      addListener: ui.addListener,
      removeListener: ui.removeListener,
      get value() {
        return ui.value;
      },
      set value(next: number) {
        pending.push(() => {
          ui.value = next;
        });
      },
      modify(modifier, forceUpdate) {
        pending.push(() => ui.modify(modifier, forceUpdate));
      },
    };

    js.value = 11;
    cancelAnimation(js);
    pending.forEach((run) => run());
    expect(ui.value).toBe(11);
  });

  test('cancelAnimation stops at the current position without notifying listeners again', () => {
    const progress = makeMutable(0);
    progress.value = withTiming(100, { duration: 500 });
    jest.advanceTimersByTime(250);
    const position = progress.value;
    expect(position).toBeGreaterThan(0);
    expect(position).toBeLessThan(100);

    const listener = jest.fn();
    progress.addListener(1, listener);
    cancelAnimation(progress);
    jest.advanceTimersByTime(500);

    expect(progress.value).toBe(position);
    expect(listener).not.toHaveBeenCalled();
  });

  test('withTiming animation', () => {
    const style = getDefaultStyle();

    const { getByTestId } = render(<AnimatedComponent />);
    const view = getByTestId('view');
    const button = getByTestId('button');
    expect(view.props.style.width).toBe(0);
    expect(view).toHaveAnimatedStyle(style);
    fireEvent.press(button);
    jest.advanceTimersByTime(600);
    style.width = 100;
    expect(view).toHaveAnimatedStyle(style);
  });

  test('withTiming animation, get animated style', () => {
    const { getByTestId } = render(<AnimatedComponent />);
    const view = getByTestId('view');
    const button = getByTestId('button');
    fireEvent.press(button);
    jest.advanceTimersByTime(600);
    const style = getAnimatedStyle(view);
    expect(style.width).toBe(100);
  });

  test('withTiming animation, width in a middle of animation', () => {
    const style = getDefaultStyle();

    const { getByTestId } = render(<AnimatedComponent />);
    const view = getByTestId('view');
    const button = getByTestId('button');

    expect(view.props.style.width).toBe(0);
    expect(view).toHaveAnimatedStyle(style);

    fireEvent.press(button);
    jest.advanceTimersByTime(250);

    style.width = 50; // value of component width after 150ms of animation
    expect(view).toHaveAnimatedStyle(style);
  });

  test('withTiming animation, compare all styles', () => {
    const style = getDefaultStyle();

    const { getByTestId } = render(<AnimatedComponent />);
    const view = getByTestId('view');
    const button = getByTestId('button');

    fireEvent.press(button);
    jest.advanceTimersByTime(250);
    style.width = 50; // value of component width after 250ms of animation
    expect(view).toHaveAnimatedStyle(style, { shouldMatchAllProps: true });
  });

  test('withTiming animation, define shared value outside component', () => {
    let sharedValue: SharedValue<number>;
    renderHook(() => {
      sharedValue = useSharedValue(0);
    });
    const { getByTestId } = render(
      // @ts-expect-error TypeScript doesn't understand that renderHook defined sharedValue;
      <AnimatedSharedValueComponent sharedValue={sharedValue} />
    );
    const view = getByTestId('view');
    const button = getByTestId('button');

    fireEvent.press(button);
    jest.advanceTimersByTime(600);
    expect(view).toHaveAnimatedStyle({ width: 100 });
  });

  test('withTiming animation, change shared value outside component', () => {
    let sharedValue: SharedValue<number>;
    renderHook(() => {
      sharedValue = useSharedValue(0);
    });
    const { getByTestId } = render(
      // @ts-expect-error TypeScript doesn't understand that renderHook defined sharedValue;
      <AnimatedSharedValueComponent sharedValue={sharedValue} />
    );
    const view = getByTestId('view');
    // @ts-expect-error TypeScript doesn't understand that renderHook defined sharedValue;
    sharedValue.value = 50;
    jest.advanceTimersByTime(600);
    expect(view).toHaveAnimatedStyle({ width: 50 });
  });
});
