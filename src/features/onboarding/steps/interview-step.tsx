import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { ErrorText, type JourneyFrame, Screen } from '@/components/ui/screen';
import { SelectCard } from '@/components/ui/select-card';
import { TextField } from '@/components/ui/text-field';
import { answerOf, type Interview, type InterviewQuestion, saveAnswer } from '@/features/matchmaker/api';
import { AnalyticsEvent, track } from '@/lib/analytics';

const CUSTOM_MAX = 200;

function guide(question: InterviewQuestion) {
  const count =
    question.max_choices > 1 ? `${question.max_choices}개까지 고를 수 있어요.` : '하나만 골라 주세요.';
  return question.default_public
    ? `${count} 딱 맞는 게 없으면 직접 써도 돼요.`
    : `${count} 이 답변은 나만 볼 수 있고, 공개로 바꾸기 전에는 AI에도 보내지 않아요.`;
}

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
  const saved = answerOf(interview, question.id);
  const [choices, setChoices] = useState<string[]>(saved?.choices ?? []);
  const [custom, setCustom] = useState(saved?.custom_text ?? '');
  const [saving, setSaving] = useState<'next' | 'skip' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const empty = choices.length === 0 && !custom.trim();

  useEffect(() => {
    track(AnalyticsEvent.InterviewQuestionViewed, { question: question.id });
  }, [question.id]);

  function toggle(option: string) {
    setError(null);
    if (choices.includes(option)) return setChoices(choices.filter((item) => item !== option));
    if (question.max_choices === 1) return setChoices([option]);
    if (choices.length >= question.max_choices) {
      return setError(`${question.max_choices}개까지 고를 수 있어요. 고른 것을 다시 누르면 빠져요.`);
    }
    setChoices([...choices, option]);
  }

  async function save(skip: boolean) {
    setError(null);
    setSaving(skip ? 'skip' : 'next');
    try {
      await saveAnswer(userId, question.id, skip ? 'skip' : { choices, custom });
      track(AnalyticsEvent.InterviewQuestionAnswered, { question: question.id, skipped: skip });
      onDone();
    } catch {
      setError('답을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      setSaving(null);
    }
  }

  return (
    <Screen
      journey={journey}
      title={question.question}
      subtitle={guide(question)}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <Button
            title="다음"
            loading={saving === 'next'}
            disabled={empty || saving !== null}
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
      <View className="gap-2.5">
        {question.options.map((option) => (
          <SelectCard
            key={option}
            label={option}
            multiple={question.max_choices > 1}
            selected={choices.includes(option)}
            onPress={() => toggle(option)}
          />
        ))}
      </View>
      <TextField
        label="직접 쓰기"
        value={custom}
        onChangeText={(value) => {
          setError(null);
          setCustom(value);
        }}
        placeholder={question.placeholder ?? undefined}
        maxLength={CUSTOM_MAX}
        multiline
        style={{ minHeight: 88 }}
        hint="건강, 종교, 연락처처럼 민감한 내용은 쓰지 않는 게 좋아요."
      />
    </Screen>
  );
}
