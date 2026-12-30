import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { ErrorText, Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import {
  authErrorMessage,
  EMAIL_CODE_LENGTH,
  type EmailCodePurpose,
  resendEmailCode,
  verifyEmailCode,
} from '@/lib/auth';

/** Supabase 가 같은 주소로 메일을 다시 보내 주는 최소 간격 (초) */
const RESEND_WAIT = 60;

type Props = {
  email: string;
  purpose: EmailCodePurpose;
  onBack: () => void;
};

/**
 * 메일로 받은 숫자 6자리 입력 (가입 인증, 비밀번호 재설정 공용).
 * 다 입력하면 바로 확인하고, 맞으면 로그인 상태가 되어 _layout 이 다음 화면(가입 질문, 새 비밀번호)으로 보냅니다.
 */
export function EmailCodeScreen({ email, purpose, onBack }: Props) {
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(false);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // 메일 앱에 다녀오는 동안 타이머가 멈춰도 맞도록, 남은 초 대신 끝나는 시각을 기억합니다.
  const [resendAt, setResendAt] = useState(() => Date.now() + RESEND_WAIT * 1000);
  const [now, setNow] = useState(() => Date.now());
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  async function check(value: string) {
    setChecking(true);
    try {
      await verifyEmailCode(email, value, purpose);
    } catch (e) {
      setError(authErrorMessage(e as { message?: string; code?: string }));
      setCode('');
      inputRef.current?.focus();
    } finally {
      setChecking(false);
    }
  }

  function handleChange(text: string) {
    if (checking) return;
    // 메일에서 복사해 붙여넣으면 빈칸이 섞일 수 있으므로 숫자만 남깁니다.
    const next = text.replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH);
    setCode(next);
    if (next) {
      setError(null);
      setNotice(null);
    }
    if (next.length === EMAIL_CODE_LENGTH && next !== code) check(next);
  }

  async function handleResend() {
    setError(null);
    setNotice(null);
    setSending(true);
    try {
      await resendEmailCode(email, purpose);
      setCode('');
      setNotice('새 메일을 보냈어요. 가장 최근에 온 메일의 숫자를 입력해 주세요.');
      setResendAt(Date.now() + RESEND_WAIT * 1000);
      setNow(Date.now());
    } catch (e) {
      setError(authErrorMessage(e as { message?: string; code?: string }));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen
      title="메일함을 확인해 주세요"
      subtitle={`${email} 로 보낸 숫자 ${EMAIL_CODE_LENGTH}자리를 입력해 주세요.`}
      onBack={onBack}>
      <View className="gap-3">
        <View>
          <View aria-hidden className="flex-row gap-2">
            {Array.from({ length: EMAIL_CODE_LENGTH }, (_, index) => {
              const active = focused && !checking && index === Math.min(code.length, EMAIL_CODE_LENGTH - 1);
              return (
                <View
                  key={index}
                  className={`h-16 flex-1 items-center justify-center rounded-2xl border bg-card ${active ? 'border-brand-500' : 'border-line'} ${checking ? 'opacity-50' : ''}`}>
                  <Text className="text-2xl font-bold text-fg">{code[index] ?? ''}</Text>
                </View>
              );
            })}
          </View>
          {/* 실제 입력칸은 하나입니다. 글자를 투명하게 해서 칸 위에 겹쳐 두면 붙여넣기와 자동 완성이 그대로 됩니다 */}
          <TextInput
            ref={inputRef}
            autoFocus
            accessibilityLabel={`메일로 받은 숫자 ${EMAIL_CODE_LENGTH}자리`}
            value={code}
            onChangeText={handleChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            inputMode="numeric"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            caretHidden
            className="absolute inset-0 text-base outline-none"
            style={{ color: 'transparent', backgroundColor: 'transparent' }}
          />
        </View>
        {checking ? <Text className="text-sm text-muted">확인하고 있어요…</Text> : null}
        <ErrorText>{error}</ErrorText>
        {notice ? <Text className="text-sm leading-5 text-success">{notice}</Text> : null}
      </View>
      <View className="gap-3">
        <Button
          title={wait > 0 ? `${wait}초 뒤에 다시 보낼 수 있어요` : '메일 다시 보내기'}
          variant="secondary"
          onPress={handleResend}
          loading={sending}
          disabled={wait > 0 || checking}
        />
        <Text className="text-sm leading-5 text-muted">
          {purpose === 'signup'
            ? '메일이 보이지 않으면 스팸함을 확인해 주세요. 주소를 잘못 적었다면 뒤로 가서 고칠 수 있어요. 이미 가입된 이메일이라면 메일이 오지 않아요.'
            : '메일이 보이지 않으면 스팸함을 확인해 주세요. 가입한 이메일이 아니면 메일이 가지 않아요.'}
        </Text>
      </View>
    </Screen>
  );
}
