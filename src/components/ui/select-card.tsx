import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';

type Props = {
  label: string;
  /** 라벨 아래 설명 (있으면 왼쪽 정렬) */
  description?: string;
  /** 라벨 옆 짧은 설명 (예: MBTI "E 외향") */
  detail?: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  /** 가로로 나란히 놓을 때 폭을 똑같이 나눕니다 */
  fill?: boolean;
  /** 글자 정렬. 나란히 놓는 짧은 항목은 center, 세로 목록은 left */
  align?: 'center' | 'left';
  /** 한 화면에 질문 하나만 있을 때 쓰는 큰 카드 */
  large?: boolean;
  /** 여러 개를 고를 수 있는 목록이면 true (화면 읽기 프로그램에 체크박스로 알려 줍니다) */
  multiple?: boolean;
};

/** 보기 중에서 고르는 카드 (성별, 만남 목적, MBTI, 신고 사유, 인터뷰 답변). 높이는 최소 48. */
export function SelectCard({
  label,
  description,
  detail,
  selected,
  onPress,
  accessibilityLabel,
  fill,
  align = 'left',
  large,
  multiple,
}: Props) {
  return (
    <Pressable
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className={`${large ? 'min-h-16 py-4' : 'min-h-12 py-2.5'} justify-center rounded-2xl border px-4 ${fill ? 'flex-1' : ''} ${align === 'center' ? 'items-center' : ''} ${selected ? 'border-brand-500 bg-brand-50' : 'border-line bg-card active:bg-field'}`}>
      <View className="flex-row items-center gap-1.5">
        <Text className={`text-base ${selected ? 'font-semibold text-brand-600' : 'text-fg'}`}>{label}</Text>
        {detail ? (
          <Text className={`text-sm ${selected ? 'text-brand-600' : 'text-muted'}`}>{detail}</Text>
        ) : null}
      </View>
      {description ? <Text className="text-sm text-muted">{description}</Text> : null}
    </Pressable>
  );
}
