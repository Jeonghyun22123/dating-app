import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { LIMITS } from '@/features/profile/constants';
import { useOnboardingStore } from '@/stores/onboarding-store';

import type { QuestionProps } from './index';

export function NicknameQuestion({ step, journey }: QuestionProps) {
  const { nickname, answer, advance } = useOnboardingStore();
  const [firstVisit] = useState(!nickname);
  const [error, setError] = useState<string | null>(null);

  function handleNext() {
    const name = nickname.trim();
    if (name.length < LIMITS.nicknameMin || name.length > LIMITS.nicknameMax) {
      return setError(`닉네임은 ${LIMITS.nicknameMin}~${LIMITS.nicknameMax}자로 입력해 주세요.`);
    }
    answer({ nickname: name });
    advance(step);
  }

  return (
    <Screen
      journey={journey}
      title="어떻게 불러 드릴까요?"
      subtitle="다른 사람에게 보이는 이름이에요. 나중에 바꿀 수 있어요."
      footer={<Button title="다음" onPress={handleNext} />}>
      <TextField
        autoFocus={firstVisit}
        accessibilityLabel="닉네임"
        value={nickname}
        onChangeText={(value) => {
          setError(null);
          answer({ nickname: value });
        }}
        placeholder="닉네임 2~20자"
        maxLength={LIMITS.nicknameMax}
        returnKeyType="next"
        // 글자 수 안내가 떠도 키보드를 닫지 않아 바로 고칠 수 있게 합니다.
        blurOnSubmit={false}
        onSubmitEditing={handleNext}
        error={error}
      />
    </Screen>
  );
}
