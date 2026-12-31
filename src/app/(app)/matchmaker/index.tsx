import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { CARD } from '@/components/ui/card';
import { ErrorText, Screen } from '@/components/ui/screen';
import { SectionTitle } from '@/components/ui/section-title';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import {
  answerText,
  type MyAnswer,
  refreshAnswers,
  setAnswerVisibility,
  useInterview,
  useMyAnswers,
} from '@/features/matchmaker/api';
import { IntroductionSection } from '@/features/matchmaker/introduction-section';
import { NotesSection } from '@/features/matchmaker/notes-section';
import { useAuthStore } from '@/stores/auth-store';
import { useThemeColors } from '@/theme/theme-view';

/** 프로필 > 내 주선자. 주선자에게 한 답변을 모아 보고, 고치고, 공개할지 정합니다. */
export default function MatchmakerScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const userId = useAuthStore((s) => s.session?.user.id);
  const answers = useMyAnswers(userId);
  const { data: interview } = useInterview(userId);
  const [toggling, setToggling] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  async function toggle(id: string, isPublic: boolean) {
    if (!userId) return;
    setError(null);
    setToggling(id);
    try {
      await setAnswerVisibility(userId, id, isPublic);
      await refreshAnswers(userId);
    } catch {
      setError('공개 설정을 바꾸지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      setToggling(null);
    }
  }

  const answered = (answers.data ?? []).filter((item) => item.answer);
  const open = (answers.data ?? []).filter((item) => !item.answer && item.is_active);

  function renderRow(item: MyAnswer) {
    return (
      <View key={item.id} className="flex-row items-center gap-3 border-b border-line pr-4 last:border-b-0">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.question} ${item.answer ? '답변 고치기' : '답하기'}`}
          onPress={() => router.push(`/matchmaker/${item.id}`)}
          className="min-h-14 flex-1 justify-center gap-0.5 py-3 pl-4 active:opacity-60">
          <Text className={item.answer ? 'text-sm text-muted' : 'text-base text-fg'}>{item.question}</Text>
          {item.answer ? <Text className="text-base text-fg">{answerText(item.answer)}</Text> : null}
        </Pressable>
        {item.answer ? (
          <Switch
            accessibilityLabel={`${item.question} 답변 공개`}
            value={item.answer.is_public}
            disabled={toggling !== null}
            onValueChange={(value) => toggle(item.id, value)}
            trackColor={{ false: colors.line, true: colors.brand }}
            thumbColor="#ffffff"
            // 웹 전용 색 지정 (react-native-web)
            {...({ activeThumbColor: '#ffffff', activeTrackColor: colors.brand } as object)}
          />
        ) : (
          <Ionicons name="chevron-forward" size={20} color={colors.subtle} />
        )}
      </View>
    );
  }

  return (
    <Screen
      title="내 주선자"
      subtitle="답변 원문은 나만 볼 수 있어요."
      onBack={back}
      footer={error ? <ErrorText>{error}</ErrorText> : undefined}>
      {userId ? <IntroductionSection userId={userId} /> : null}
      {userId ? <NotesSection userId={userId} /> : null}
      {answers.isPending ? (
        <RowsSkeleton rows={4} />
      ) : !answers.data ? (
        <View className="gap-3">
          <Text className="text-base leading-6 text-muted">
            답변을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.
          </Text>
          <Button
            title="다시 시도"
            variant="secondary"
            onPress={() => answers.refetch()}
            loading={answers.isFetching}
          />
        </View>
      ) : (
        <>
          {answered.length > 0 ? (
            <View className="gap-2">
              <SectionTitle>내 답변</SectionTitle>
              <Text className="text-sm leading-5 text-muted">
                켠 답변만 소개 문장을 만들고 어울리는 사람을 찾을 때 써요. 소개 카드에 답변 내용이 드러날 수
                있어요. 꺼도 이미 소개에 넣은 문장은 남으니 프로필 수정에서 지워 주세요.
              </Text>
              <View className={`overflow-hidden ${CARD}`}>{answered.map(renderRow)}</View>
            </View>
          ) : null}

          {open.length > 0 ? (
            <View className="gap-2">
              <SectionTitle>아직 답하지 않은 질문</SectionTitle>
              <View className={`overflow-hidden ${CARD}`}>{open.map(renderRow)}</View>
            </View>
          ) : null}
        </>
      )}

      {interview ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/ai-consent')}
          className={`min-h-14 flex-row items-center gap-3 px-4 py-3 active:bg-field ${CARD}`}>
          <View className="flex-1">
            <Text className="text-base text-fg">
              {interview.consent ? 'AI 사용 (켜짐)' : 'AI 사용 (꺼짐)'}
            </Text>
            <Text className="text-sm text-muted">무엇을 어디로 보내는지 보고 켜거나 꺼요</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.subtle} />
        </Pressable>
      ) : null}
    </Screen>
  );
}
