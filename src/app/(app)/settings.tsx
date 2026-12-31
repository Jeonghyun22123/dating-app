import Ionicons from '@expo/vector-icons/Ionicons';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Platform, Pressable, Switch, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { SectionTitle } from '@/components/ui/section-title';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import {
  NOTIFICATION_ITEMS,
  saveNotificationPrefs,
  useNotificationPrefs,
  type NotificationPrefs,
} from '@/features/settings/api';
import { useInterview } from '@/features/matchmaker/api';
import { formatAgeRange, GENDER_CHOICES, preferencesFromProfile } from '@/features/preferences/api';
import { useMyProfile } from '@/features/profile/api';
import { signOut } from '@/lib/auth';
import { hasPassword, linkedProviders, PROVIDER_LABEL } from '@/features/social/api';
import { useAuthStore } from '@/stores/auth-store';
import { useThemeStore } from '@/stores/theme-store';
import { useThemeColors } from '@/theme/theme-view';
import { hex, THEMES, type Theme } from '@/theme/themes';
import type { Profile } from '@/types/db';
import { REGION_DATA_CREDIT } from '@/features/location/api';

/** 지금 어디서 실행 중인지. 회원이 문의할 때 앱과 웹을 구분하기 위해 버전 옆에 표시합니다. */
function runtimeLabel() {
  if (Platform.OS === 'web') return '웹';
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return '테스트용 Expo Go';
  return Platform.OS === 'ios' ? 'iOS 앱' : 'Android 앱';
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <SectionTitle>{title}</SectionTitle>
      <Card className="overflow-hidden">{children}</Card>
    </View>
  );
}

/** 테마 미리보기: 그 테마의 배경·카드·강조색을 작은 견본으로 보여줍니다 (현재 테마와 무관한 고정 색). */
function ThemeOption({ theme, selected, onPress }: { theme: Theme; selected: boolean; onPress: () => void }) {
  const p = theme.palette;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={`${theme.label} 테마`}
      onPress={onPress}
      className="flex-row items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 active:bg-field">
      <View
        style={{ backgroundColor: hex(p.bg), borderColor: hex(p.line) }}
        className="h-12 w-12 items-center justify-center rounded-xl border">
        <View
          style={{ backgroundColor: hex(p.card) }}
          className="h-7 w-8 items-center justify-center rounded-md">
          <View style={{ backgroundColor: hex(p.brand500) }} className="h-2.5 w-5 rounded-full" />
        </View>
      </View>
      <View className="flex-1">
        <Text className="text-base font-semibold text-fg">{theme.label}</Text>
        <Text className="text-sm text-muted">{theme.description}</Text>
      </View>
      {selected ? <Ionicons name="checkmark-circle" size={24} color={hex(p.brand500)} /> : null}
    </Pressable>
  );
}

function NotificationSection({ userId }: { userId: string }) {
  const colors = useThemeColors();
  const prefs = useNotificationPrefs(userId);
  const [error, setError] = useState<string | null>(null);

  async function toggle(key: keyof NotificationPrefs, value: boolean) {
    if (!prefs.data) return;
    setError(null);
    try {
      await saveNotificationPrefs(userId, { ...prefs.data, [key]: value });
    } catch {
      setError('설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
  }

  return (
    <View className="gap-2">
      <Section title="알림">
        {prefs.isPending ? (
          <View className="px-4 py-3">
            <RowsSkeleton rows={3} />
          </View>
        ) : prefs.isError ? (
          // 개발 참고: DB 에 알림 설정 컬럼이 없을 때도 여기로 옵니다 (supabase_settings.sql 실행 필요).
          <View className="gap-3 px-4 py-4">
            <View className="gap-1">
              <Text className="text-base text-fg">알림 설정을 불러오지 못했어요</Text>
              <Text className="text-sm leading-5 text-muted">
                인터넷 연결을 확인한 뒤 다시 시도해 주세요. 저장해 둔 설정은 바뀌지 않았어요.
              </Text>
            </View>
            <Button
              title="다시 시도"
              variant="secondary"
              onPress={() => prefs.refetch()}
              loading={prefs.isFetching}
            />
          </View>
        ) : (
          NOTIFICATION_ITEMS.map((item) => (
            <View
              key={item.key}
              className="flex-row items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
              <View className="flex-1">
                <Text className="text-base font-semibold text-fg">{item.label}</Text>
                <Text className="text-sm text-muted">{item.description}</Text>
              </View>
              <Switch
                accessibilityLabel={item.label}
                value={prefs.data[item.key]}
                onValueChange={(value) => toggle(item.key, value)}
                trackColor={{ false: colors.line, true: colors.brand }}
                thumbColor="#ffffff"
                // 웹 전용 색 지정 (react-native-web)
                {...({ activeThumbColor: '#ffffff', activeTrackColor: colors.brand } as object)}
              />
            </View>
          ))
        )}
      </Section>
      {error ? <Text className="text-sm text-danger">{error}</Text> : null}
      <Text className="text-sm leading-5 text-subtle">
        푸시 알림은 앱 출시 단계에서 제공될 예정이에요. 지금 고른 설정은 저장되어 그때부터 적용됩니다.
      </Text>
    </View>
  );
}

/** 설정 목록에 보여줄 현재 조건 요약 (예: "여성 · 25세 ~ 35세 · 30km 이내") */
function summarize(profile: Profile) {
  const prefs = preferencesFromProfile(profile);
  const gender = GENDER_CHOICES.find((choice) => choice.value === prefs.gender)?.label ?? '성별 미설정';
  return `${gender} · ${formatAgeRange(prefs.ageMin, prefs.ageMax)} · ${prefs.distanceKm}km 이내`;
}

/** 눌러서 다른 화면으로 가는 한 줄 */
function Row({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="flex-row items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 active:bg-field">
      <Text className={`flex-1 text-base ${danger ? 'text-danger' : 'text-fg'}`}>{label}</Text>
      <Ionicons name="chevron-forward" size={20} color={colors.subtle} />
    </Pressable>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const userId = useAuthStore((s) => s.session?.user.id);
  const user = useAuthStore((s) => s.session?.user);
  const email = user?.email;
  const loginMethods = linkedProviders(user)
    .map((provider) => PROVIDER_LABEL[provider as keyof typeof PROVIDER_LABEL] ?? provider)
    .join(', ');
  const { themeId, setTheme } = useThemeStore();
  const version = Constants.expoConfig?.version ?? '';
  const { data: profile } = useMyProfile();
  const { data: interview } = useInterview(userId);

  return (
    <Screen title="설정" onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}>
      {profile ? (
        <Section title="만남">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="만남 조건"
            onPress={() => router.push('/preferences')}
            className="flex-row items-center gap-3 px-4 py-3 active:bg-field">
            <View className="flex-1">
              <Text className="text-base font-semibold text-fg">만남 조건</Text>
              <Text className="text-sm text-muted">{summarize(profile)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.subtle} />
          </Pressable>
        </Section>
      ) : null}

      <Section title="화면 테마">
        {THEMES.map((theme) => (
          <ThemeOption
            key={theme.id}
            theme={theme}
            selected={themeId === theme.id}
            onPress={() => setTheme(theme.id)}
          />
        ))}
      </Section>

      {userId ? <NotificationSection userId={userId} /> : null}

      <Section title="계정">
        <View className="border-b border-line px-4 py-3">
          <Text className="text-sm text-muted">로그인한 이메일</Text>
          <Text className="text-base text-fg">{email || '이메일 정보 없음'}</Text>
          {loginMethods ? (
            <Text className="mt-1 text-sm text-subtle">로그인 방식: {loginMethods}</Text>
          ) : null}
        </View>
        {/* 간편가입만 한 계정은 비밀번호가 없어서 변경 메뉴를 숨깁니다 */}
        {hasPassword(user) ? (
          <Row label="비밀번호 변경" onPress={() => router.push('/change-password')} />
        ) : null}
        <Row label="회원 탈퇴" onPress={() => router.push('/delete-account')} danger />
      </Section>

      <Section title="약관 및 정책">
        {/* DB 에 아직 기능이 없으면 null 이라 숨깁니다 */}
        {interview ? (
          <Row
            label={interview.consent ? 'AI 사용 (켜짐)' : 'AI 사용 (꺼짐)'}
            onPress={() => router.push('/ai-consent')}
          />
        ) : null}
        <Row label="이용약관" onPress={() => router.push('/legal/terms')} />
        <Row label="개인정보 수집·이용 안내" onPress={() => router.push('/legal/privacy')} />
        <Row label="위치정보 이용약관" onPress={() => router.push('/legal/location')} />
        <Row label="오픈소스 라이선스" onPress={() => router.push('/legal/licenses')} />
      </Section>
      <Button title="로그아웃" variant="secondary" onPress={signOut} />

      <Text className="text-center text-sm text-subtle">
        {version ? `버전 ${version} (${runtimeLabel()})` : runtimeLabel()}
      </Text>
      <Text className="text-center text-xs leading-4 text-subtle">{REGION_DATA_CREDIT}</Text>
    </Screen>
  );
}
