import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { CARD } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useMatches } from '@/features/chat/api';
import { type Introduction, useIntroductions } from '@/features/matchmaker/introductions';
import { TodayBar } from '@/features/matchmaker/today-bar';
import { useThemeColors } from '@/theme/theme-view';

/**
 * 홈의 소개 카드 아래 한 줄. 자리가 하나뿐이라 급한 것부터 보여줍니다.
 *   아직 답하지 않은 소개 → 소개로 열렸지만 아무도 말하지 않은 대화 → 오늘의 질문
 */
export function HomeBar({ userId }: { userId: string }) {
  const { data } = useIntroductions(userId);
  const { data: matches } = useMatches();
  const items = data?.items ?? [];
  const fresh = items.find((item) => !item.accepted && !item.match_id);
  const silent = items.find((item) =>
    matches?.some((match) => match.match_id === item.match_id && !match.last_message_at),
  );
  if (fresh) return <IntroductionRow item={fresh} />;
  if (silent) return <IntroductionRow item={silent} />;
  return <TodayBar userId={userId} />;
}

function IntroductionRow({ item }: { item: Introduction }) {
  const router = useRouter();
  const colors = useThemeColors();
  const name = item.person.nickname;
  const text = item.match_id ? `${name}님과 대화가 열렸어요` : `${name}님을 소개할게요`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`주선자의 소개, ${text}`}
      onPress={() =>
        item.match_id
          ? router.push(`/chat/${item.match_id}`)
          : router.push({ pathname: '/introduction', params: { id: item.id } })
      }
      className={`mt-2 min-h-14 flex-row items-center gap-3 px-3 py-2 active:opacity-70 ${CARD}`}>
      <Avatar url={item.person.photoUrls[0]} name={name} size={40} />
      <View className="flex-1">
        <Text className="text-xs text-muted">오늘의 소개</Text>
        <Text numberOfLines={1} className="text-base font-semibold text-fg">
          {text}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.subtle} />
    </Pressable>
  );
}
