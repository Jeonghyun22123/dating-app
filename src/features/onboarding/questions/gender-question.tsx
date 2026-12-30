import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { SelectCard } from '@/components/ui/select-card';
import { signOut } from '@/lib/auth';
import { useOnboardingStore } from '@/stores/onboarding-store';
import type { Gender } from '@/types/db';

import type { QuestionProps } from './index';
import { useAutoAdvance } from './use-auto-advance';

const GENDERS: { value: Gender; label: string }[] = [
  { value: 'female', label: '여성' },
  { value: 'male', label: '남성' },
];

export function GenderQuestion({ step, journey }: QuestionProps) {
  const { gender, answer, advance } = useOnboardingStore();
  const [revisited] = useState(gender !== null);
  const next = useAutoAdvance(step);
  return (
    <Screen
      journey={journey}
      title="성별을 알려주세요"
      subtitle="가입 후에는 바꿀 수 없어요."
      footer={
        <>
          {revisited ? <Button title="다음" onPress={() => advance(step)} /> : null}
          <Button title="로그아웃" variant="ghost" onPress={signOut} />
        </>
      }>
      <View className="flex-row gap-3">
        {GENDERS.map((item) => (
          <SelectCard
            key={item.value}
            label={item.label}
            align="center"
            fill
            large
            selected={gender === item.value}
            onPress={() => {
              answer({ gender: item.value });
              next();
            }}
          />
        ))}
      </View>
    </Screen>
  );
}
