import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  makeMutable,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Illustration } from '@/components/ui/illustration';
import { DeckSkeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { refreshDiscover, swipeProfile, useDiscover, type DiscoverProfile } from '@/features/discover/api';
import { DeckCard, type DeckAction } from '@/features/discover/deck-card';
import { useTodayQuestion } from '@/features/matchmaker/api';
import { HomeBar } from '@/features/matchmaker/introduction-bar';
import { useIntroductions } from '@/features/matchmaker/introductions';
import { photoSource } from '@/features/photos/api';
import { useMyProfile } from '@/features/profile/api';
import {
  formatRemaining,
  quotaKey,
  refreshWallet,
  useSwipeQuota,
  type SwipeQuota,
} from '@/features/wallet/api';
import { queryClient } from '@/lib/query-client';
import { PURPOSES } from '@/features/profile/constants';
import { SafetySheet } from '@/features/safety/safety-sheet';
import { SignalComposeSheet } from '@/features/signals/compose-sheet';
import { AnalyticsEvent, track } from '@/lib/analytics';
import { useThemeColors } from '@/theme/theme-view';
import { markAppReady, useMarkAppReady } from '@/features/splash/store';

const MAX_HOBBIES = 5;
/** 뒤 카드가 맨 위로 올라온 뒤 완전히 선명해지기까지 걸리는 시간 (ms) */
const REVEAL_MS = 900;
/**
 * 가려진 카드의 사진 흐림 정도. 두 단계로 겹쳐 두고 차례로 걷어내서,
 * 흐린 사진이 "딱" 사라지는 대신 초점이 서서히 맞는 것처럼 보이게 합니다.
 *   진한 흐림: 얼굴은 물론 옷·배경도 알아보기 어려운 수준 (가려진 동안 보이는 모습)
 *   옅은 흐림: 공개되는 도중에만 잠깐 보이는 중간 단계
 */
const BLUR_HEAVY = 60;
const BLUR_LIGHT = 14;
/** 카드 전체를 덮는 층의 공통 위치 */
const COVER = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' } as const;
/** 사진 위 글자가 밝은 배경에서도 읽히도록 옅은 그림자를 줍니다. */
const shadow = {
  textShadowColor: 'rgba(0,0,0,0.45)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 4,
};

type CardProps = {
  profile: DiscoverProfile;
  myHobbies: string[];
  onOpenSafety: () => void;
  /** 카드 왼쪽 위에 보여줄 안내 (예: "오늘 12번 남음"). 맨 위 카드에만 */
  status?: string | null;
  onPass: () => void;
  onLike: () => void;
  /** 시그널 작성 창 열기 */
  onSignal: () => void;
  /** 남은 시그널 횟수 (버튼에 표시) */
  signalCredits: number;
  disabled?: boolean;
  /**
   * false 면 가려진 상태: 사진은 윤곽만 보이게 흐려지고 이름·소개 등 정보는 숨깁니다.
   * 앞 카드를 완전히 넘겨 이 카드가 맨 위가 된 뒤에야 true 가 되어 선명해집니다.
   */
  revealed: boolean;
};

/**
 * 화면을 꽉 채우는 프로필 카드. 사진이 배경이고 모든 정보와 버튼이 사진 위에 올라갑니다.
 * (세로 스크롤 없음 — 소개글은 3줄, 취미는 5개까지만 보여줍니다)
 */
function ProfileCard({
  profile,
  myHobbies,
  onOpenSafety,
  onPass,
  onLike,
  onSignal,
  signalCredits,
  disabled,
  revealed,
  status,
}: CardProps) {
  const colors = useThemeColors();
  const [photoIndex, setPhotoIndex] = useState(0);
  const photos = profile.photoUrls;
  const index = Math.min(photoIndex, Math.max(photos.length - 1, 0));
  const purpose = PURPOSES.find((item) => item.value === profile.purpose)?.label;
  // 나와 겹치는 취미를 앞에 보여줍니다.
  const hobbies = [...profile.hobbies].sort(
    (a, b) => Number(myHobbies.includes(b)) - Number(myHobbies.includes(a)),
  );
  const hidden = hobbies.length - MAX_HOBBIES;

  // 0 = 가려짐, 1 = 공개. 처음부터 맨 위인 카드는 애니메이션 없이 바로 공개 상태로 시작합니다.
  const reveal = useSharedValue(revealed ? 1 : 0);
  // 사진이 없는 카드는 바로 준비 완료입니다.
  useMarkAppReady(revealed && photos.length === 0);
  useEffect(() => {
    reveal.value = withTiming(revealed ? 1 : 0, {
      duration: REVEAL_MS,
      easing: Easing.inOut(Easing.quad),
    });
  }, [revealed, reveal]);
  // 공개 순서: 진한 흐림이 먼저 걷히고 → 옅은 흐림이 걷히며 초점이 맞고 → 그 사이 정보가 떠오릅니다.
  const heavyStyle = useAnimatedStyle(() => ({
    opacity: interpolate(reveal.value, [0, 0.6], [1, 0], 'clamp'),
  }));
  const lightStyle = useAnimatedStyle(() => ({
    opacity: interpolate(reveal.value, [0.3, 1], [1, 0], 'clamp'),
  }));
  const infoStyle = useAnimatedStyle(() => ({
    opacity: interpolate(reveal.value, [0.35, 1], [0, 1], 'clamp'),
  }));

  return (
    <View className="flex-1 overflow-hidden rounded-3xl bg-brand-100">
      {/* 배경 사진. 사진이 마우스·터치를 직접 받으면 웹 브라우저가 "이미지 끌어다 놓기"로
          가로채서 카드 밀기가 안 되므로 pointerEvents 를 끕니다. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
        {photos.length > 0 ? (
          <Image
            source={photoSource(photos[index])}
            style={{ flex: 1 }}
            contentFit="cover"
            transition={150}
            // 맨 위 카드의 첫 사진이 다 받아지면 앱 표지를 걷습니다 (실패해도 걷음).
            onLoad={revealed ? markAppReady : undefined}
            onError={revealed ? markAppReady : undefined}
          />
        ) : (
          <Animated.View
            style={[
              {
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingBottom: 160,
              },
              infoStyle,
            ]}>
            <Text className="text-9xl font-bold text-brand-300">{profile.nickname.slice(0, 1)}</Text>
          </Animated.View>
        )}
      </View>

      {/* 가림막: 같은 사진을 흐리게 한 것 두 장(옅은 것 위에 진한 것)을 선명한 사진 위에 덮어 둡니다.
          흐린 사진은 가장자리가 비치지 않도록 조금 키워서 그립니다. */}
      {photos.length > 0 ? (
        <Animated.View pointerEvents="none" style={[COVER, lightStyle]}>
          <Image
            source={photoSource(photos[0])}
            blurRadius={BLUR_LIGHT}
            style={{ flex: 1, transform: [{ scale: 1.1 }] }}
            contentFit="cover"
          />
        </Animated.View>
      ) : null}
      <Animated.View pointerEvents="none" testID="card-cover" style={[COVER, heavyStyle]}>
        {photos.length > 0 ? (
          <Image
            source={photoSource(photos[0])}
            blurRadius={BLUR_HEAVY}
            style={{ flex: 1, transform: [{ scale: 1.3 }] }}
            contentFit="cover"
          />
        ) : null}
        <View className="absolute inset-0 bg-black/25" />
      </Animated.View>

      {/* 사진 좌우를 눌러 이전/다음 사진으로 이동 */}
      {photos.length > 1 ? (
        <View className="absolute inset-0 flex-row">
          <Pressable
            accessibilityLabel="이전 사진"
            className="flex-1"
            onPress={() => setPhotoIndex(Math.max(index - 1, 0))}
          />
          <Pressable
            accessibilityLabel="다음 사진"
            className="flex-1"
            onPress={() => setPhotoIndex(Math.min(index + 1, photos.length - 1))}
          />
        </View>
      ) : null}

      {/* 여기부터의 정보(위쪽 조작부, 아래쪽 프로필)는 가려진 동안 보이지 않습니다. */}
      <Animated.View
        pointerEvents="box-none"
        testID="card-info"
        style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, infoStyle]}>
        {/* 위쪽: 사진 위치 표시, 거리 범위, 신고·차단 */}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 110,
          }}
        />
        <View pointerEvents="box-none" className="absolute left-0 right-0 top-0 gap-3 p-3">
          {photos.length > 1 ? (
            <View pointerEvents="none" className="flex-row gap-1">
              {photos.map((url, i) => (
                <View
                  key={url}
                  className={`h-1 flex-1 rounded-full ${i === index ? 'bg-white' : 'bg-white/40'}`}
                />
              ))}
            </View>
          ) : null}
          <View pointerEvents="box-none" className="flex-row items-center justify-between">
            {status ? (
              <View pointerEvents="none" className="rounded-full bg-black/35 px-3 py-1.5">
                <Text className="text-sm font-semibold text-white">{status}</Text>
              </View>
            ) : (
              <View />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="신고 또는 차단"
              onPress={onOpenSafety}
              // 보이는 원은 36, 누르는 영역은 44 입니다.
              className="-m-1 h-11 w-11 items-center justify-center">
              <View className="h-9 w-9 items-center justify-center rounded-full bg-black/35">
                <Ionicons name="ellipsis-horizontal" size={18} color="#ffffff" />
              </View>
            </Pressable>
          </View>
        </View>

        {/* 아래쪽: 프로필 정보와 버튼 */}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.88)']}
          locations={[0, 0.45, 1]}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: '62%',
          }}
        />
        <View pointerEvents="box-none" className="absolute bottom-0 left-0 right-0 gap-2.5 p-4">
          <View pointerEvents="none" className="gap-2.5">
            {profile.signal_message ? (
              <View className="gap-1 rounded-2xl bg-brand-500 px-4 py-3">
                <View className="flex-row items-center gap-1.5">
                  <Ionicons name="paper-plane" size={14} color="#ffffff" />
                  <Text className="text-xs font-bold text-white">{profile.nickname}님이 보낸 시그널</Text>
                </View>
                <Text numberOfLines={3} className="text-base leading-6 text-white">
                  {profile.signal_message}
                </Text>
              </View>
            ) : null}

            <View className="flex-row flex-wrap items-center gap-2">
              <Text style={shadow} className="min-w-0 shrink text-3xl font-bold text-white">
                {profile.nickname}, {profile.age}
              </Text>
              {profile.mbti ? (
                <View testID="mbti" className="rounded-full border border-white/70 px-2.5 py-0.5">
                  <Text className="text-sm font-bold tracking-wider text-white">{profile.mbti}</Text>
                </View>
              ) : null}
              {profile.trust_level === 'high' ? (
                <View className="flex-row items-center gap-1 rounded-full bg-leaf-500 px-2.5 py-1">
                  <Ionicons name="shield-checkmark" size={14} color="#ffffff" />
                  <Text className="text-xs font-semibold text-white">신뢰 높음</Text>
                </View>
              ) : profile.verification_status === 'approved' ? (
                <View className="flex-row items-center gap-1 rounded-full bg-leaf-50 px-2.5 py-1">
                  <Ionicons name="checkmark-circle" size={14} color={colors.leafText} />
                  <Text className="text-xs font-semibold text-leaf-600">본인 인증</Text>
                </View>
              ) : null}
            </View>

            <Text style={shadow} className="text-base text-white">
              {profile.neighborhood_name} · 약 {profile.distance_km}km · {purpose}
            </Text>

            {profile.bio ? (
              <Text style={shadow} numberOfLines={3} className="text-base leading-6 text-white/95">
                {/* 세 줄만 보이는 자리라 줄바꿈을 빈칸으로 이어 더 많이 보여줍니다 */}
                {profile.bio.replace(/\s*\n\s*/g, ' ')}
              </Text>
            ) : null}

            <View className="flex-row flex-wrap gap-1.5">
              {hobbies.slice(0, MAX_HOBBIES).map((hobby) => {
                const shared = myHobbies.includes(hobby);
                return (
                  <View
                    key={hobby}
                    className={`rounded-full px-3 py-1 ${shared ? 'bg-leaf-500' : 'bg-white/25'}`}>
                    <Text className={`text-sm text-white ${shared ? 'font-semibold' : ''}`}>{hobby}</Text>
                  </View>
                );
              })}
              {hidden > 0 ? (
                <View className="rounded-full bg-white/25 px-3 py-1">
                  <Text className="text-sm text-white">+{hidden}</Text>
                </View>
              ) : null}
            </View>
          </View>

          <View className="mt-1 flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="다음에"
              disabled={disabled}
              onPress={onPass}
              className={`h-14 flex-1 flex-row items-center justify-center gap-1.5 rounded-2xl bg-white/95 active:bg-white/80 ${disabled ? 'opacity-50' : ''}`}>
              <Ionicons name="close" size={20} color={colors.ink} />
              <Text className="text-base font-semibold text-ink">다음에</Text>
            </Pressable>
            {/* 시그널: 메시지를 붙여 바로 대화를 신청합니다. 나에게 시그널을 보낸 사람에게는 필요 없어 숨깁니다. */}
            {profile.signal_message ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`시그널 보내기, 남은 횟수 ${signalCredits}회`}
                disabled={disabled}
                onPress={onSignal}
                className={`h-14 w-14 items-center justify-center rounded-2xl bg-white/95 active:bg-white/80 ${disabled ? 'opacity-50' : ''}`}>
                <Ionicons name="paper-plane" size={22} color={colors.brand} />
                <View className="absolute -right-1.5 -top-1.5 h-5 min-w-5 items-center justify-center rounded-full border border-white bg-brand-500 px-1">
                  <Text className="text-xs font-bold text-white">{signalCredits}</Text>
                </View>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="관심 있어요"
              disabled={disabled}
              onPress={onLike}
              className={`h-14 flex-[1.5] flex-row items-center justify-center gap-1.5 rounded-2xl bg-brand-500 active:bg-brand-press ${disabled ? 'opacity-50' : ''}`}>
              <Ionicons name="heart" size={20} color="#ffffff" />
              <Text numberOfLines={1} className="text-base font-semibold text-white">
                관심 있어요
              </Text>
            </Pressable>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

/** 카드 왼쪽 위 안내: 남은 횟수, 스포트라이트 사용 중 */
function statusText(quota: SwipeQuota | undefined, spotlightUntil: string | null): string | null {
  const parts: string[] = [];
  if (spotlightUntil && new Date(spotlightUntil).getTime() > Date.now()) {
    parts.push(`스포트라이트 ${formatRemaining(spotlightUntil)}`);
  }
  if (quota && !quota.unlimited && quota.remaining !== null) parts.push(`오늘 ${quota.remaining}번 남음`);
  return parts.length ? parts.join(' · ') : null;
}

/** 무료 회원이 오늘의 둘러보기 횟수를 다 썼을 때 */
function OutOfSwipes({ resetsAt, onShowLikes }: { resetsAt: string | null; onShowLikes: () => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-5 px-6">
      <Illustration name="map" width={260} />
      <Text className="text-center text-xl font-bold text-fg">오늘의 둘러보기를{'\n'}모두 사용했어요</Text>
      <Text className="text-center text-base leading-6 text-muted">
        {resetsAt
          ? `${formatRemaining(resetsAt)} 뒤(밤 12시)에 다시 채워져요. `
          : '밤 12시에 다시 채워져요. '}
        그동안 나에게 온 관심과 시그널을 확인해 보세요.
      </Text>
      <View className="w-full gap-3">
        <Button title="받은 관심·시그널 보기" onPress={onShowLikes} />
      </View>
      <Text className="text-center text-sm leading-5 text-subtle">
        프리미엄 회원은 횟수 제한 없이 둘러볼 수 있어요 (준비 중).
      </Text>
    </View>
  );
}

/**
 * 이미 결정한(넘긴) 프로필 기록.
 *   'pending' = 서버에 저장하는 중, 숫자 = 저장이 끝난 시각(ms)
 * 추천 목록이 이 시각보다 "나중에" 요청된 것이면 서버가 이미 빼고 준 것이라 기록이 필요 없고,
 * 그보다 먼저 요청된 목록에는 아직 들어 있을 수 있어서 화면에서 가려 줍니다.
 */
type Handled = Record<string, 'pending' | number>;

export default function DiscoverScreen() {
  const router = useRouter();
  const { data: me } = useMyProfile();
  const discover = useDiscover();
  const quota = useSwipeQuota();
  // 이 탭으로 돌아올 때마다 남은 횟수를 새로 받아옵니다 (관리자가 기준을 바꾼 경우, 자정이 지난 경우 등).
  const { refetch: refetchQuota } = quota;
  const userId = me?.id;
  const { refetch: refetchToday } = useTodayQuestion(userId);
  const { refetch: refetchIntroductions } = useIntroductions(userId);
  useFocusEffect(
    useCallback(() => {
      refetchQuota();
      if (userId) {
        refetchToday();
        refetchIntroductions();
      }
    }, [refetchQuota, refetchToday, refetchIntroductions, userId]),
  );
  // 앱을 켜 둔 채 나갔다 저녁에 돌아와도 8시 소개가 보이게 합니다.
  useEffect(() => {
    if (!userId) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refetchIntroductions();
    });
    return () => subscription.remove();
  }, [refetchIntroductions, userId]);
  // 무료 회원이 오늘 횟수를 다 쓰면 카드 대신 안내 화면을 보여줍니다.
  const outOfSwipes = !!quota.data && !quota.data.unlimited && (quota.data.remaining ?? 0) <= 0;
  const [handled, setHandled] = useState<Handled>({});
  const [error, setError] = useState<string | null>(null);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [signalOpen, setSignalOpen] = useState(false);
  // 맨 위 카드를 버튼처럼 날려 보내는 함수 (시그널 전송 후 사용)
  const dismissTop = useRef<((action: DeckAction) => void) | null>(null);
  // 시그널로 이미 서버에 기록된 상대 (카드가 날아간 뒤 '관심'을 한 번 더 저장하지 않기 위함)
  const signaled = useRef(new Set<string>());
  const [matched, setMatched] = useState<{
    matchId: string;
    nickname: string;
  } | null>(null);

  // 카드마다 가로 위치 값을 하나씩 만들어 보관합니다 (뒤 카드가 앞 카드의 움직임을 따라가는 데 사용).
  const positions = useRef(new Map<string, SharedValue<number>>());
  function positionOf(id: string) {
    let value = positions.current.get(id);
    if (!value) {
      value = makeMutable(0);
      positions.current.set(id, value);
    }
    return value;
  }

  const startedAt = discover.data?.startedAt ?? 0;
  const deck = (discover.data?.profiles ?? []).filter((profile) => {
    const state = handled[profile.id];
    return state === undefined || (state !== 'pending' && state < startedAt);
  });
  const current = deck[0];
  const next = deck[1];
  const myHobbies = me?.hobbies ?? [];

  /**
   * 카드가 날아간 직후 호출됩니다. 화면에서는 바로 다음 카드로 넘어가고, 저장은 뒤에서 합니다.
   * 저장에 실패하면 안내를 띄우고 그 카드를 다시 보여줍니다.
   */
  async function handleDecide(profile: DiscoverProfile, action: DeckAction) {
    setError(null);
    if (signaled.current.has(profile.id)) {
      // 시그널은 보낼 때 이미 저장되었으므로 화면에서만 치웁니다.
      setHandled((state) => ({ ...state, [profile.id]: Date.now() }));
      if (deck.length - 1 <= 2) refreshDiscover();
      return;
    }
    setHandled((state) => ({ ...state, [profile.id]: 'pending' }));
    const remaining = deck.length - 1;
    // 남은 횟수는 저장 후 서버 값으로만 바꿉니다. 나에게 먼저 관심을 보낸 사람은 횟수에서 빠지는데
    // 앱은 그 여부를 모르므로, 미리 줄이면 숫자가 줄었다가 되돌아옵니다.
    try {
      const matchId = await swipeProfile(profile.id, action);
      track(action === 'like' ? AnalyticsEvent.SwipeLike : AnalyticsEvent.SwipePass);
      setHandled((state) => ({ ...state, [profile.id]: Date.now() }));
      if (matchId) {
        track(AnalyticsEvent.MatchCreated);
        setMatched({ matchId, nickname: profile.nickname });
      }
      // 남은 카드가 적으면 새로 받아옵니다 (저장이 끝난 뒤라서 방금 넘긴 사람은 빠져서 옵니다).
      if (remaining <= 2) refreshDiscover();
      if (userId) queryClient.invalidateQueries({ queryKey: quotaKey(userId) });
    } catch (e) {
      positionOf(profile.id).value = 0;
      setHandled(({ [profile.id]: _failed, ...rest }) => rest);
      if ((e as { code?: string }).code === 'P0003') {
        // 오늘 횟수를 다 썼습니다 → 안내 화면으로 바뀝니다.
        if (userId) refreshWallet(userId);
      } else {
        if (userId) queryClient.invalidateQueries({ queryKey: quotaKey(userId) });
        setError('처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    }
  }

  /** 차단 등으로 더 볼 수 없게 된 프로필을 화면에서 뺍니다. */
  function hide(profileId: string) {
    setHandled((state) => ({ ...state, [profileId]: Date.now() }));
  }

  const noop = () => {};
  // 카드 대신 안내 화면(횟수 소진, 추천 없음, 오류)이 보이면 그때 표지를 걷습니다.
  useMarkAppReady(outOfSwipes || (!current && !discover.isPending));

  return (
    // 위쪽 안전 영역만 띄웁니다. 아래는 탭 바가 차지합니다.
    <SafeAreaView edges={['top']} className="flex-1 items-center bg-bg">
      <View className="w-full max-w-md flex-1 px-2 pb-2 pt-1">
        {outOfSwipes ? (
          <OutOfSwipes resetsAt={quota.data?.resets_at ?? null} onShowLikes={() => router.push('/matches')} />
        ) : current ? (
          // 카드 두 장(맨 위 + 바로 다음)을 겹쳐 그립니다. key 가 프로필 id 라서, 맨 위 카드가 빠지면
          // 뒤에 있던 카드가 새로 만들어지지 않고 그대로 맨 위 카드가 됩니다 (깜빡임 없음).
          <View className="flex-1">
            {[current, next].map((profile) => {
              if (!profile) return null;
              const isTop = profile.id === current.id;
              return (
                <DeckCard
                  key={profile.id}
                  x={positionOf(profile.id)}
                  frontX={isTop ? undefined : positionOf(current.id)}
                  onDecide={(action) => handleDecide(profile, action)}>
                  {(decide) => {
                    if (isTop) dismissTop.current = decide;
                    return (
                      <ProfileCard
                        profile={profile}
                        myHobbies={myHobbies}
                        onOpenSafety={isTop ? () => setSafetyOpen(true) : noop}
                        onPass={() => decide('pass')}
                        onLike={() => decide('like')}
                        onSignal={isTop ? () => setSignalOpen(true) : noop}
                        signalCredits={me?.signal_credits ?? 0}
                        status={isTop ? statusText(quota.data, me?.spotlight_until ?? null) : null}
                        revealed={isTop}
                      />
                    );
                  }}
                </DeckCard>
              );
            })}
          </View>
        ) : discover.isPending ? (
          <DeckSkeleton />
        ) : (
          <View className="flex-1 items-center justify-center gap-5 px-6">
            {discover.isError ? (
              <>
                <Text className="text-center text-base text-muted">추천을 불러오지 못했어요.</Text>
                <View className="w-full">
                  <Button title="다시 시도" variant="secondary" onPress={() => discover.refetch()} />
                </View>
              </>
            ) : (
              <>
                <Illustration name="map" width={260} />
                <Text className="text-center text-xl font-bold text-fg">
                  조건에 맞는 새로운 사람을{'\n'}모두 봤어요
                </Text>
                <Text className="text-center text-base leading-6 text-muted">
                  만남 조건의 거리나 나이 범위를 넓히거나, 잠시 후 다시 확인해 보세요.
                </Text>
                <View className="w-full gap-3">
                  <Button title="만남 조건 변경" onPress={() => router.push('/preferences')} />
                  <Button
                    title="새로고침"
                    variant="secondary"
                    onPress={() => discover.refetch()}
                    loading={discover.isRefetching}
                  />
                </View>
              </>
            )}
          </View>
        )}

        {me && !discover.isPending ? <HomeBar userId={me.id} /> : null}

        {error ? (
          <View pointerEvents="none" className="absolute left-4 right-4 top-16 items-center">
            <View className="rounded-full border border-danger bg-card px-4 py-2">
              <Text className="text-sm font-semibold text-danger">{error}</Text>
            </View>
          </View>
        ) : null}
      </View>

      {me && current ? (
        <SafetySheet
          visible={safetyOpen}
          onClose={() => setSafetyOpen(false)}
          myId={me.id}
          target={current}
          onRemoved={() => hide(current.id)}
        />
      ) : null}

      {me && current ? (
        <SignalComposeSheet
          visible={signalOpen}
          onClose={() => setSignalOpen(false)}
          myId={me.id}
          target={current}
          credits={me.signal_credits}
          onSent={({ matchId }) => {
            setSignalOpen(false);
            track(AnalyticsEvent.SignalSent);
            signaled.current.add(current.id);
            if (matchId) {
              track(AnalyticsEvent.MatchCreated);
              setMatched({ matchId, nickname: current.nickname });
            }
            // 보낸 뒤에는 카드가 '관심'과 같은 방향으로 날아갑니다.
            dismissTop.current?.('like');
          }}
        />
      ) : null}

      <Dialog
        visible={!!matched}
        onClose={() => setMatched(null)}
        art={<Illustration name="couple" />}
        title="서로 관심을 보였어요"
        celebrate>
        <Text className="text-center text-base leading-6 text-muted">
          {matched?.nickname}님과 연결되었어요. 먼저 인사를 건네보세요.
        </Text>
        <Button
          title="대화 시작하기"
          onPress={() => {
            const matchId = matched?.matchId;
            setMatched(null);
            if (matchId) router.push(`/chat/${matchId}`);
          }}
        />
        <Button title="계속 둘러보기" variant="ghost" onPress={() => setMatched(null)} />
      </Dialog>
    </SafeAreaView>
  );
}
