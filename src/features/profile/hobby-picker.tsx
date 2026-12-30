import { View } from 'react-native';

import { Chip } from '@/components/ui/chip';
import { SectionTitle } from '@/components/ui/section-title';
import { Text } from '@/components/ui/text';

import { HOBBY_GROUPS, LIMITS } from './constants';

/** 취미 고르기. 종류별로 묶어 보여줍니다 (가입 화면과 프로필 수정이 함께 씁니다). */
export function HobbyPicker({
  value,
  onToggle,
  bare,
}: {
  value: string[];
  onToggle: (tag: string) => void;
  /** 화면 제목이 이미 있을 때 구역 제목과 개수를 뺍니다 */
  bare?: boolean;
}) {
  const full = value.length >= LIMITS.hobbiesMax;
  return (
    <View className="gap-4">
      {bare ? null : (
        <View className="flex-row items-center justify-between">
          <SectionTitle>취미</SectionTitle>
          <Text
            accessibilityLabel={`취미 ${LIMITS.hobbiesMax}개 중 ${value.length}개 선택`}
            className="text-sm font-semibold text-muted">
            {value.length}/{LIMITS.hobbiesMax}
          </Text>
        </View>
      )}
      {HOBBY_GROUPS.map((group) => (
        <View key={group.label} className="gap-2">
          <Text className="text-sm font-medium text-muted">{group.label}</Text>
          <View className="flex-row flex-wrap gap-2">
            {group.tags.map((tag) => {
              const selected = value.includes(tag);
              return (
                <Chip
                  key={tag}
                  label={tag}
                  selected={selected}
                  disabled={!selected && full}
                  onPress={() => onToggle(tag)}
                />
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}
