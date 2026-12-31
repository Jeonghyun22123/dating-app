import { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { LoadingScreen, Screen } from '@/components/ui/screen';
import { answerOf, useInterview } from '@/features/matchmaker/api';
import { JOURNEY_HEIGHT, JourneyPath, STOPS } from '@/features/onboarding/journey-path';
import { type QuestionId, QUESTIONS } from '@/features/onboarding/questions';
import { StepTransition } from '@/features/onboarding/step-transition';
import { AiNoticeStep } from '@/features/onboarding/steps/ai-notice-step';
import { DoneStep } from '@/features/onboarding/steps/done-step';
import { InterviewStep } from '@/features/onboarding/steps/interview-step';
import { IntroStep } from '@/features/onboarding/steps/intro-step';
import { LocationStep } from '@/features/onboarding/steps/location-step';
import { PhotosStep } from '@/features/onboarding/steps/photos-step';
import { SelfieStep } from '@/features/onboarding/steps/selfie-step';
import { useMyPhotos } from '@/features/photos/api';
import { useMyProfile } from '@/features/profile/api';
import { useAuthStore } from '@/stores/auth-store';
import { useOnboardingStore } from '@/stores/onboarding-store';

/** AI 주선자 질문. 질문 목록은 서버에 있어서 'ask:질문id' 로 부릅니다 */
type AskId = `ask:${string}`;
type InterviewStepId = 'aiNotice' | AskId | 'intro';
type StepId = QuestionId | 'location' | InterviewStepId | 'photos' | 'selfie' | 'done';

/** 지도 길에서 핀이 있을 위치 (0~1). 앞의 질문들은 출발지와 동네 사이를, 인터뷰는 동네와 사진 사이를 고르게 나눕니다. */
function positionOf(id: StepId, interviewSteps: StepId[]) {
  const [, town, photo] = STOPS;
  if (id === 'location') return town.at;
  const at = interviewSteps.indexOf(id);
  if (at >= 0) return town.at + ((at + 1) / (interviewSteps.length + 1)) * (photo.at - town.at);
  if (id === 'photos') return photo.at;
  if (id === 'selfie') return (photo.at + 1) / 2;
  if (id === 'done') return 1;
  return (QUESTIONS.findIndex((q) => q.id === id) / QUESTIONS.length) * town.at;
}

/** 단계마다 건네는 한마디. 실제로 남은 양과 맞아야 하므로 순서를 바꾸면 함께 고칩니다. */
function noteOf(id: StepId, nickname: string) {
  if (id.startsWith('ask:')) return '편하게 답해 주세요. 정답은 없어요';
  const notes: Record<Exclude<StepId, AskId>, string> = {
    gender: '3분 정도면 충분해요',
    birth: '한 번에 하나씩만 물어볼게요',
    nickname: '좋아요, 이제 이름을 정해요',
    purpose: `좋은 이름이에요, ${nickname}님`,
    hobbies: '잘하고 있어요',
    mbti: '두 개만 더 답하면 기본 정보는 끝나요',
    prefGender: '기본 정보는 이 질문이 마지막이에요',
    location: '기본 정보는 끝났어요. 이제 동네를 알려 주세요',
    aiNotice: '벌써 절반을 넘었어요',
    intro: '소개를 정하면 사진과 셀카만 남아요',
    photos: '거의 다 왔어요. 사진과 셀카만 남았어요',
    selfie: '마지막이에요. 셀카 한 장이면 끝나요',
    done: '지도를 다 따라왔어요',
  };
  return notes[id as Exclude<StepId, AskId>];
}

/**
 * 가입 후 첫 설정. 위쪽 지도 길은 그대로 두고 아래 질문만 바뀝니다.
 *   기본 정보(질문 7개) → 동네 → AI 안내 → 인터뷰(질문 3개) → 소개 확인 → 사진 → 셀카 → 완료
 * AI 사용에 동의하지 않으면 인터뷰를 건너뛰고 직접 소개를 씁니다.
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
  const interviewQuery = useInterview(profile ? userId : undefined);
  const interview = interviewQuery.data;
  const [photosConfirmed, setPhotosConfirmed] = useState(false);
  /** 뒤로 가기로 다시 보는 인터뷰 단계. null 이면 서버에 저장된 상태로 정합니다 */
  const [revisit, setRevisit] = useState<InterviewStepId | null>(null);

  const hasProfile = !!profile;
  useEffect(() => {
    if (!hydrated || !userId) return;
    // 프로필이 생기면 기기에 남겨 둔 답변(생년월일 등)은 더 필요 없으므로 지웁니다.
    if (hasProfile) reset();
    else begin(userId);
  }, [hydrated, userId, hasProfile, begin, reset]);

  const step = Math.min(draft.step, QUESTIONS.length - 1);
  const ready = profile
    ? !profile.neighborhood_name || (!photos.isPending && !interviewQuery.isPending)
    : hydrated && draft.userId === userId;

  const interviewSteps: InterviewStepId[] = interview
    ? ['aiNotice', ...interview.questions.map((q): AskId => `ask:${q.id}`), 'intro']
    : [];
  const order: StepId[] = [
    ...QUESTIONS.map((q) => q.id),
    'location',
    ...interviewSteps,
    'photos',
    'selfie',
    'done',
  ];
  /** 답해야 하는 단계 수 (완료 화면 제외) */
  const total = order.length - 1;

  /** 인터뷰에서 아직 하지 않은 첫 단계. 다 했으면 null */
  function interviewStep(): InterviewStepId | null {
    if (!interview || interview.finished) return null;
    if (revisit) return revisit;
    if (interview.consent === null) return 'aiNotice';
    if (!interview.consent) return 'intro';
    const next = interview.questions.find((q) => !answerOf(interview, q.id));
    return next ? `ask:${next.id}` : 'intro';
  }

  function currentStep(): StepId {
    if (!profile) return QUESTIONS[step].id;
    if (!profile.neighborhood_name) return 'location';
    if (profile.selfie_submitted_at) {
      return hasPhoto ? 'done' : 'photos';
    }
    const asking = interviewStep();
    if (asking) return asking;
    // 사진 단계는 "다음"을 눌러야 넘어갑니다.
    return hasPhoto && photosConfirmed ? 'selfie' : 'photos';
  }
  const hasPhoto = (photos.data ?? []).some((photo) => photo.moderation_status !== 'rejected');
  const id = currentStep();

  // 프로필을 저장한 뒤에는 앞의 질문으로 돌아가지 않습니다 (설정에서 바꿀 수 있음).
  const interviewAt = interviewSteps.indexOf(id as InterviewStepId);
  const canGoBack = profile ? id === 'selfie' || interviewAt > 0 : step > 0 && !draft.saving;
  function goBack() {
    // 동의하지 않은 회원은 질문을 보지 않았으므로 바로 AI 안내로 돌아갑니다.
    if (interviewAt > 0) setRevisit(interview?.consent ? interviewSteps[interviewAt - 1] : 'aiNotice');
    else if (profile) setPhotosConfirmed(false);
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

  if (profile?.neighborhood_name && interviewQuery.isError) {
    return (
      <Screen
        title="이어서 불러오지 못했어요"
        subtitle="인터넷 연결을 확인한 뒤 다시 시도해 주세요. 지금까지 답한 내용은 저장되어 있어요.">
        <Button
          title="다시 시도"
          onPress={() => interviewQuery.refetch()}
          loading={interviewQuery.isFetching}
        />
      </Screen>
    );
  }

  const nickname = profile?.nickname ?? draft.nickname.trim();

  function render(shown: StepId) {
    const journey = { note: noteOf(shown, nickname), headerHeight: insets.top + JOURNEY_HEIGHT };
    if (shown === 'location') return <LocationStep userId={userId!} journey={journey} />;
    if (interview && shown === 'aiNotice') {
      return (
        <AiNoticeStep
          userId={userId!}
          interview={interview}
          journey={journey}
          onDone={() => setRevisit(null)}
        />
      );
    }
    if (interview && shown === 'intro') {
      return <IntroStep userId={userId!} interview={interview} journey={journey} />;
    }
    const question = interview?.questions.find((q) => shown === `ask:${q.id}`);
    if (interview && question) {
      return (
        <InterviewStep
          key={question.id}
          userId={userId!}
          interview={interview}
          question={question}
          journey={journey}
          onDone={() => setRevisit(interviewSteps[interviewSteps.indexOf(`ask:${question.id}`) + 1])}
        />
      );
    }
    if (shown === 'photos') {
      return <PhotosStep userId={userId!} journey={journey} onDone={() => setPhotosConfirmed(true)} />;
    }
    if (shown === 'selfie') return <SelfieStep userId={userId!} journey={journey} />;
    if (shown === 'done') return profile ? <DoneStep profile={profile} journey={journey} /> : null;
    const index = QUESTIONS.findIndex((q) => q.id === shown);
    if (index < 0) return null;
    const { Component } = QUESTIONS[index];
    return <Component userId={userId!} step={index} journey={journey} />;
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 overflow-hidden bg-bg">
      <JourneyPath
        at={positionOf(id, interviewSteps)}
        current={Math.min(order.indexOf(id) + 1, total)}
        total={total}
        onBack={canGoBack ? goBack : undefined}
      />
      <View className="flex-1">
        <StepTransition id={id} order={order} render={render} />
      </View>
    </SafeAreaView>
  );
}
