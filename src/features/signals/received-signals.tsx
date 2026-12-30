import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SectionTitle } from '@/components/ui/section-title';
import { Text } from '@/components/ui/text';
import { formatTime } from '@/features/chat/api';
import { SafetySheet } from '@/features/safety/safety-sheet';
import { useThemeColors } from '@/theme/theme-view';

import { dropSignal, respondSignal, type ReceivedSignal } from './api';

export function SignalCard({ signal, myId }: { signal: ReceivedSignal; myId: string }) {
  const router = useRouter();
  const colors = useThemeColors();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [safetyOpen, setSafetyOpen] = useState(false);

  async function respond(accept: boolean) {
    setError(null);
    setBusy(accept ? 'accept' : 'decline');
    try {
      const matchId = await respondSignal(signal.sender_id, accept);
      if (matchId) router.push(`/chat/${matchId}`);
    } catch {
      setError('처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
      setBusy(null);
    }
  }

  return (
    <Card>
      <View className="flex-row items-center gap-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${signal.nickname}님 프로필 보기`}
          onPress={() => router.push(`/user/${signal.sender_id}`)}>
          <Avatar url={signal.photoUrl} name={signal.nickname} size={48} />
        </Pressable>
        <View className="flex-1">
          <Text className="text-base font-semibold text-fg">
            {signal.nickname}, {signal.age}
          </Text>
          <Text className="text-sm text-muted">
            {signal.neighborhood_name} · {formatTime(signal.sent_at)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${signal.nickname}님 신고 또는 차단`}
          onPress={() => setSafetyOpen(true)}
          // 아이콘(22) 위치는 그대로 두고 누르는 영역만 44×44 로 넓힙니다.
          style={{ marginHorizontal: -11 }}
          className="h-11 w-11 items-center justify-center">
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.muted} />
        </Pressable>
      </View>

      <View className="rounded-2xl bg-brand-50 px-4 py-3">
        <Text className="text-base leading-6 text-fg">{signal.message}</Text>
      </View>

      {error ? <Text className="text-sm text-danger">{error}</Text> : null}
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button
            title="거절"
            variant="secondary"
            onPress={() => respond(false)}
            loading={busy === 'decline'}
            disabled={busy !== null}
          />
        </View>
        <View className="flex-[2]">
          <Button
            title="수락하고 대화하기"
            onPress={() => respond(true)}
            loading={busy === 'accept'}
            disabled={busy !== null}
          />
        </View>
      </View>

      <SafetySheet
        visible={safetyOpen}
        onClose={() => setSafetyOpen(false)}
        myId={myId}
        target={{ id: signal.sender_id, nickname: signal.nickname }}
        onRemoved={() => dropSignal(signal.sender_id)}
      />
    </Card>
  );
}

/**
 * 채팅 탭 위쪽의 "받은 시그널". 대화 목록이 밀리지 않도록 맨 위 하나만 펼치고 나머지는 모두 보기로 넘깁니다.
 * 없으면 아무것도 그리지 않습니다.
 */
export function ReceivedSignals({ signals, myId }: { signals: ReceivedSignal[]; myId: string }) {
  const router = useRouter();
  if (signals.length === 0) return null;
  return (
    <View className="gap-2">
      <View className="min-h-11 flex-row items-center justify-between">
        <SectionTitle>{`받은 시그널 ${signals.length}`}</SectionTitle>
        {signals.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`받은 시그널 ${signals.length}개 모두 보기`}
            onPress={() => router.push('/signals')}
            className="-mr-3 h-11 justify-center rounded-2xl px-3 active:bg-field">
            <Text className="text-sm font-semibold text-brand-600">모두 보기</Text>
          </Pressable>
        ) : null}
      </View>
      <SignalCard key={signals[0].sender_id} signal={signals[0]} myId={myId} />
    </View>
  );
}
