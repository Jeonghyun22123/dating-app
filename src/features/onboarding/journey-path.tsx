import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from '@/components/ui/text';
import { IconButton } from '@/components/ui/top-bar';
import { PIN_HEART_PATH, PIN_PATH } from '@/features/brand/paths';
import { useThemeColors } from '@/theme/theme-view';

/** 길 영역의 높이 (키보드에 가리지 않게 계산할 때도 씁니다) */
export const JOURNEY_HEIGHT = 76;

const PIN = { width: 24, height: 30 };
/** 길의 양 끝에서 핀이 잘리지 않게 두는 여백 */
const INSET = 14;
const BASE = 40;
const WAVE = 5;

// 핀과 길이 같은 식을 쓰므로 핀 끝은 늘 길 위에 있습니다.
function pointX(t: number, width: number) {
  'worklet';
  return INSET + t * (width - INSET * 2);
}
function pointY(t: number) {
  'worklet';
  return BASE - WAVE * Math.sin(t * Math.PI * 3);
}

/** 길 위의 장소. at 은 길 전체에서의 위치(0~1) */
export const STOPS = [
  { label: '내 소개', at: 0 },
  { label: '동네', at: 0.68 },
  { label: '사진', at: 0.84 },
  { label: '도착', at: 1 },
];

type Props = {
  /** 지금 위치 (0~1) */
  at: number;
  /** 화면 읽기 프로그램에 읽어 줄 순서 */
  current: number;
  total: number;
  onBack?: () => void;
};

/** 가입 화면 위에 고정된 지도 길. 답할 때마다 하트 핀이 다음 장소로 움직입니다. */
export function JourneyPath({ at, current, total, onBack }: Props) {
  const colors = useThemeColors();
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(at);

  // "동작 줄이기"를 켠 기기에서는 움직임 없이 바로 옮겨집니다 (reanimated 기본 동작).
  useEffect(() => {
    progress.set(withTiming(at, { duration: 550, easing: Easing.inOut(Easing.cubic) }));
  }, [at, progress]);

  const road = useMemo(
    () =>
      Array.from({ length: 61 }, (_, i) => {
        const t = i / 60;
        return `${i ? 'L' : 'M'}${pointX(t, width).toFixed(1)} ${pointY(t).toFixed(1)}`;
      }).join(''),
    [width],
  );
  const walked = useAnimatedStyle(() => ({ width: pointX(progress.value, width) }));
  const pin = useAnimatedStyle(() => ({
    transform: [
      { translateX: pointX(progress.value, width) - PIN.width / 2 },
      { translateY: pointY(progress.value) - PIN.height },
    ],
  }));

  return (
    <View className="items-center px-3" style={{ height: JOURNEY_HEIGHT }}>
      <View className="w-full max-w-md flex-row items-center">
        <View className="w-11">
          {onBack ? <IconButton icon="chevron-back" size={28} label="이전 질문" onPress={onBack} /> : null}
        </View>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`가입 진행 ${total}단계 중 ${current}번째`}
          className="mr-3 flex-1"
          style={{ height: JOURNEY_HEIGHT }}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {width ? (
            <>
              <Svg width={width} height={56} style={{ position: 'absolute' }}>
                <Path
                  d={road}
                  fill="none"
                  stroke={colors.subtle}
                  strokeOpacity={0.6}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeDasharray="1 7"
                />
              </Svg>
              {/* 지나온 길: 같은 길을 실선으로 그려 두고 핀이 있는 곳까지만 보여줍니다 */}
              <Animated.View style={[{ position: 'absolute', height: 56, overflow: 'hidden' }, walked]}>
                <Svg width={width} height={56}>
                  <Path d={road} fill="none" stroke={colors.brand} strokeWidth={3} strokeLinecap="round" />
                </Svg>
              </Animated.View>
              <Svg width={width} height={56} style={{ position: 'absolute' }}>
                {STOPS.map((stop) => (
                  <Circle
                    key={stop.label}
                    cx={pointX(stop.at, width)}
                    cy={pointY(stop.at)}
                    r={4.5}
                    fill={stop.at <= at ? colors.brand : colors.bg}
                    stroke={stop.at <= at ? colors.brand : colors.subtle}
                    strokeWidth={2}
                  />
                ))}
              </Svg>
              <Animated.View style={[{ position: 'absolute' }, pin]}>
                <Svg width={PIN.width} height={PIN.height} viewBox="68 36 184 230">
                  <Path d={PIN_PATH} fill={colors.brand} />
                  <Path d={PIN_HEART_PATH} fill="#fffaf3" />
                </Svg>
              </Animated.View>
              {STOPS.map((stop) => (
                <View
                  key={stop.label}
                  className="absolute w-14 items-center"
                  style={{ top: 54, left: Math.max(pointX(stop.at, width) - 28, -8) }}>
                  <Text className={`text-xs ${stop.at <= at ? 'font-semibold text-fg' : 'text-muted'}`}>
                    {stop.label}
                  </Text>
                </View>
              ))}
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}
