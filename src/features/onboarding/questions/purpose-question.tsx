import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { SelectCard } from '@/components/ui/select-card';
import { PURPOSES } from '@/features/profile/constants';
import { useOnboardingStore } from '@/stores/onboarding-store';

import type { QuestionProps } from './index';
import { useAutoAdvance } from './use-auto-advance';

export function PurposeQuestion({ step, journey }: QuestionProps) {
  const { purpose, answer, advance } = useOnboardingStore();
  const [revisited] = useState(purpose !== null);
  const next = useAutoAdvance(step);
  return (
    <Screen
      journey={journey}
      title="어떤 만남을 찾고 있나요?"
      footer={revisited ? <Button title="다음" onPress={() => advance(step)} /> : null}>
      <View className="gap-3">
        {PURPOSES.map((item) => (
          <SelectCard
            key={item.value}
            label={item.label}
            description={item.description}
            large
            selected={purpose === item.value}
            onPress={() => {
              answer({ purpose: item.value });
              next();
            }}
          />
        ))}
      </View>
    </Screen>
  );
}
