import { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LoadingScreen } from '@/components/ui/screen';
import { JOURNEY_HEIGHT, JourneyPath, STOPS } from '@/features/onboarding/journey-path';
import { type QuestionId, QUESTIONS } from '@/features/onboarding/questions';
import { StepTransition } from '@/features/onboarding/step-transition';
import { DoneStep } from '@/features/onboarding/steps/done-step';
import { LocationStep } from '@/features/onboarding/steps/location-step';
import { PhotosStep } from '@/features/onboarding/steps/photos-step';
import { SelfieStep } from '@/features/onboarding/steps/selfie-step';
import { useMyPhotos } from '@/features/photos/api';
import { useMyProfile } from '@/features/profile/api';
import { useAuthStore } from '@/stores/auth-store';
import { useOnboardingStore } from '@/stores/onboarding-store';

type StepId = QuestionId | 'location' | 'photos' | 'selfie' | 'done';

const ORDER: StepId[] = [...QUESTIONS.map((q) => q.id), 'location', 'photos', 'selfie', 'done'];
/** 답해야 하는 단계 수 (완료 화면 제외) */
const TOTAL = ORDER.length - 1;

/** 지도 길에서 핀이 있을 위치 (0~1). 내 소개 질문들은 출발지와 동네 사이를 고르게 나눕니다. */
function positionOf(id: StepId) {
  const [, town, photo] = STOPS;
  if (id === 'location') return town.at;
  if (id === 'photos') return photo.at;
  if (id === 'selfie') return (photo.at + 1) / 2;
  if (id === 'done') return 1;
  return (ORDER.indexOf(id) / QUESTIONS.length) * town.at;
}

/** 단계마다 건네는 한마디. 실제로 남은 양과 맞아야 하므로 순서를 바꾸면 함께 고칩니다. */
function noteOf(id: StepId, nickname: string) {
  const notes: Record<StepId, string> = {
    gender: '1~2분이면 충분해요',
    birth: '한 번에 하나씩만 물어볼게요',
    nickname: '좋아요, 이제 이름을 정해요',
    purpose: `좋은 이름이에요, ${nickname}님`,
    hobbies: '잘하고 있어요',
    mbti: '벌써 절반 왔어요',
    prefGender: '내 소개는 이 질문이 마지막이에요',
    location: '소개는 끝났어요. 이제 동네를 알려 주세요',
    photos: '거의 다 왔어요. 사진과 셀카만 남았어요',
    selfie: '마지막이에요. 셀카 한 장이면 끝나요',
    done: '지도를 다 따라왔어요',
  };
  return notes[id];
}

/**
 * 가입 후 첫 설정. 위쪽 지도 길은 그대로 두고 아래 질문만 바뀝니다.
 *   내 소개(질문 7개) → 동네 → 사진 → 셀카 → 완료
 * 프로필이 만들어지기 전의 답은 기기에, 그 뒤 단계는 서버에 저장되므로
 * 중간에 앱을 껐다 켜도 하던 단계부터 이어집니다.
 */
export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const draft = useOnboardingStore();
  const { begin, reset, goTo, hydrated } = draft;
  const { data: profile } = useMyProfile();
  const photos = useMyPhotos(profile ? userId : undefined);
  const [photosConfirmed, setPhotosConfirmed] = useState(false);

  const hasProfile = !!profile;
  useEffect(() => {
    if (!hydrated || !userId) return;
    // 프로필이 생기면 기기에 남겨 둔 답변(생년월일 등)은 더 필요 없으므로 지웁니다.
    if (hasProfile) reset();
    else begin(userId);
  }, [hydrated, userId, hasProfile, begin, reset]);

  const step = Math.min(draft.step, QUESTIONS.length - 1);
  const ready = profile
    ? !profile.neighborhood_name || !photos.isPending
    : hydrated && draft.userId === userId;

  function currentStep(): StepId {
    if (!profile) return QUESTIONS[step].id;
    if (!profile.neighborhood_name) return 'location';
    if (profile.selfie_submitted_at) {
      return hasPhoto ? 'done' : 'photos';
    }
    // 사진 단계는 "다음"을 눌러야 넘어갑니다.
    return hasPhoto && photosConfirmed ? 'selfie' : 'photos';
  }
  const hasPhoto = (photos.data ?? []).some((photo) => photo.moderation_status !== 'rejected');
  const id = currentStep();

  // 프로필을 저장한 뒤에는 앞의 질문으로 돌아가지 않습니다 (설정에서 바꿀 수 있음).
  const canGoBack = profile ? id === 'selfie' : step > 0 && !draft.saving;
  function goBack() {
    if (profile) setPhotosConfirmed(false);
    else goTo(step - 1);
  }

  // 안드로이드의 뒤로 가기 버튼도 앱을 닫지 않고 이전 질문으로 보냅니다.
  useEffect(() => {
    if (!canGoBack) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  });

  if (!userId || !ready) return <LoadingScreen />;

  const nickname = profile?.nickname ?? draft.nickname.trim();

  function render(shown: StepId) {
    const journey = { note: noteOf(shown, nickname), headerHeight: insets.top + JOURNEY_HEIGHT };
    if (shown === 'location') return <LocationStep userId={userId!} journey={journey} />;
    if (shown === 'photos') {
      return <PhotosStep userId={userId!} journey={journey} onDone={() => setPhotosConfirmed(true)} />;
    }
    if (shown === 'selfie') return <SelfieStep userId={userId!} journey={journey} />;
    if (shown === 'done') return profile ? <DoneStep profile={profile} journey={journey} /> : null;
    const index = QUESTIONS.findIndex((q) => q.id === shown);
    const { Component } = QUESTIONS[index];
    return <Component userId={userId!} step={index} journey={journey} />;
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 overflow-hidden bg-bg">
      <JourneyPath
        at={positionOf(id)}
        current={Math.min(ORDER.indexOf(id) + 1, TOTAL)}
        total={TOTAL}
        onBack={canGoBack ? goBack : undefined}
      />
      <View className="flex-1">
        <StepTransition id={id} order={ORDER} render={render} />
      </View>
    </SafeAreaView>
  );
}
