import { type ReactNode, useEffect, useState } from 'react';
import { type DimensionValue, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { CARD } from '@/components/ui/card';

/**
 * 불러오는 동안 내용이 들어올 자리를 미리 보여주는 틀.
 * 천천히 옅어졌다 돌아오며, 기기에서 "동작 줄이기"를 켜면 움직이지 않습니다 (reanimated 기본 동작).
 */
function Loading({ children, fill }: { children: ReactNode; fill?: boolean }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.45, { duration: 800 }), -1, true);
    return () => cancelAnimation(opacity);
  }, [opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      testID="skeleton"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="불러오는 중"
      aria-busy
      style={[fill ? { flex: 1 } : null, pulse]}>
      {children}
    </Animated.View>
  );
}

/** 글자 한 줄 자리 */
function Line({ width, height = 14 }: { width: DimensionValue; height?: number }) {
  return <View style={{ width, height }} className="rounded-full bg-line" />;
}

function Circle({ size }: { size: number }) {
  return <View style={{ width: size, height: size }} className="rounded-full bg-line" />;
}

function PersonLines() {
  return (
    <View className="flex-1 gap-2.5">
      <Line width="40%" />
      <Line width="75%" height={12} />
    </View>
  );
}

const times = (count: number) => Array.from({ length: count }, (_, i) => i);

/** 채팅 목록 */
export function ChatListSkeleton() {
  return (
    <Loading>
      <View className="gap-2">
        {times(4).map((i) => (
          <View key={i} className={`flex-row items-center gap-3 p-3 ${CARD}`}>
            <Circle size={56} />
            <PersonLines />
          </View>
        ))}
      </View>
    </Loading>
  );
}

/** 사람 + 버튼 두 개짜리 카드 목록 (받은 관심, 받은 시그널) */
export function PersonCardsSkeleton() {
  return (
    <Loading>
      <View className="gap-6">
        {times(3).map((i) => (
          <View key={i} className={`gap-3 p-4 ${CARD}`}>
            <View className="flex-row items-center gap-3">
              <Circle size={52} />
              <PersonLines />
            </View>
            <View className="flex-row gap-2">
              <View className="h-14 flex-1 rounded-2xl bg-line" />
              <View className="h-14 flex-[2] rounded-2xl bg-line" />
            </View>
          </View>
        ))}
      </View>
    </Loading>
  );
}

/** 프로필 (내 프로필, 상대 프로필) */
export function ProfileSkeleton() {
  return (
    <Loading>
      <View className="gap-6">
        <View className="flex-row items-center gap-5">
          <Circle size={104} />
          <View className="flex-1 gap-3">
            <Line width="70%" height={24} />
            <Line width="50%" />
          </View>
        </View>
        <View className="gap-3">
          <Line width="100%" />
          <Line width="90%" />
          <Line width="55%" />
        </View>
        <View className="flex-row gap-1.5">
          {times(4).map((i) => (
            <View key={i} className="h-7 w-14 rounded-full bg-line" />
          ))}
        </View>
        <View className="flex-row gap-1">
          {times(3).map((i) => (
            <View key={i} className="aspect-square flex-1 rounded-xl bg-line" />
          ))}
        </View>
      </View>
    </Loading>
  );
}

/** 둘러보기 카드 한 장 */
export function DeckSkeleton() {
  return (
    <Loading fill>
      <View className="flex-1 justify-end gap-4 rounded-3xl border border-line bg-card p-4">
        <Line width="45%" height={30} />
        <Line width="65%" />
        <Line width="90%" />
        <View className="flex-row gap-2">
          <View className="h-14 flex-1 rounded-2xl bg-line" />
          <View className="h-14 w-14 rounded-2xl bg-line" />
          <View className="h-14 flex-[1.5] rounded-2xl bg-line" />
        </View>
      </View>
    </Loading>
  );
}

/** 이보다 빨리 불러오면 채팅방 틀을 아예 보여주지 않습니다 (ms) */
const MESSAGES_DELAY = 400;

/**
 * 채팅방 말풍선. 실제 대화처럼 맨 아래에서부터 채우고, 상대 말풍선은 사진·이름 자리를 둡니다.
 * 대화마다 말풍선 수와 길이가 달라 틀과 똑같을 수 없으므로, 오래 걸릴 때만 보여줍니다.
 */
export function MessagesSkeleton() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), MESSAGES_DELAY);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return <View className="flex-1" />;

  const mine = (width: DimensionValue) => (
    <View style={{ width }} className="mb-3 h-11 self-end rounded-2xl bg-line" />
  );
  const theirs = (width: DimensionValue) => (
    <View className="mb-3 flex-row gap-2">
      <Circle size={36} />
      <View className="flex-1 gap-1">
        <View className="h-5 justify-center">
          <Line width={40} height={10} />
        </View>
        <View style={{ width }} className="h-11 rounded-2xl bg-line" />
      </View>
    </View>
  );
  return (
    <Loading fill>
      <View className="flex-1 justify-end overflow-hidden px-4 py-3">
        {theirs('55%')}
        {mine('45%')}
        {theirs('70%')}
        {mine('35%')}
        {theirs('60%')}
      </View>
    </Loading>
  );
}

/** 카드 안의 목록 몇 줄 (신뢰 점수, 알림 설정, 동네 목록) */
export function RowsSkeleton({ rows }: { rows: number }) {
  return (
    <Loading>
      <View className="gap-5 py-2">
        {times(rows).map((i) => (
          <View key={i} className="flex-row items-center justify-between">
            <Line width={i % 2 ? '45%' : '60%'} height={16} />
            <Line width={36} height={16} />
          </View>
        ))}
      </View>
    </Loading>
  );
}

/** 하트 화면 */
export function WalletSkeleton() {
  return (
    <Loading>
      <View className="gap-6">
        <View className={`items-center gap-3 p-4 ${CARD}`}>
          <Line width={96} height={36} />
          <Line width={72} />
        </View>
        <View className={`gap-3 p-4 ${CARD}`}>
          <Line width="40%" height={18} />
          <Line width="100%" />
          <Line width="70%" />
          <View className="h-14 rounded-2xl bg-line" />
        </View>
      </View>
    </Loading>
  );
}
