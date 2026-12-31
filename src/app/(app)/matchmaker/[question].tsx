import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ErrorText, LoadingScreen, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { IconButton } from '@/components/ui/top-bar';
import { AnswerFields, answerGuide, useAnswerForm } from '@/features/matchmaker/answer-fields';
import {
  deleteAnswer,
  type MyAnswer,
  refreshAnswers,
  saveAnswer,
  useInterview,
  useMyAnswers,
} from '@/features/matchmaker/api';
import { SuggestSentence } from '@/features/matchmaker/suggest-sentence';
import { useMyProfile } from '@/features/profile/api';
import { AnalyticsEvent, track } from '@/lib/analytics';
import { useAuthStore } from '@/stores/auth-store';

/**
 * 질문 하나에 답하기 (홈의 오늘의 질문, 내 주선자의 답변 수정).
 * 답을 저장하면 소개에 더할 문장을 제안합니다. 비공개 답변은 저장만 하고 끝납니다.
 */
export default function AnswerScreen() {
  const router = useRouter();
  const { question: id } = useLocalSearchParams<{ question: string }>();
  const userId = useAuthStore((s) => s.session?.user.id);
  const answers = useMyAnswers(userId);
  const item = answers.data?.find((entry) => entry.id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/matchmaker'));

  if (!userId || answers.isPending || (!item && answers.isFetching)) return <LoadingScreen />;
  if (!item) {
    return (
      <Screen title="질문을 불러오지 못했어요" subtitle="인터넷 연결을 확인해 주세요." onBack={back}>
        <Button
          title="다시 시도"
          variant="secondary"
          onPress={() => answers.refetch()}
          loading={answers.isFetching}
        />
      </Screen>
    );
  }
  return <AnswerQuestion key={item.id} userId={userId} item={item} back={back} />;
}

function AnswerQuestion({ userId, item, back }: { userId: string; item: MyAnswer; back: () => void }) {
  const { data: profile } = useMyProfile();
  const { data: interview } = useInterview(userId);
  const form = useAnswerForm(item, item.answer);
  const [step, setStep] = useState<'answer' | 'suggest'>('answer');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isPublic = item.answer?.is_public ?? item.default_public;

  async function save() {
    form.setError(null);
    setSaving(true);
    try {
      await saveAnswer(userId, item.id, { choices: form.choices, custom: form.custom });
      track(AnalyticsEvent.InterviewQuestionAnswered, {
        question: item.id,
        skipped: false,
        from: item.answer ? 'edit' : 'new',
      });
      await refreshAnswers(userId);
      if (isPublic) setStep('suggest');
      else back();
    } catch {
      form.setError('답을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setSaving(true);
    try {
      await deleteAnswer(userId, item.id);
      setConfirmDelete(false);
      back();
    } catch {
      setConfirmDelete(false);
      form.setError('답변을 지우지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      setSaving(false);
    }
  }

  if (step === 'suggest') {
    return (
      <SuggestSentence
        userId={userId}
        bio={profile?.bio ?? ''}
        questionId={item.id}
        interview={interview}
        onBack={() => setStep('answer')}
        onDone={back}
      />
    );
  }

  return (
    <Screen
      title={item.question}
      subtitle={answerGuide(item, isPublic)}
      onBack={back}
      barRight={
        item.answer ? (
          <IconButton icon="trash-outline" label="답변 지우기" onPress={() => setConfirmDelete(true)} />
        ) : undefined
      }
      footer={
        <>
          <ErrorText>{item.is_active ? form.error : '지금은 묻지 않는 질문이라 고칠 수 없어요.'}</ErrorText>
          <Button
            title={isPublic ? '저장하고 문장 보기' : '저장'}
            loading={saving}
            disabled={form.empty || !item.is_active}
            onPress={save}
          />
        </>
      }>
      <AnswerFields question={item} form={form} />

      <Dialog visible={confirmDelete} onClose={() => setConfirmDelete(false)} title="답변을 지울까요?">
        <Text className="text-base leading-6 text-muted">
          이 답변으로 만들어 소개에 넣은 문장은 그대로 남아요. 소개는 프로필 수정에서 고칠 수 있어요.
        </Text>
        <Button title="답변 지우기" variant="danger" loading={saving} onPress={remove} />
        <Button title="취소" variant="ghost" onPress={() => setConfirmDelete(false)} />
      </Dialog>
    </Screen>
  );
}
