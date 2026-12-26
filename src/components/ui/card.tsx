import { View, type ViewProps } from 'react-native';

/**
 * 앱 전체 카드의 공통 모양: 테두리 있음 + 모서리 16.
 * 눌리는 카드(Pressable)는 이 클래스를 직접 붙여 쓰고, 안쪽 여백은 쓰는 곳에서 정합니다 (기본 p-4).
 */
export const CARD = 'rounded-2xl border border-line bg-card';

export function Card({ className = 'gap-3 p-4', ...props }: ViewProps & { className?: string }) {
  return <View className={`${CARD} ${className}`} {...props} />;
}
