import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ErrorText, type JourneyFrame, Screen } from '@/components/ui/screen';
import { AiNotice } from '@/features/matchmaker/ai-notice';
import { type Interview, setAiConsent } from '@/features/matchmaker/api';
import { AnalyticsEvent, track } from '@/lib/analytics';

/** 인터뷰를 시작하기 전에 AI 사용 동의를 받습니다. 동의하지 않으면 질문 없이 직접 소개를 씁니다. */
export function AiNoticeStep({
  userId,
  interview,
  journey,
  onDone,
}: {
  userId: string;
  interview: Interview;
  journey: JourneyFrame;
  onDone: () => void;
}) {
  const [saving, setSaving] = useState<'yes' | 'no' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(agreed: boolean) {
    setError(null);
    setSaving(agreed ? 'yes' : 'no');
    try {
      await setAiConsent(userId, interview.notice_version, agreed);
      track(AnalyticsEvent.AiConsentAnswered, { agreed, from: 'signup' });
      onDone();
    } catch {
      setError('저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      setSaving(null);
    }
  }

  return (
    <Screen
      journey={journey}
      title="AI 주선자가 소개를 써 드릴까요?"
      subtitle="질문 3개에 답하면 소개 글 초안을 만들어 드려요. 확인하고 저장하기 전에는 아무에게도 보이지 않아요."
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <Button
            title="동의하고 질문 받기"
            loading={saving === 'yes'}
            disabled={saving !== null}
            onPress={() => choose(true)}
          />
          <Button
            title="AI 없이 직접 쓰기"
            variant="secondary"
            loading={saving === 'no'}
            disabled={saving !== null}
            onPress={() => choose(false)}
          />
        </>
      }>
      <AiNotice />
    </Screen>
  );
}
