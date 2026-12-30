import { Pressable, View } from 'react-native';

import { SectionTitle } from '@/components/ui/section-title';
import { SelectCard } from '@/components/ui/select-card';
import { Text } from '@/components/ui/text';

/** MBTI 4가지 축. 각 축에서 하나씩 고르면 유형(예: ENFP)이 됩니다. */
const AXES: [string, string, string, string][] = [
  ['E', '외향', 'I', '내향'],
  ['S', '감각', 'N', '직관'],
  ['T', '사고', 'F', '감정'],
  ['J', '판단', 'P', '인식'],
];

/** 고른 글자 4칸 (아직 안 고른 칸은 null) */
export type MbtiDraft = (string | null)[];

export const toMbtiDraft = (mbti: string | null | undefined): MbtiDraft =>
  mbti && /^[EI][SN][TF][JP]$/.test(mbti) ? mbti.split('') : [null, null, null, null];

/** 4칸을 다 고르면 유형 문자열, 하나도 안 고르면 null, 일부만 고르면 undefined(미완성) */
export function mbtiFromDraft(draft: MbtiDraft): string | null | undefined {
  if (draft.every((letter) => letter === null)) return null;
  if (draft.some((letter) => letter === null)) return undefined;
  return draft.join('');
}

/** MBTI 고르기 (선택 사항). 축마다 두 글자 중 하나를 고르고, "선택 안 함"으로 비울 수 있습니다. */
export function MbtiPicker({
  value,
  onChange,
  bare,
}: {
  value: MbtiDraft;
  onChange: (next: MbtiDraft) => void;
  /** 화면 제목과 "선택 안 함" 버튼이 이미 있을 때 고르는 칸만 보여줍니다 */
  bare?: boolean;
}) {
  const result = mbtiFromDraft(value);
  return (
    <View className="gap-2">
      {bare ? null : (
        <View className="flex-row items-center justify-between">
          <SectionTitle>MBTI (선택)</SectionTitle>
          <Text
            accessibilityLabel={`MBTI ${result ?? '없음'}`}
            className="text-base font-bold text-brand-600">
            {result ?? (result === null ? '선택 안 함' : value.map((l) => l ?? '·').join(''))}
          </Text>
        </View>
      )}
      {AXES.map(([a, aLabel, b, bLabel], index) => (
        <View key={a} className="flex-row gap-2">
          {[
            [a, aLabel],
            [b, bLabel],
          ].map(([letter, label]) => (
            <SelectCard
              key={letter}
              label={letter}
              detail={label}
              accessibilityLabel={`${letter} ${label}`}
              align="center"
              fill
              selected={value[index] === letter}
              onPress={() => onChange(value.map((current, i) => (i === index ? letter : current)))}
            />
          ))}
        </View>
      ))}
      {result !== null && !bare ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onChange([null, null, null, null])}
          className="-mr-3 -mt-1 h-11 justify-center self-end px-3">
          <Text className="text-sm text-muted underline">선택 안 함</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
