import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CARD } from '@/components/ui/card';
import { Illustration } from '@/components/ui/illustration';
import { Screen, TAB_EDGES } from '@/components/ui/screen';
import { ChatListSkeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { formatTime, prefetchMessages, useMatches, type MatchSummary } from '@/features/chat/api';
import { useReceivedSignals } from '@/features/signals/api';
import { ReceivedSignals } from '@/features/signals/received-signals';
import { LikesTeaser } from '@/features/likes/likes-teaser';
import { useAuthStore } from '@/stores/auth-store';

/** 대화를 미리 받아 둘 채팅방 수 (목록 위쪽부터) */
const PREFETCH_ROOMS = 5;

function MatchRow({ match, myId, onPress }: { match: MatchSummary; myId?: string; onPress: () => void }) {
  const preview = !match.is_active
    ? '대화가 종료되었어요'
    : match.last_message
      ? `${match.last_sender_id === myId ? '나: ' : ''}${match.last_message}`
      : '새로운 인연이에요. 먼저 인사해 보세요.';
  const unread = match.unread_count > 0;

  return (
    // 사진이든 이름이든 줄 어디를 눌러도 채팅방이 열립니다. (프로필은 채팅방 안에서 봅니다)
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${match.nickname}님과의 대화`}
      onPressIn={() => prefetchMessages(match.match_id)}
      onPress={onPress}
      className={`flex-row items-center gap-3 p-3 active:bg-field ${CARD}`}>
      <Avatar url={match.photoUrl} name={match.nickname} />
      <View className="flex-1 gap-1">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-base font-semibold text-fg">{match.nickname}</Text>
          <Text className="text-xs text-subtle">{formatTime(match.last_message_at ?? match.matched_at)}</Text>
        </View>
        <View className="flex-row items-center justify-between gap-2">
          <Text
            numberOfLines={1}
            className={`flex-1 text-sm ${unread ? 'font-semibold text-fg' : 'text-muted'}`}>
            {preview}
          </Text>
          {unread ? (
            <View className="min-w-5 items-center rounded-full bg-brand-500 px-1.5 py-0.5">
              <Text className="text-xs font-bold text-white">
                {match.unread_count > 99 ? '99+' : match.unread_count}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function MatchesScreen() {
  const router = useRouter();
  const myId = useAuthStore((s) => s.session?.user.id);
  const matches = useMatches();
  const { refetch } = matches;
  const signals = useReceivedSignals();
  const { refetch: refetchSignals } = signals;
  const received = signals.data ?? [];
  const signalsFailed = signals.isError && !signals.data;

  // 이 탭으로 돌아올 때마다 목록을 새로 받아옵니다 (실시간 연결이 끊겼던 경우 대비).
  useFocusEffect(
    useCallback(() => {
      refetch();
      refetchSignals();
    }, [refetch, refetchSignals]),
  );

  // 자주 여는 위쪽 채팅방의 대화를 미리 받아, 들어갔을 때 바로 보이게 합니다.
  const firstRooms = (matches.data ?? [])
    .slice(0, PREFETCH_ROOMS)
    .map((match) => match.match_id)
    .join();
  useEffect(() => {
    if (firstRooms) firstRooms.split(',').forEach(prefetchMessages);
  }, [firstRooms]);

  return (
    <Screen title="채팅" edges={TAB_EDGES}>
      <LikesTeaser />
      {myId ? <ReceivedSignals signals={received} myId={myId} /> : null}
      {/* 채팅 목록도 함께 실패했으면 아래 안내 하나로 합쳐서 보여줍니다 */}
      {signalsFailed && !matches.isError ? (
        <Card>
          <View className="gap-1">
            <Text className="text-base font-semibold text-fg">받은 시그널을 불러오지 못했어요</Text>
            <Text className="text-sm leading-5 text-muted">
              새로 온 시그널이 있을 수 있어요. 다시 시도해 확인해 주세요.
            </Text>
          </View>
          <Button
            title="다시 시도"
            variant="secondary"
            onPress={() => refetchSignals()}
            loading={signals.isFetching}
          />
        </Card>
      ) : null}
      {matches.isPending ? (
        <ChatListSkeleton />
      ) : matches.isError ? (
        <View className="gap-4 py-16">
          <Text className="text-center text-base text-muted">
            {signalsFailed
              ? '채팅 목록과 받은 시그널을 불러오지 못했어요.'
              : '채팅 목록을 불러오지 못했어요.'}
          </Text>
          <Button
            title="다시 시도"
            variant="secondary"
            onPress={() => {
              refetch();
              if (signalsFailed) refetchSignals();
            }}
            loading={matches.isFetching}
          />
        </View>
      ) : matches.data.length === 0 ? (
        // 받은 시그널이 있으면 위에 이미 보여주고 있으므로 빈 화면 안내는 생략합니다.
        received.length > 0 ? null : (
          <View className="gap-2 py-10">
            <View className="mb-4">
              <Illustration name="couple" />
            </View>
            <Text className="text-center text-xl font-bold text-fg">아직 연결된 사람이 없어요</Text>
            <Text className="text-center text-base leading-6 text-muted">
              둘러보기에서 관심을 표현하면, 서로 통했을 때 여기에서 대화할 수 있어요.
            </Text>
          </View>
        )
      ) : (
        <View className="gap-2">
          {matches.data.map((match) => (
            <MatchRow
              key={match.match_id}
              match={match}
              myId={myId}
              onPress={() => router.push(`/chat/${match.match_id}`)}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}
