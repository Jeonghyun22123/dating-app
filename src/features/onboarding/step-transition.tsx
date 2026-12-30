import { type ReactNode, useEffect, useState } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

const OUT_MS = 100;
const IN_MS = 240;
const SHIFT = 40;

type Props<T extends string> = {
  /** 보여줄 화면. 바뀌면 지금 화면이 옆으로 빠지고 새 화면이 들어옵니다 */
  id: T;
  /** 화면 순서. 앞으로 가는지 뒤로 가는지에 따라 움직이는 방향이 바뀝니다 */
  order: readonly T[];
  render: (id: T) => ReactNode;
};

/** 가입 질문이 바뀔 때의 부드러운 전환 */
export function StepTransition<T extends string>({ id, order, render }: Props<T>) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(id);
  const x = useSharedValue(0);
  const opacity = useSharedValue(1);
  const forward = order.indexOf(id) >= order.indexOf(shown) ? 1 : -1;

  useEffect(() => {
    if (id === shown) {
      // 빠지는 도중에 원래 화면으로 되돌아온 경우: 흐려진 화면을 제자리로 돌려놓습니다.
      x.set(withTiming(0, { duration: IN_MS }));
      opacity.set(withTiming(1, { duration: IN_MS }));
      return;
    }
    const outMs = reduced ? 0 : OUT_MS;
    x.set(withTiming(-SHIFT * forward, { duration: outMs }));
    opacity.set(withTiming(0, { duration: outMs }));
    const timer = setTimeout(() => {
      setShown(id);
      if (reduced) {
        x.set(0);
        opacity.set(1);
        return;
      }
      x.set(SHIFT * forward);
      x.set(withTiming(0, { duration: IN_MS, easing: Easing.out(Easing.cubic) }));
      opacity.set(withTiming(1, { duration: IN_MS }));
    }, outMs);
    return () => clearTimeout(timer);
    // 전환은 보여줄 화면이 바뀔 때만 시작합니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateX: x.value }] }));
  return (
    // 넘어가는 동안에는 이전 화면의 버튼이 눌리지 않게 합니다.
    <Animated.View style={[{ flex: 1 }, style]} pointerEvents={id === shown ? 'auto' : 'none'}>
      {render(shown)}
    </Animated.View>
  );
}
