import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { LIMITS } from '@/features/profile/constants';
import { HobbyPicker } from '@/features/profile/hobby-picker';
import { useOnboardingStore } from '@/stores/onboarding-store';

import type { QuestionProps } from './index';

/** 여러 개를 고르는 질문이라 자동으로 넘기지 않고, 고른 개수를 버튼에 보여줍니다. */
export function HobbiesQuestion({ step, journey }: QuestionProps) {
  const { hobbies, answer, advance } = useOnboardingStore();
  return (
    <Screen
      journey={journey}
      title="무엇을 좋아하세요?"
      subtitle={`1개 이상, ${LIMITS.hobbiesMax}개까지 고를 수 있어요.`}
      footer={
        <Button
          title={hobbies.length ? `${hobbies.length}개 골랐어요, 다음` : '취미를 골라 주세요'}
          disabled={hobbies.length === 0}
          onPress={() => advance(step)}
        />
      }>
      <HobbyPicker
        bare
        value={hobbies}
        onToggle={(tag) =>
          answer({
            hobbies: hobbies.includes(tag) ? hobbies.filter((item) => item !== tag) : [...hobbies, tag],
          })
        }
      />
    </Screen>
  );
}
