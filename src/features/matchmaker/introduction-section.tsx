import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { CARD } from '@/components/ui/card';
import { SectionTitle } from '@/components/ui/section-title';
import { Text } from '@/components/ui/text';
import { type Introduction, useIntroductions } from '@/features/matchmaker/introductions';
import { useThemeColors } from '@/theme/theme-view';

function stateText(item: Introduction) {
  if (item.match_id) return '대화가 열렸어요';
  return item.accepted ? '답을 기다리는 중이에요' : '아직 답하지 않았어요';
}

/** 내 주선자 화면의 "오늘의 소개": 받은 소개와, 소개가 없을 때의 솔직한 안내 */
export function IntroductionSection({ userId }: { userId: string }) {
  const router = useRouter();
  const colors = useThemeColors();
  const { data } = useIntroductions(userId);
  if (!data) return null;

  return (
    <View className="gap-2">
      <SectionTitle>오늘의 소개</SectionTitle>
      {data.items.length > 0 ? (
        <View className={`overflow-hidden ${CARD}`}>
          {data.items.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() =>
                item.match_id
                  ? router.push(`/chat/${item.match_id}`)
                  : router.push({ pathname: '/introduction', params: { id: item.id } })
              }
              className="flex-row items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 active:bg-field">
              <Avatar url={item.person.photoUrls[0]} name={item.person.nickname} size={44} />
              <View className="flex-1">
                <Text className="text-base font-semibold text-fg">{item.person.nickname}</Text>
                <Text className="text-sm text-muted">{stateText(item)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.subtle} />
            </Pressable>
          ))}
        </View>
      ) : data.none_today ? (
        <View className={`gap-3 p-4 ${CARD}`}>
          <Text className="text-base leading-6 text-fg">
            오늘은 서로 조건이 맞는 새로운 사람을 찾지 못했어요. 맞지 않는 사람을 억지로 소개하지는 않을게요.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/preferences')}
            className="min-h-11 justify-center active:opacity-60">
            <Text className="text-base font-semibold text-brand-600">만남 조건 넓히기</Text>
          </Pressable>
        </View>
      ) : (
        <View className={`p-4 ${CARD}`}>
          <Text className="text-base leading-6 text-muted">
            {data.auto
              ? '매일 저녁 8시에 어울리는 한 사람을 찾아요. 찾으면 홈에 알려 드릴게요.'
              : '아직 도착한 소개가 없어요. 어울리는 사람을 찾으면 홈에 알려 드릴게요.'}
          </Text>
        </View>
      )}
    </View>
  );
}
