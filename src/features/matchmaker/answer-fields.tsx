import { useState } from 'react';
import { View } from 'react-native';

import { SelectCard } from '@/components/ui/select-card';
import { TextField } from '@/components/ui/text-field';
import type { InterviewAnswer, InterviewQuestion } from '@/features/matchmaker/api';

const CUSTOM_MAX = 200;

/** 질문 하나의 답을 고르고 쓰는 동안의 상태 (가입 인터뷰, 오늘의 질문, 답변 수정이 함께 씁니다) */
export function useAnswerForm(question: InterviewQuestion, saved?: InterviewAnswer | null) {
  const [choices, setChoices] = useState<string[]>(saved?.choices ?? []);
  const [custom, setCustom] = useState(saved?.custom_text ?? '');
  const [error, setError] = useState<string | null>(null);

  function toggle(option: string) {
    setError(null);
    if (choices.includes(option)) return setChoices(choices.filter((item) => item !== option));
    if (question.max_choices === 1) return setChoices([option]);
    if (choices.length >= question.max_choices) {
      return setError(`${question.max_choices}개까지 고를 수 있어요. 고른 것을 다시 누르면 빠져요.`);
    }
    setChoices([...choices, option]);
  }

  function write(value: string) {
    setError(null);
    setCustom(value);
  }

  const empty = choices.length === 0 && !custom.trim();
  return { choices, custom, toggle, write, empty, error, setError };
}

/** 질문 아래 안내 문장 */
export function answerGuide(question: InterviewQuestion, isPublic: boolean) {
  const count =
    question.max_choices > 1 ? `${question.max_choices}개까지 고를 수 있어요.` : '하나만 골라 주세요.';
  return isPublic
    ? `${count} 딱 맞는 게 없으면 직접 써도 돼요.`
    : `${count} 이 답변은 나만 볼 수 있고, 공개로 바꾸기 전에는 AI에도 보내지 않아요.`;
}

export function AnswerFields({
  question,
  form,
}: {
  question: InterviewQuestion;
  form: ReturnType<typeof useAnswerForm>;
}) {
  return (
    <>
      <View className="gap-2.5">
        {question.options.map((option) => (
          <SelectCard
            key={option}
            label={option}
            multiple={question.max_choices > 1}
            selected={form.choices.includes(option)}
            onPress={() => form.toggle(option)}
          />
        ))}
      </View>
      <TextField
        label="직접 쓰기"
        value={form.custom}
        onChangeText={form.write}
        placeholder={question.placeholder ?? undefined}
        maxLength={CUSTOM_MAX}
        multiline
        style={{ minHeight: 88 }}
        hint="건강, 종교, 연락처처럼 민감한 내용은 쓰지 않는 게 좋아요."
      />
    </>
  );
}
