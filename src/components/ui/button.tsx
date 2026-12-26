import { ActivityIndicator, Pressable } from 'react-native';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/theme-view';

type Props = {
  title: string;
  onPress: () => void;
  /** danger: 탈퇴·차단처럼 되돌릴 수 없는 동작. 강조색(primary)과 헷갈리지 않게 채우지 않고 붉은 테두리로 구분합니다. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
};

const container = {
  primary: 'bg-brand-500 active:bg-brand-press',
  secondary: 'border border-line bg-card active:bg-field',
  ghost: 'active:bg-field',
  danger: 'border border-danger bg-danger/10 active:bg-danger/20',
};
const label = {
  primary: 'text-white',
  secondary: 'text-fg',
  ghost: 'text-muted',
  danger: 'text-danger',
};

export function Button({ title, onPress, variant = 'primary', loading, disabled }: Props) {
  const colors = useThemeColors();
  const spinner = { primary: '#ffffff', secondary: colors.muted, ghost: colors.muted, danger: colors.danger };
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      aria-disabled={!!inactive}
      aria-busy={!!loading}
      disabled={inactive}
      onPress={onPress}
      className={`h-14 flex-row items-center justify-center rounded-2xl px-5 ${container[variant]} ${inactive ? 'opacity-50' : ''}`}>
      {loading ? (
        <ActivityIndicator color={spinner[variant]} />
      ) : (
        <Text className={`text-center text-base font-semibold ${label[variant]}`}>{title}</Text>
      )}
    </Pressable>
  );
}
