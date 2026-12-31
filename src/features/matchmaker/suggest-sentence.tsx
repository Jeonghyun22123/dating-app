import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { CARD } from '@/components/ui/card';
import { ErrorText, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { AiNotice } from '@/features/matchmaker/ai-notice';
import { type Interview, setAiConsent, writeSentence } from '@/features/matchmaker/api';
import { findOverlap } from '@/features/matchmaker/merge-sentence';
import { refreshMyProfile, updateProfile } from '@/features/profile/api';
import { LIMITS } from '@/features/profile/constants';
import { AnalyticsEvent, track } from '@/lib/analytics';
import { useThemeColors } from '@/theme/theme-view';

const SENTENCE_MAX = 120;

/**
 * 방금 쓴 답변으로 만든 문장을 내 소개 끝에 붙여 보여주고, 회원이 승인해야 저장합니다.
 * 소개에 내용이 겹치는 문장이 이미 있으면 그 자리에 바꿔 넣고, 원하면 둘 다 남길 수 있습니다.
 * AI 사용 여부를 아직 답하지 않은 회원에게는 고른 답변을 그대로 옮긴 문장을 보여주고, AI 에 부탁할지 물어봅니다.
 */
export function SuggestSentence({
  userId,
  bio,
  questionId,
  interview,
  onBack,
  onDone,
}: {
  userId: string;
  bio: string;
  questionId: string;
  interview: Interview | null | undefined;
  onBack: () => void;
  onDone: () => void;
}) {
  const colors = useThemeColors();
  const [sentence, setSentence] = useState('');
  const [source, setSource] = useState<'ai' | 'fallback' | null>(null);
  const [writing, setWriting] = useState(true);
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState(false);
  const [keepBoth, setKeepBoth] = useState(false);
  const [askingConsent, setAskingConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const write = useCallback(async () => {
    setError(null);
    setWriting(true);
    try {
      const result = await writeSentence(userId, questionId);
      setSentence(result.sentence);
      setSource(result.source);
      setEdited(false);
      setEditing(!result.sentence);
    } catch {
      setEditing(true);
      setError('문장을 만들지 못했어요. 아래에 직접 써 주세요.');
    } finally {
      setWriting(false);
    }
  }, [userId, questionId]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    write();
  }, [write]);

  async function agree() {
    if (!interview) return;
    setError(null);
    setBusy(true);
    try {
      await setAiConsent(userId, interview.notice_version, true);
      track(AnalyticsEvent.AiConsentAnswered, { agreed: true, from: 'sentence' });
      setAskingConsent(false);
      write();
    } catch {
      setError('저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      setBusy(false);
    }
  }

  const text = sentence.trim().replace(/\s+/g, ' ');
  const overlap = writing ? null : findOverlap(bio.trim(), text);
  const swap = keepBoth ? null : overlap;
  const next = swap ? `${swap.before}${text}${swap.after}` : [bio.trim(), text].filter(Boolean).join('\n');
  const already = !!text && bio.includes(text);
  const tooLong = next.length > LIMITS.bioMax;

  async function add() {
    setError(null);
    setBusy(true);
    try {
      await updateProfile(userId, { bio: next });
      track(AnalyticsEvent.IntroSentenceDecided, { added: true, source: edited ? 'edited' : source });
      await refreshMyProfile(userId);
      onDone();
    } catch {
      setError('저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
      setBusy(false);
    }
  }

  if (askingConsent) {
    return (
      <Screen
        title="AI에게 문장을 부탁할까요?"
        subtitle="동의하면 방금 쓴 답변으로 문장을 다시 써 드려요."
        onBack={() => setAskingConsent(false)}
        footer={
          <>
            <ErrorText>{error}</ErrorText>
            <Button title="동의하고 부탁하기" loading={busy} onPress={agree} />
            <Button
              title="AI 없이 계속하기"
              variant="secondary"
              disabled={busy}
              onPress={() => setAskingConsent(false)}
            />
          </>
        }>
        <AiNotice />
      </Screen>
    );
  }

  return (
    <Screen
      title={writing ? '문장을 쓰고 있어요' : '소개에 이렇게 더할까요?'}
      subtitle={
        writing
          ? '몇 초 걸려요. 답변은 이미 저장했어요.'
          : source === 'ai' && !edited
            ? 'AI가 쓴 문장이라 사실과 다를 수 있어요. 틀린 곳은 고쳐 주세요.'
            : '색칠한 문장이 새로 들어가요. 더하기 전에는 다른 사람에게 보이지 않아요.'
      }
      onBack={onBack}
      footer={
        <>
          <ErrorText>
            {error ??
              (tooLong
                ? `소개는 ${LIMITS.bioMax}자까지 쓸 수 있어요. 문장을 줄이거나 프로필 수정에서 소개를 먼저 줄여 주세요.`
                : already
                  ? '이미 소개에 있는 문장이에요.'
                  : null)}
          </ErrorText>
          <Button
            title="소개에 더하기"
            loading={busy}
            disabled={writing || !text || tooLong || already}
            onPress={add}
          />
          <Button
            title="더하지 않기"
            variant="ghost"
            disabled={busy || writing}
            onPress={() => {
              track(AnalyticsEvent.IntroSentenceDecided, { added: false, source });
              onDone();
            }}
          />
        </>
      }>
      <View testID="intro-preview" className={`p-5 ${CARD}`} accessibilityLiveRegion="polite">
        {bio.trim() || text ? (
          <Text className="text-lg leading-8 text-fg">
            {swap ? swap.before : bio.trim()}
            {swap ? <Text className="text-muted line-through">{swap.old}</Text> : null}
            {bio.trim() && text ? (swap ? ' ' : '\n') : ''}
            {writing ? null : <Text className="bg-brand-50 font-semibold text-brand-600">{text}</Text>}
            {swap?.after}
          </Text>
        ) : writing ? null : (
          <Text className="text-base leading-6 text-muted">아래에 쓴 문장이 여기에 보여요.</Text>
        )}
        {writing ? (
          <View className="items-start pt-3">
            <ActivityIndicator color={colors.brand} accessibilityLabel="문장을 쓰는 중" />
          </View>
        ) : null}
      </View>

      {overlap ? (
        <View className="flex-row items-center gap-3">
          <Text className="flex-1 text-sm leading-5 text-muted">
            {keepBoth
              ? '비슷한 문장이 소개에 두 번 들어가요.'
              : '비슷한 문장이 이미 있어서 새 문장으로 바꿔요.'}
          </Text>
          <Button
            title={keepBoth ? '바꿔 넣기' : '둘 다 남기기'}
            variant="ghost"
            disabled={busy}
            onPress={() => setKeepBoth(!keepBoth)}
          />
        </View>
      ) : null}

      {editing && !writing ? (
        <TextField
          label="더할 문장"
          value={sentence}
          onChangeText={(value) => {
            setError(null);
            setSentence(value);
            setEdited(true);
          }}
          placeholder="예: 비 오는 날엔 창가에서 음악을 들어요."
          maxLength={SENTENCE_MAX}
          multiline
          style={{ minHeight: 88 }}
        />
      ) : null}

      {writing ? null : (
        <View className="flex-row gap-2">
          {editing ? null : (
            <View className="flex-1">
              <Button title="고치기" variant="secondary" disabled={busy} onPress={() => setEditing(true)} />
            </View>
          )}
          {interview?.consent === null ? (
            <View className="flex-1">
              <Button
                title="AI에게 부탁하기"
                variant="secondary"
                disabled={busy}
                onPress={() => {
                  setError(null);
                  setAskingConsent(true);
                }}
              />
            </View>
          ) : interview?.consent && interview.remaining > 0 ? (
            <View className="flex-1">
              <Button title="다시 쓰기" variant="secondary" disabled={busy} onPress={write} />
            </View>
          ) : null}
        </View>
      )}
      {!writing && interview?.consent ? (
        <Text className="text-sm text-muted">
          {interview.remaining > 0
            ? `오늘 AI에게 ${interview.remaining}번 더 부탁할 수 있어요.`
            : '오늘은 AI에게 더 부탁할 수 없어요. 내일 다시 쓸 수 있어요.'}
        </Text>
      ) : null}
    </Screen>
  );
}
