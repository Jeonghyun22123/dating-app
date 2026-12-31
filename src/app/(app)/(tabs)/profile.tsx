import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { CARD } from '@/components/ui/card';
import { Screen, TAB_EDGES } from '@/components/ui/screen';
import { ProfileSkeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { TitleLine } from '@/components/ui/title-line';
import { IconButton } from '@/components/ui/top-bar';
import { calculateAge } from '@/features/identity/adult-verification';
import { useMyAnswers } from '@/features/matchmaker/api';
import { useMyPhotos } from '@/features/photos/api';
import { refreshMyProfile, useMyProfile } from '@/features/profile/api';
import { PURPOSES } from '@/features/profile/constants';
import { ProfileView } from '@/features/profile/profile-view';
import { TrustCard, useTrustBreakdown } from '@/features/trust/trust-card';
import { useWallet } from '@/features/wallet/api';
import { useThemeColors } from '@/theme/theme-view';

/**
 * 내 프로필 탭. 다른 사람이 내 프로필을 열었을 때와 같은 모습(인스타그램 스타일)으로 보여줍니다.
 * 사진을 누르면 화면 가득 크게 볼 수 있습니다.
 */
export default function MyProfileScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const myProfile = useMyProfile();
  const { data: profile } = myProfile;
  // 하트 잔액은 하트 화면과 같은 곳(지갑)에서 읽고, 이 탭으로 돌아올 때마다 새로 받아옵니다.
  // (관리자 지급, 스포트라이트·시그널 사용 등 다른 화면에서 바뀐 값이 바로 보이도록)
  const wallet = useWallet();
  const { refetch: refetchWallet } = wallet;
  const { data: allPhotos, refetch: refetchPhotos } = useMyPhotos(profile?.id);
  const userId = profile?.id;
  // 사진 검토 결과(승인·반려)도 서버에서 바뀌므로 함께 새로 받아옵니다.
  useFocusEffect(
    useCallback(() => {
      refetchWallet();
      if (userId) {
        refetchPhotos();
        refreshMyProfile(userId);
      }
    }, [refetchWallet, refetchPhotos, userId]),
  );
  const { data: answers } = useMyAnswers(profile?.id);
  const { data: trust } = useTrustBreakdown(profile?.id);

  if (!profile) {
    return (
      <Screen title="내 프로필" edges={TAB_EDGES}>
        {myProfile.isPending ? (
          <ProfileSkeleton />
        ) : (
          <View className="gap-4 py-16">
            <Text className="text-center text-base leading-6 text-muted">
              내 프로필을 불러오지 못했어요.{'\n'}인터넷 연결을 확인한 뒤 다시 시도해 주세요.
            </Text>
            <Button
              title="다시 시도"
              variant="secondary"
              onPress={() => myProfile.refetch()}
              loading={myProfile.isFetching}
            />
            <Button title="설정 열기" variant="ghost" onPress={() => router.push('/settings')} />
          </View>
        )}
      </Screen>
    );
  }

  // 다른 사람에게 보이는 사진만 미리 보여줍니다 (pending = 가입 때 올려 검수를 기다리는 사진).
  // 변경 요청 전이거나 검토 중인 새 사진, 반려된 사진은 뺍니다.
  const photos = (allPhotos ?? []).filter(
    (photo) => photo.url && ['approved', 'pending'].includes(photo.moderation_status),
  );
  const purpose = PURPOSES.find((item) => item.value === profile.purpose)?.label;
  const balance = wallet.data?.balance ?? profile.coin_balance;

  return (
    <Screen edges={TAB_EDGES}>
      <View className="flex-row items-center justify-between">
        <View className="gap-2">
          <Text className="text-3xl font-bold text-fg">내 프로필</Text>
          <TitleLine />
        </View>
        {/* 톱니 그림이 화면 오른쪽 여백(24)에 맞도록 누르는 영역만 바깥으로 넓힙니다 */}
        <View className="-mr-2">
          <IconButton
            icon="settings-outline"
            label="설정"
            size={26}
            onPress={() => router.push('/settings')}
          />
        </View>
      </View>

      <ProfileView
        photos={photos.map((photo) => ({
          key: photo.id,
          url: photo.url!,
          pending: photo.moderation_status === 'pending',
        }))}
        nickname={profile.nickname}
        age={calculateAge(profile.birth_date)}
        mbti={profile.mbti}
        badge={
          trust?.level === 'high'
            ? 'high'
            : profile.verification_status === 'approved'
              ? 'verified'
              : profile.verification_status
        }
        subtitle={`${profile.neighborhood_name}\n${purpose}`}
        bio={profile.bio}
        hobbies={profile.hobbies}
        action={{ label: '프로필 수정', icon: 'create-outline', onPress: () => router.push('/edit-profile') }}
        emptyText={photos.length === 0 ? '사진을 등록해 주세요' : '사진을 더 추가해 보세요'}
        onEmptyPress={() => router.push('/edit-photos')}
      />

      {!profile.bio?.trim() ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/edit-profile')}
          className={`flex-row items-center gap-3 px-4 py-4 active:bg-field ${CARD}`}>
          <Ionicons name="create-outline" size={22} color={colors.brand} />
          <View className="flex-1 gap-0.5">
            <Text className="text-base font-semibold text-fg">자기소개를 써 보세요</Text>
            <Text className="text-sm leading-5 text-muted">50자 이상 쓰면 신뢰 점수가 0.5점 올라가요</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
        </Pressable>
      ) : null}

      {profile.photo_review_status ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/edit-photos')}
          className={`flex-row items-center gap-3 px-4 py-4 active:bg-field ${CARD}`}>
          <Ionicons
            name={profile.photo_review_status === 'rejected' ? 'alert-circle' : 'time-outline'}
            size={22}
            color={profile.photo_review_status === 'rejected' ? colors.danger : colors.brand}
          />
          <Text className="flex-1 text-sm leading-5 text-fg">
            {profile.photo_review_status === 'rejected'
              ? '사진 변경 요청이 반려됐어요. 눌러서 사유를 확인하세요.'
              : '새 사진을 검토하고 있어요. 검토가 끝나면 프로필에 반영돼요.'}
          </Text>
        </Pressable>
      ) : null}

      {profile.verification_status === 'rejected' ? (
        <Button title="셀카 인증 다시 하기" onPress={() => router.push('/selfie')} />
      ) : null}

      <View className={`overflow-hidden ${CARD}`}>
        {/* DB 에 아직 기능이 없으면 null 이라 숨깁니다 */}
        {answers ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/matchmaker')}
            className="flex-row items-center gap-3 border-b border-line px-4 py-4 active:bg-field">
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.brand} />
            <Text className="flex-1 text-base font-semibold text-fg">내 주선자</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/wallet')}
          className="flex-row items-center gap-3 px-4 py-4 active:bg-field">
          <Ionicons name="heart" size={22} color={colors.brand} />
          <Text className="flex-1 text-base font-semibold text-fg">하트 {balance}개 · 스포트라이트</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
        </Pressable>
        {profile.role === 'admin' ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/admin')}
            className="flex-row items-center gap-3 border-t border-line px-4 py-4 active:bg-field">
            <Ionicons name="construct-outline" size={22} color={colors.muted} />
            <Text className="flex-1 text-base font-semibold text-fg">관리자 페이지</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
          </Pressable>
        ) : null}
      </View>

      <TrustCard userId={profile.id} />
    </Screen>
  );
}
