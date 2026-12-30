import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';

import { CARD } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useThemeColors } from '@/theme/theme-view';

import { useReceivedLikesCount } from './api';

/**
 * 채팅 탭 맨 위의 "나에게 관심을 보낸 사람" 한 줄. 회원 등급과 상관없이 누르면 받은 관심 화면으로 갑니다.
 * 그 화면에서 프리미엄 회원은 명단을, 무료 회원은 인원수와 둘러보기 안내를 봅니다
 * (무료 회원에게는 누구인지를 서버가 보내지 않음).
 */
export function LikesTeaser() {
  const router = useRouter();
  const colors = useThemeColors();
  const { data: count } = useReceivedLikesCount();
  if (!count) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`나에게 관심을 보낸 사람 ${count}명`}
      onPress={() => router.push('/likes')}
      className={`min-h-12 flex-row items-center gap-3 px-4 py-2.5 active:bg-field ${CARD}`}>
      <Ionicons name="heart" size={20} color={colors.brand} />
      <Text numberOfLines={1} className="flex-1 text-base font-semibold text-fg">
        나에게 관심을 보낸 사람 {count}명
      </Text>
      <Ionicons name="chevron-forward" size={20} color={colors.subtle} />
    </Pressable>
  );
}
