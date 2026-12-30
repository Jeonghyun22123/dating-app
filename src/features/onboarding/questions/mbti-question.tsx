import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { mbtiFromDraft, MbtiPicker, toMbtiDraft } from '@/features/profile/mbti-picker';
import { useOnboardingStore } from '@/stores/onboarding-store';

import type { QuestionProps } from './index';
import { useAutoAdvance } from './use-auto-advance';

export function MbtiQuestion({ step, journey }: QuestionProps) {
  const { mbti, answer, advance } = useOnboardingStore();
  // 이미 다 고른 뒤 돌아왔다면 여러 글자를 고칠 수 있으므로 자동으로 넘기지 않습니다.
  const [revisited] = useState(!!mbtiFromDraft(mbti));
  const next = useAutoAdvance(step);
  return (
    <Screen
      journey={journey}
      title="MBTI를 알려주세요"
      subtitle="몰라도 괜찮아요. 나중에 프로필에서 넣을 수 있어요."
      footer={
        <>
          {revisited && mbtiFromDraft(mbti) ? <Button title="다음" onPress={() => advance(step)} /> : null}
          <Button
            title="선택 안 함"
            variant={revisited ? 'ghost' : 'secondary'}
            onPress={() => {
              answer({ mbti: toMbtiDraft(null) });
              advance(step);
            }}
          />
        </>
      }>
      <MbtiPicker
        bare
        value={mbti}
        onChange={(draft) => {
          answer({ mbti: draft });
          if (!revisited && mbtiFromDraft(draft)) next();
        }}
      />
    </Screen>
  );
}
