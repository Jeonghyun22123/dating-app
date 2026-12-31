import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ErrorText, type JourneyFrame, Screen } from '@/components/ui/screen';
import { AnswerFields, answerGuide, useAnswerForm } from '@/features/matchmaker/answer-fields';
import { answerOf, type Interview, type InterviewQuestion, saveAnswer } from '@/features/matchmaker/api';
import { AnalyticsEvent, track } from '@/lib/analytics';

/** 인터뷰 질문 한 개. "다음"을 누를 때마다 서버에 저장되어 나중에 이어서 할 수 있습니다. */
export function InterviewStep({
  userId,
  interview,
  question,
  journey,
  onDone,
}: {
  userId: string;
  interview: Interview;
  question: InterviewQuestion;
  journey: JourneyFrame;
  onDone: () => void;
}) {
  const form = useAnswerForm(question, answerOf(interview, question.id));
  const [saving, setSaving] = useState<'next' | 'skip' | null>(null);

  useEffect(() => {
    track(AnalyticsEvent.InterviewQuestionViewed, { question: question.id });
  }, [question.id]);

  async function save(skip: boolean) {
    form.setError(null);
    setSaving(skip ? 'skip' : 'next');
    try {
      await saveAnswer(userId, question.id, skip ? 'skip' : { choices: form.choices, custom: form.custom });
      track(AnalyticsEvent.InterviewQuestionAnswered, { question: question.id, skipped: skip });
      onDone();
    } catch {
      form.setError('답을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      setSaving(null);
    }
  }

  return (
    <Screen
      journey={journey}
      title={question.question}
      subtitle={answerGuide(question, question.default_public)}
      footer={
        <>
          <ErrorText>{form.error}</ErrorText>
          <Button
            title="다음"
            loading={saving === 'next'}
            disabled={form.empty || saving !== null}
            onPress={() => save(false)}
          />
          <Button
            title="이 질문 건너뛰기"
            variant="ghost"
            loading={saving === 'skip'}
            disabled={saving !== null}
            onPress={() => save(true)}
          />
        </>
      }>
      <AnswerFields question={question} form={form} />
    </Screen>
  );
}
