import { type ComponentRef, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { ErrorText, Screen } from '@/components/ui/screen';
import { parseBirthDate, validateIdentity } from '@/features/identity/adult-verification';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { useThemeColors } from '@/theme/theme-view';

import type { QuestionProps } from './index';

// min-w-0: 웹의 입력칸은 기본 폭이 넓어서, 없으면 월·일 칸이 화면 밖으로 밀려납니다.
const dateInput =
  'min-w-0 h-14 rounded-2xl border border-line bg-card px-4 text-center text-base text-fg focus:border-brand-500';

const digits = (value: string) => value.replace(/\D/g, '');

/**
 * 생년월일 (자기 신고). 가입 후 바꿀 수 없으므로 자동으로 넘기지 않고,
 * 버튼에 입력한 날짜를 그대로 보여주어 한 번 더 확인하게 합니다.
 */
export function BirthQuestion({ step, journey }: QuestionProps) {
  const colors = useThemeColors();
  const { gender, birth, answer, advance } = useOnboardingStore();
  const [firstVisit] = useState(!birth.year);
  const [error, setError] = useState<string | null>(null);
  const monthRef = useRef<ComponentRef<typeof TextInput>>(null);
  const dayRef = useRef<ComponentRef<typeof TextInput>>(null);

  const complete = parseBirthDate(birth) !== null;

  function change(part: Partial<typeof birth>) {
    setError(null);
    answer({ birth: { ...birth, ...part } });
  }

  function handleNext() {
    const result = validateIdentity(gender, birth);
    if (!result.ok) return setError(result.message);
    advance(step);
  }

  return (
    <Screen
      journey={journey}
      title="생년월일을 알려주세요"
      subtitle="다른 사람에게는 나이만 보여요. 가입 후에는 바꿀 수 없어요."
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <Button
            title={
              complete ? `${birth.year}년 ${Number(birth.month)}월 ${Number(birth.day)}일, 맞아요` : '다음'
            }
            onPress={handleNext}
          />
        </>
      }>
      <View className="flex-row gap-3">
        <TextInput
          autoFocus={firstVisit}
          accessibilityLabel="태어난 연도"
          className={`${dateInput} flex-[1.4]`}
          placeholder="YYYY"
          placeholderTextColor={colors.subtle}
          inputMode="numeric"
          maxLength={4}
          value={birth.year}
          onChangeText={(value) => {
            const year = digits(value);
            change({ year });
            if (year.length === 4) monthRef.current?.focus();
          }}
        />
        <TextInput
          ref={monthRef}
          accessibilityLabel="태어난 월"
          className={`${dateInput} flex-1`}
          placeholder="MM"
          placeholderTextColor={colors.subtle}
          inputMode="numeric"
          maxLength={2}
          value={birth.month}
          onChangeText={(value) => {
            const month = digits(value);
            change({ month });
            if (month.length === 2) dayRef.current?.focus();
          }}
        />
        <TextInput
          ref={dayRef}
          accessibilityLabel="태어난 일"
          className={`${dateInput} flex-1`}
          placeholder="DD"
          placeholderTextColor={colors.subtle}
          inputMode="numeric"
          maxLength={2}
          value={birth.day}
          onChangeText={(value) => change({ day: digits(value) })}
          onSubmitEditing={handleNext}
        />
      </View>
    </Screen>
  );
}
