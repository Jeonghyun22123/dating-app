import { useRouter } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { useReceivedSignals } from '@/features/signals/api';
import { SignalCard } from '@/features/signals/received-signals';
import { useAuthStore } from '@/stores/auth-store';
import { useThemeColors } from '@/theme/theme-view';

/** 받은 시그널 모두 보기 (채팅 탭에는 맨 위 하나만 보여줍니다) */
export default function SignalsScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const myId = useAuthStore((s) => s.session?.user.id);
  const signals = useReceivedSignals();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/matches'));

  return (
    <Screen
      title="받은 시그널"
      subtitle="수락하면 바로 대화가 시작돼요. 거절은 상대에게 알려지지 않아요."
      onBack={back}>
      {signals.data && myId ? (
        signals.data.length > 0 ? (
          signals.data.map((signal) => <SignalCard key={signal.sender_id} signal={signal} myId={myId} />)
        ) : (
          <View className="gap-4 py-16">
            <Text className="text-center text-base text-muted">답하지 않은 시그널이 없어요.</Text>
            <Button title="채팅으로 돌아가기" variant="secondary" onPress={back} />
          </View>
        )
      ) : signals.isError ? (
        <View className="gap-4 py-16">
          <Text className="text-center text-base text-muted">받은 시그널을 불러오지 못했어요.</Text>
          <Button
            title="다시 시도"
            variant="secondary"
            onPress={() => signals.refetch()}
            loading={signals.isFetching}
          />
        </View>
      ) : (
        <ActivityIndicator color={colors.brand} />
      )}
    </Screen>
  );
}
