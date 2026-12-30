import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ErrorText, Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { EmailCodeScreen } from '@/features/account/email-code-screen';
import { authErrorMessage, isValidEmail, requestPasswordReset } from '@/lib/auth';

/** 비밀번호 찾기: 가입한 이메일로 재설정용 숫자 6자리를 보냅니다. */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/sign-in'));

  async function handleSend() {
    if (!isValidEmail(email)) return setError('이메일 주소를 정확히 입력해 주세요.');
    setError(null);
    setSending(true);
    try {
      await requestPasswordReset(email);
      setSentTo(email.trim());
    } catch (e) {
      setError(authErrorMessage(e as { message?: string; code?: string }));
    } finally {
      setSending(false);
    }
  }

  if (sentTo) return <EmailCodeScreen email={sentTo} purpose="recovery" onBack={() => setSentTo(null)} />;

  return (
    <Screen
      title="비밀번호 찾기"
      subtitle="가입한 이메일을 입력하면 비밀번호를 다시 정할 수 있는 숫자 6자리를 보내드려요."
      onBack={back}
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          <Button title="숫자 받기" onPress={handleSend} loading={sending} />
        </>
      }>
      <TextField
        label="이메일"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
        onSubmitEditing={handleSend}
      />
    </Screen>
  );
}
