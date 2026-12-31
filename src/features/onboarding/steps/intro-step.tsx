import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Switch, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { Button } from '@/components/ui/button';
import { CARD } from '@/components/ui/card';
import { ErrorText, type JourneyFrame, Screen } from '@/components/ui/screen';
import { Dialog } from '@/components/ui/dialog';
import { SectionTitle } from '@/components/ui/section-title';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import {
  AiLimitError,
  answerOf,
  answerText,
  type Interview,
  publicAnswers,
  saveIntro,
  setAnswerVisibility,
  visibleSentences,
  writeIntro,
} from '@/features/matchmaker/api';
import { LIMITS } from '@/features/profile/constants';
import { refreshMyProfile } from '@/features/profile/api';
import { AnalyticsEvent, track } from '@/lib/analytics';
import { useIntroTextStore } from '@/stores/intro-text-store';
import { useThemeColors } from '@/theme/theme-view';

const PLACEHOLDER = '주말엔 주로 뭘 하는지, 어떤 사람을 만나고 싶은지 적어 보세요.';

/**
 * 소개 확인. AI 초안을 보여주고, 고치고, 공개할 답변을 고른 뒤 저장합니다.
 * 답변을 비공개로 바꾸면 그 답변으로 쓴 문장이 초안에서 바로 빠집니다.
 * AI 에 동의하지 않았거나 공개할 답변이 없으면 처음부터 직접 쓰는 화면이 됩니다.
 */
export function IntroStep({
  userId,
  interview: latest,
  journey,
}: {
  userId: string;
  interview: Interview;
  journey: JourneyFrame;
}) {
  const colors = useThemeColors();
  const store = useIntroTextStore();
  // 저장하면 초안이 지워지므로, 다음 화면으로 넘어가는 동안에는 저장 직전의 모습을 그대로 보여줍니다.
  const [leaving, setLeaving] = useState<{ interview: Interview; edited: string | null } | null>(null);
  const interview = leaving?.interview ?? latest;
  const edited = leaving ? leaving.edited : store.userId === userId ? store.text : null;
  const [confirmRewrite, setConfirmRewrite] = useState(false);
  const [writing, setWriting] = useState(false);
  const [saving, setSaving] = useState<'save' | 'later' | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canUseAi = interview.consent === true && publicAnswers(interview).length > 0;
  const sentences = visibleSentences(interview);
  // 화면에 보이는 대로 한 문장에 한 줄씩 저장합니다.
  const draftText = sentences.map((sentence) => sentence.text).join('\n');
  // 직접 고치기 시작했거나, 보여줄 초안이 없으면 입력창을 엽니다.
  const typing = edited !== null || (!writing && sentences.length === 0);
  const text = edited ?? draftText;
  const busy = writing || saving !== null;

  const write = useCallback(async () => {
    setError(null);
    setConfirmRewrite(false);
    setWriting(true);
    try {
      await writeIntro(userId);
      useIntroTextStore.getState().clear();
    } catch (e) {
      setError(
        e instanceof AiLimitError
          ? '오늘은 AI가 더 쓸 수 없어요. 지금 글을 고쳐서 저장하거나 직접 써 주세요.'
          : '소개를 만들지 못했어요. 다시 시도하거나 직접 써 주세요.',
      );
    } finally {
      setWriting(false);
    }
  }, [userId]);

  // 질문을 마치고 처음 들어오면 바로 초안을 만듭니다.
  const started = useRef(false);
  const shouldStart = !leaving && canUseAi && !interview.draft && !edited?.trim() && interview.remaining > 0;
  useEffect(() => {
    if (started.current || !shouldStart) return;
    started.current = true;
    write();
  }, [shouldStart, write]);

  async function toggle(questionId: string, isPublic: boolean) {
    setError(null);
    setToggling(questionId);
    try {
      await setAnswerVisibility(userId, questionId, isPublic);
    } catch {
      setError('공개 설정을 바꾸지 못했어요. 다시 눌러 주세요.');
    } finally {
      setToggling(null);
    }
  }

  async function save(bio: string) {
    setError(null);
    setSaving(bio ? 'save' : 'later');
    setLeaving({ interview, edited });
    try {
      await saveIntro(userId, bio);
      track(AnalyticsEvent.InterviewCompleted, {
        intro: !bio
          ? 'none'
          : edited !== null
            ? interview.draft
              ? 'edited'
              : 'self'
            : interview.draft!.source,
        answered: interview.answers.filter((answer) => !answer.skipped).length,
      });
      useIntroTextStore.getState().clear();
      await refreshMyProfile(userId);
    } catch {
      setError('저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
      setSaving(null);
      setLeaving(null);
    }
  }

  const answered = interview.questions.flatMap((question) => {
    const answer = answerOf(interview, question.id);
    return answer && !answer.skipped ? [{ question, answer }] : [];
  });
  const showAnswers = interview.consent === true && answered.length > 0;

  return (
    <Screen
      journey={journey}
      title={writing ? '답변을 읽고 있어요' : typing ? '나를 소개해 볼까요?' : '이렇게 소개할까요?'}
      subtitle={
        writing
          ? '소개 글을 쓰는 데 몇 초 걸려요.'
          : typing
            ? '몇 문장이면 충분해요. 나중에 프로필 수정에서 바꿀 수 있어요.'
            : interview.draft?.source === 'fallback'
              ? '지금은 AI가 쓸 수 없어서 고른 답변을 그대로 정리했어요. 고치거나 이대로 저장해 주세요.'
              : 'AI가 쓴 초안이라 사실과 다를 수 있어요. 틀린 곳은 고친 뒤 저장해 주세요.'
      }
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <Button
            title="이 소개로 저장"
            loading={saving === 'save'}
            disabled={busy || !text.trim() || toggling !== null}
            onPress={() => save(text.trim())}
          />
          <Button
            title="소개는 나중에 쓰기"
            variant="ghost"
            loading={saving === 'later'}
            disabled={busy}
            onPress={() => save('')}
          />
        </>
      }>
      {writing ? (
        <View className={`min-h-44 items-center justify-center ${CARD}`} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={colors.brand} accessibilityLabel="소개 글을 쓰는 중" />
        </View>
      ) : typing ? (
        <TextField
          accessibilityLabel="자기소개"
          value={text}
          onChangeText={(value) => store.write(userId, value)}
          placeholder={PLACEHOLDER}
          multiline
          style={{ minHeight: 176, lineHeight: 26 }}
          maxLength={LIMITS.bioMax}
          hint={`${text.length}/${LIMITS.bioMax}자, 50자 이상 쓰면 신뢰 점수가 올라가요`}
        />
      ) : (
        <View testID="intro-draft" className={`gap-2.5 p-5 ${CARD}`}>
          {sentences.map((sentence) => (
            <Animated.View
              key={sentence.text}
              exiting={FadeOut.duration(200)}
              layout={LinearTransition.duration(260)}>
              <Text className="text-lg leading-8 text-fg">{sentence.text}</Text>
            </Animated.View>
          ))}
        </View>
      )}

      {!writing && canUseAi ? (
        <View className="flex-row gap-2">
          {typing ? null : (
            <View className="flex-1">
              <Button
                title="고치기"
                variant="secondary"
                disabled={busy}
                onPress={() => store.write(userId, draftText)}
              />
            </View>
          )}
          <View className="flex-1">
            <Button
              title={
                interview.remaining > 0
                  ? `${interview.draft ? '다시 쓰기' : 'AI로 쓰기'} (${interview.remaining}번 남음)`
                  : '오늘은 다시 못 써요'
              }
              variant="secondary"
              disabled={busy || interview.remaining === 0 || toggling !== null}
              // 직접 고친 글이 있으면 사라지기 전에 한 번 확인합니다.
              onPress={() => (edited?.trim() ? setConfirmRewrite(true) : write())}
            />
          </View>
        </View>
      ) : null}

      {!writing && showAnswers ? (
        <View className="gap-2">
          <SectionTitle>공개할 답변</SectionTitle>
          <Text className="text-sm leading-5 text-muted">
            켠 답변만 소개 글에 써요. 끈 답변은 나만 봐요. 새로 켠 답변은 AI로 다시 쓰면 들어가요.
            {edited?.trim()
              ? ' 직접 고친 글은 자동으로 바뀌지 않으니, 끈 내용이 남아 있는지 확인해 주세요.'
              : ''}
          </Text>
          <View className={`overflow-hidden ${CARD}`}>
            {answered.map(({ question, answer }) => (
              <View
                key={question.id}
                className="flex-row items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                <View className="flex-1 gap-0.5">
                  <Text className="text-sm text-muted">{question.question}</Text>
                  <Text className="text-base text-fg">{answerText(answer)}</Text>
                </View>
                <Switch
                  accessibilityLabel={`${question.question} 답변 공개`}
                  value={answer.is_public}
                  disabled={busy || toggling !== null}
                  onValueChange={(value) => toggle(question.id, value)}
                  trackColor={{ false: colors.line, true: colors.brand }}
                  thumbColor="#ffffff"
                  // 웹 전용 색 지정 (react-native-web)
                  {...({ activeThumbColor: '#ffffff', activeTrackColor: colors.brand } as object)}
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <Dialog visible={confirmRewrite} onClose={() => setConfirmRewrite(false)} title="AI가 새로 쓸까요?">
        <Text className="text-base leading-6 text-muted">지금 고친 글은 사라져요.</Text>
        <Button title="새로 쓰기" onPress={write} />
        <Button title="취소" variant="ghost" onPress={() => setConfirmRewrite(false)} />
      </Dialog>
    </Screen>
  );
}
