import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { ErrorText, Screen } from '@/components/ui/screen';
import { SelectCard } from '@/components/ui/select-card';
import { Text } from '@/components/ui/text';
import { parseBirthDate, validateIdentity } from '@/features/identity/adult-verification';
import { selfDeclaredIdentity } from '@/features/identity/identity-provider';
import {
  defaultPreferences,
  formatAgeRange,
  GENDER_CHOICES,
  type GenderChoice,
} from '@/features/preferences/api';
import { createProfile, refreshMyProfile } from '@/features/profile/api';
import { mbtiFromDraft } from '@/features/profile/mbti-picker';
import { AnalyticsEvent, track } from '@/lib/analytics';
import { useOnboardingStore } from '@/stores/onboarding-store';

import type { QuestionProps } from './index';

/** 내 소개의 마지막 질문. 고르면 지금까지의 답으로 프로필을 만듭니다. */
export function PrefGenderQuestion({ userId, journey }: QuestionProps) {
  const { prefGender, birth, saving, setSaving, answer } = useOnboardingStore();
  const [revisited] = useState(prefGender !== null);
  const [error, setError] = useState<string | null>(null);
  const defaults = defaultPreferences(parseBirthDate(birth) ?? '2000-01-01');

  async function save(choice: GenderChoice) {
    if (saving) return;
    answer({ prefGender: choice });
    const { gender, nickname, purpose, hobbies, mbti } = useOnboardingStore.getState();
    const identity = validateIdentity(gender, birth);
    if (!identity.ok) return setError(identity.message);
    if (!purpose) return setError('만남 목적을 선택해 주세요.');

    setError(null);
    setSaving(true);
    try {
      await createProfile(
        userId,
        selfDeclaredIdentity(identity.identity),
        // 자기소개는 가입을 가볍게 하려고 여기서 묻지 않고, 가입 후 내 프로필에서 권합니다.
        { nickname, purpose, hobbies, bio: '', mbti: mbtiFromDraft(mbti) ?? null },
        { ...defaults, gender: choice },
      ).catch((e: { code?: string }) => {
        // 저장은 됐는데 응답만 못 받고 다시 시도한 경우: 이미 만들어진 프로필로 이어갑니다.
        if (e.code !== '23505') throw e;
      });
      track(AnalyticsEvent.ProfileCompleted, { purpose, hobby_count: hobbies.length });
      // 프로필이 생기면 onboarding.tsx 가 동네 단계로 넘기고 기기에 저장한 답변을 지웁니다.
      await refreshMyProfile(userId);
    } catch (e) {
      const message = (e as { message?: string }).message ?? '';
      setError(
        message.includes('19세')
          ? '만 19세 이상만 가입할 수 있습니다.'
          : '프로필을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      journey={journey}
      title="누구를 만나고 싶으세요?"
      footer={
        saving || error || revisited ? (
          <>
            <ErrorText>{error}</ErrorText>
            <Button
              title={error ? '다시 시도' : '다음'}
              loading={saving}
              disabled={!prefGender}
              onPress={() => prefGender && save(prefGender)}
            />
          </>
        ) : null
      }>
      <View className="gap-3">
        {GENDER_CHOICES.map((choice) => (
          <SelectCard
            key={choice.value}
            label={choice.label}
            accessibilityLabel={`만나고 싶은 성별 ${choice.label}`}
            large
            selected={prefGender === choice.value}
            onPress={() => save(choice.value)}
          />
        ))}
      </View>
      <Text className="text-sm leading-5 text-muted">
        나이는 {formatAgeRange(defaults.ageMin, defaults.ageMax)}, 거리는 {defaults.distanceKm}km 이내로 맞춰
        둘게요. 설정에서 언제든 바꿀 수 있어요.
      </Text>
    </Screen>
  );
}
