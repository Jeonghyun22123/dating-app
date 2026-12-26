import { TextInput, type TextInputProps, View } from 'react-native';
import { SectionTitle } from '@/components/ui/section-title';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/theme-view';

type Props = TextInputProps & {
  label?: string;
  error?: string | null;
  hint?: string;
  /** 이름표를 구역 제목(18)으로 보여줍니다. 여러 구역이 이어지는 긴 입력 화면에서 씁니다 */
  section?: boolean;
};

export function TextField({ label, error, hint, section, multiline, ...props }: Props) {
  const colors = useThemeColors();
  return (
    <View className="gap-2">
      {label ? (
        section ? (
          <SectionTitle>{label}</SectionTitle>
        ) : (
          <Text className="text-sm font-medium text-muted">{label}</Text>
        )
      ) : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.subtle}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        className={`rounded-2xl border bg-card px-4 text-base text-fg ${multiline ? 'min-h-32 py-3' : 'h-14'} ${error ? 'border-danger' : 'border-line focus:border-brand-500'}`}
        {...props}
      />
      {error ? (
        <Text className="text-sm text-danger">{error}</Text>
      ) : hint ? (
        <Text className="text-sm text-muted">{hint}</Text>
      ) : null}
    </View>
  );
}
