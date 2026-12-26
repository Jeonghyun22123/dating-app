import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { useWallet } from '@/features/wallet/api';
import { useThemeColors } from '@/theme/theme-view';

import { useReceivedLikesCount } from './api';

/**
 * 채팅 탭 위쪽의 "나에게 관심을 보낸 사람" 카드.
 * 누르면 받은 관심 화면으로 갑니다. 프리미엄 회원은 명단을, 무료 회원은 인원수와 둘러보기 안내를 봅니다
 * (무료 회원에게는 누구인지를 서버가 보내지 않음).
 */
export function LikesTeaser() {
  const router = useRouter();
  const colors = useThemeColors();
  const { data: count } = useReceivedLikesCount();
  const { data: wallet } = useWallet();
  if (!count) return null;

  const premium = !!wallet?.premium;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`나에게 관심을 보낸 사람 ${count}명`}
      onPress={() => router.push('/likes')}
      className="gap-3 rounded-2xl border border-brand-300 bg-card p-4 active:bg-field">
      <View className="flex-row items-center gap-3">
        <View className="flex-row">
          {Array.from({ length: Math.min(count, 3) }).map((_, i) => (
            <View
              key={i}
              style={{ marginLeft: i === 0 ? 0 : -12 }}
              className="h-11 w-11 items-center justify-center rounded-full border-2 border-card bg-brand-100">
              <Ionicons name="heart" size={18} color={colors.brand} />
            </View>
          ))}
        </View>
        <View className="flex-1">
          <Text className="text-base font-semibold text-fg">나에게 관심을 보낸 사람 {count}명</Text>
          <Text className="text-sm text-muted">
            {premium
              ? '눌러서 누구인지 확인하고 바로 연결해 보세요.'
              : '눌러서 연결되는 방법을 확인해 보세요.'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.subtle} />
      </View>
    </Pressable>
  );
}
