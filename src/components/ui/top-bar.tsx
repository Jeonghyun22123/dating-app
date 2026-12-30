import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/theme-view';

/** 상단 바와 제목 줄에 놓는 아이콘 버튼. 누르는 영역은 항상 44×44 입니다. */
export function IconButton({
  icon,
  label,
  onPress,
  size = 24,
  color,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  size?: number;
  color?: string;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-full active:bg-field">
      <Ionicons name={icon} size={size} color={color ?? colors.fg} />
    </Pressable>
  );
}

type Props = {
  onBack?: () => void;
  backLabel?: string;
  /** 뒤로 가기 바로 옆 글자 (채팅방: 다른 대화의 안 읽은 메시지 수) */
  backText?: string;
  title?: string;
  /** 있으면 제목을 누를 수 있습니다 */
  onPressTitle?: () => void;
  titleLabel?: string;
  /** 오른쪽 버튼 (IconButton) */
  right?: ReactNode;
  /** 아래 구분선. 내용이 바 밑으로 스크롤될 때 켭니다 */
  divider?: boolean;
  /** 카드 색 바탕 (채팅방) */
  raised?: boolean;
};

/** 화면 위에 고정되는 공통 상단 바: 왼쪽 뒤로 가기 · 가운데 제목 · 오른쪽 버튼 */
export function TopBar({
  onBack,
  backLabel = '뒤로',
  backText,
  title,
  onPressTitle,
  titleLabel,
  right,
  divider,
  raised,
}: Props) {
  const colors = useThemeColors();
  return (
    <View
      className={`h-[52px] flex-row items-center border-b px-3 ${divider ? 'border-line' : 'border-transparent'} ${raised ? 'bg-card' : 'bg-bg'}`}>
      <View className="flex-1 items-start">
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            onPress={onBack}
            className="h-11 min-w-11 flex-row items-center justify-center rounded-full pr-1 active:bg-field">
            <Ionicons name="chevron-back" size={28} color={colors.fg} />
            {backText ? (
              <Text testID="other-unread" className="pr-1 text-base font-semibold text-fg">
                {backText}
              </Text>
            ) : null}
          </Pressable>
        ) : null}
      </View>
      {title ? (
        <Pressable
          accessibilityRole={onPressTitle ? 'button' : 'header'}
          accessibilityLabel={titleLabel}
          disabled={!onPressTitle}
          onPress={onPressTitle}
          className="h-11 max-w-[60%] justify-center px-2">
          <Text numberOfLines={1} className="text-lg font-semibold text-fg">
            {title}
          </Text>
        </Pressable>
      ) : null}
      <View className="flex-1 items-end">{right}</View>
    </View>
  );
}
