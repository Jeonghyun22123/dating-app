import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { CARD } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Illustration } from '@/components/ui/illustration';
import { ErrorText, LoadingScreen, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { IconButton } from '@/components/ui/top-bar';
import { PIN_HEART_PATH, PIN_PATH } from '@/features/brand/paths';
import {
  decideIntroduction,
  type Introduction,
  openIntroduction,
  refreshIntroductions,
  useIntroductions,
} from '@/features/matchmaker/introductions';
import { useMyProfile } from '@/features/profile/api';
import { PURPOSES } from '@/features/profile/constants';
import { ProfileView } from '@/features/profile/profile-view';
import { SafetySheet } from '@/features/safety/safety-sheet';
import { AnalyticsEvent, track } from '@/lib/analytics';
import { useAuthStore } from '@/stores/auth-store';
import { useThemeColors } from '@/theme/theme-view';

/** 주선자가 소개한 한 사람. 이유를 먼저 읽고, 프로필을 보고, 만나볼지 정합니다. */
export default function IntroductionScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const userId = useAuthStore((s) => s.session?.user.id);
  const introductions = useIntroductions(userId);
  const items = introductions.data?.items ?? [];
  const found = id ? items.find((item) => item.id === id) : items[0];
  // 답한 뒤 목록에서 빠져도 이 화면은 그대로 두었다가 돌아갑니다.
  const [shown, setShown] = useState<Introduction | null>(null);
  if (found && found !== shown) setShown(found);
  const item = found ?? shown;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!userId || introductions.isPending) return <LoadingScreen />;
  if (!item) {
    return (
      <Screen
        title={introductions.isError ? '소개를 불러오지 못했어요' : '더 이상 볼 수 없는 소개예요'}
        subtitle={
          introductions.isError
            ? '인터넷 연결을 확인해 주세요.'
            : '소개는 3일 동안 볼 수 있어요. 새로운 소개가 오면 홈에 알려 드릴게요.'
        }
        onBack={back}>
        {introductions.isError ? (
          <Button
            title="다시 시도"
            variant="secondary"
            onPress={() => introductions.refetch()}
            loading={introductions.isFetching}
          />
        ) : null}
      </Screen>
    );
  }
  return <IntroductionCard key={item.id} userId={userId} item={item} back={back} />;
}

function IntroductionCard({ userId, item, back }: { userId: string; item: Introduction; back: () => void }) {
  const router = useRouter();
  const colors = useThemeColors();
  const { data: me } = useMyProfile();
  const [saving, setSaving] = useState<'yes' | 'no' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [openedMatch, setOpenedMatch] = useState<string | null>(null);
  const { person } = item;
  const purpose = PURPOSES.find((option) => option.value === person.purpose)?.label;

  useEffect(() => {
    openIntroduction(item.id);
    track(AnalyticsEvent.IntroductionOpened);
  }, [item.id]);

  async function decide(accept: boolean) {
    setError(null);
    setSaving(accept ? 'yes' : 'no');
    try {
      const matchId = await decideIntroduction(userId, item.id, accept);
      track(AnalyticsEvent.IntroductionDecided, { accepted: accept });
      if (matchId) {
        track(AnalyticsEvent.IntroductionMatched);
        setOpenedMatch(matchId);
      } else if (!accept) back();
    } catch {
      setError('답을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
      refreshIntroductions(userId);
    } finally {
      setSaving(null);
    }
  }

  return (
    <Screen
      title={`${person.nickname}님을 소개할게요`}
      onBack={back}
      barRight={
        <IconButton
          icon="ellipsis-horizontal"
          label="신고 또는 차단"
          color={colors.muted}
          onPress={() => setSafetyOpen(true)}
        />
      }
      footer={
        item.match_id ? (
          <Button title="대화 열기" onPress={() => router.replace(`/chat/${item.match_id}`)} />
        ) : item.accepted ? (
          <View className="gap-1 py-1">
            <Text className="text-center text-base font-semibold text-fg">답을 기다리는 중이에요</Text>
            <Text className="text-center text-sm leading-5 text-muted">
              서로 만나보고 싶으면 대화가 열려요. 소개는 3일이 지나면 사라져요.
            </Text>
          </View>
        ) : (
          <>
            <ErrorText>{error}</ErrorText>
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Button
                  title="넘길게요"
                  variant="secondary"
                  loading={saving === 'no'}
                  disabled={saving !== null}
                  onPress={() => decide(false)}
                />
              </View>
              <View className="flex-[1.5]">
                <Button
                  title="만나볼래요"
                  loading={saving === 'yes'}
                  disabled={saving !== null}
                  onPress={() => decide(true)}
                />
              </View>
            </View>
            <Text className="text-center text-sm text-muted">넘겨도 상대에게 알리지 않아요.</Text>
          </>
        )
      }>
      <View testID="matchmaker-note" className={`gap-5 p-5 ${CARD}`}>
        <View className="gap-3">
          <Text className="text-sm text-muted">잘 맞는 이유</Text>
          {item.reasons.map((reason) => (
            <View key={reason} className="flex-row gap-2.5">
              <Svg width={14} height={18} viewBox="68 36 184 230" style={{ marginTop: 5 }}>
                <Path d={PIN_PATH} fill={colors.brand} />
                <Path d={PIN_HEART_PATH} fill="#fffaf3" />
              </Svg>
              <Text className="flex-1 text-lg font-semibold leading-7 text-fg">{reason}</Text>
            </View>
          ))}
        </View>
        {item.my_points?.length ? (
          <View className="gap-1.5">
            <Text className="text-sm text-muted">내가 쓴 글 중 {person.nickname}님이 찾던 점</Text>
            <Text className="text-base font-semibold leading-6 text-fg">{item.my_points.join(', ')}</Text>
            <Text className="text-sm leading-5 text-muted">상대에게는 보이지 않아요.</Text>
          </View>
        ) : null}
        <View className="gap-1.5">
          <Text className="text-sm text-muted">다른 점</Text>
          <Text className="text-base leading-6 text-fg">{item.difference}</Text>
        </View>
        <View className="gap-1.5">
          <Text className="text-sm text-muted">첫 대화는 이렇게 시작해 보세요</Text>
          <Text className="text-base leading-6 text-fg">{item.question}</Text>
        </View>
      </View>

      <ProfileView
        photos={person.photoUrls.map((url) => ({ key: url, url }))}
        nickname={person.nickname}
        age={person.age}
        mbti={person.mbti}
        badge={
          person.trust_level === 'high'
            ? 'high'
            : person.verification_status === 'approved'
              ? 'verified'
              : null
        }
        subtitle={[
          [person.neighborhood_name, `약 ${person.distance_km}km`].filter(Boolean).join(', '),
          purpose,
        ]
          .filter(Boolean)
          .join('\n')}
        bio={person.bio}
        hobbies={person.hobbies}
        sharedHobbies={me?.hobbies}
      />

      <SafetySheet
        visible={safetyOpen}
        onClose={() => setSafetyOpen(false)}
        myId={userId}
        target={person}
        onRemoved={() => {
          refreshIntroductions(userId);
          back();
        }}
      />

      <Dialog
        visible={!!openedMatch}
        onClose={() => {
          setOpenedMatch(null);
          back();
        }}
        art={<Illustration name="couple" />}
        title="서로 만나보고 싶어 해요"
        celebrate>
        <Text className="text-center text-base leading-6 text-muted">
          {person.nickname}님과 대화가 열렸어요. 이렇게 시작해 보세요.
        </Text>
        <Text className="text-center text-base font-semibold leading-6 text-fg">{item.question}</Text>
        <Button
          title="대화 시작하기"
          onPress={() => {
            const matchId = openedMatch;
            setOpenedMatch(null);
            router.replace(`/chat/${matchId}`);
          }}
        />
        <Button
          title="나중에"
          variant="ghost"
          onPress={() => {
            setOpenedMatch(null);
            back();
          }}
        />
      </Dialog>
    </Screen>
  );
}
