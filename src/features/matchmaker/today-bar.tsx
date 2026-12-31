import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { CARD } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { IconButton } from '@/components/ui/top-bar';
import { PIN_HEART_PATH, PIN_PATH } from '@/features/brand/paths';
import { skipTodayQuestion, useTodayQuestion } from '@/features/matchmaker/api';
import { AnalyticsEvent, track } from '@/lib/analytics';
import { useThemeColors } from '@/theme/theme-view';

/** 홈의 소개 카드 아래에 놓는 오늘의 질문 한 줄. 답하거나 건너뛰면 사라지고 그 자리는 카드가 다시 씁니다. */
export function TodayBar({ userId }: { userId: string }) {
  const router = useRouter();
  const colors = useThemeColors();
  const { data: today } = useTodayQuestion(userId);
  const id = today?.id;

  useEffect(() => {
    if (id) track(AnalyticsEvent.InterviewQuestionViewed, { question: id, from: 'home' });
  }, [id]);

  if (!today) return null;
  return (
    <View className={`mt-2 flex-row items-center pr-1 ${CARD}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`오늘의 질문, ${today.question}`}
        onPress={() => router.push(`/matchmaker/${today.id}`)}
        className="min-h-14 flex-1 flex-row items-center gap-3 rounded-2xl py-2 pl-4 active:opacity-70">
        <Svg width={18} height={23} viewBox="68 36 184 230">
          <Path d={PIN_PATH} fill={colors.brand} />
          <Path d={PIN_HEART_PATH} fill="#fffaf3" />
        </Svg>
        <View className="flex-1">
          <Text className="text-xs text-muted">오늘의 질문</Text>
          <Text numberOfLines={2} className="text-base font-semibold text-fg">
            {today.question}
          </Text>
        </View>
      </Pressable>
      <IconButton
        icon="close"
        size={20}
        color={colors.muted}
        label="오늘의 질문 건너뛰기"
        onPress={() => {
          track(AnalyticsEvent.InterviewQuestionAnswered, {
            question: today.id,
            skipped: true,
            from: 'home',
          });
          skipTodayQuestion(userId);
        }}
      />
    </View>
  );
}
