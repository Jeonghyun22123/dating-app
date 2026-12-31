import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ErrorText, LoadingScreen, Screen } from '@/components/ui/screen';
import { AiNotice } from '@/features/matchmaker/ai-notice';
import { setAiConsent, useInterview } from '@/features/matchmaker/api';
import { AnalyticsEvent, track } from '@/lib/analytics';
import { useAuthStore } from '@/stores/auth-store';

/** 설정 > AI 사용. 동의 내용을 다시 보고, 켜거나 끕니다. */
export default function AiConsentScreen() {
  const router = useRouter();
  const userId = useAuthStore((s) => s.session?.user.id);
  const interview = useInterview(userId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

  if (interview.isPending) return <LoadingScreen />;
  const data = interview.data;
  if (!data || !userId) {
    return (
      <Screen title="AI 사용" onBack={back} subtitle="설정을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.">
        <Button
          title="다시 시도"
          variant="secondary"
          onPress={() => interview.refetch()}
          loading={interview.isFetching}
        />
      </Screen>
    );
  }
  const agreed = data.consent === true;

  async function change(next: boolean) {
    setError(null);
    setSaving(true);
    try {
      await setAiConsent(userId!, data!.notice_version, next);
      track(AnalyticsEvent.AiConsentAnswered, { agreed: next, from: 'settings' });
    } catch {
      setError('바꾸지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      title={agreed ? 'AI를 사용하고 있어요' : 'AI를 사용하지 않고 있어요'}
      subtitle={
        agreed
          ? '꺼도 이미 저장한 자기소개와 다른 기능은 그대로예요.'
          : '켜면 AI가 소개 글을 도와주고, 성향이 비슷한 사람을 먼저 보여드려요.'
      }
      onBack={back}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <Button
            title={agreed ? 'AI 사용 끄기' : '동의하고 AI 사용 켜기'}
            variant={agreed ? 'secondary' : 'primary'}
            loading={saving}
            onPress={() => change(!agreed)}
          />
        </>
      }>
      <AiNotice />
    </Screen>
  );
}
