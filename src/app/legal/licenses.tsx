import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CARD } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import data from '@/features/legal/licenses.json';
import { REGION_DATA_CREDIT } from '@/features/location/api';
import { useThemeColors } from '@/theme/theme-view';

/**
 * 설정 > 오픈소스 라이선스. 줄을 누르면 저작권 표시와 라이선스 원문이 펼쳐집니다.
 * 목록은 `node scripts/build-licenses.mjs` 로 만듭니다 (패키지를 바꾼 뒤 다시 실행).
 */
export default function LicensesScreen() {
  const router = useRouter();
  const colors = useThemeColors();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <Screen
      title="오픈소스 라이선스"
      subtitle="이 앱은 아래 오픈소스와 글꼴을 사용해요. 이름을 누르면 라이선스 원문을 볼 수 있어요."
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
      <View className={`overflow-hidden ${CARD}`}>
        {data.items.map((item) => {
          const key = `${item.name}@${item.version}`;
          const expanded = open === key;
          return (
            <View key={key} className="border-b border-line last:border-b-0">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                aria-expanded={expanded}
                onPress={() => setOpen(expanded ? null : key)}
                className="min-h-12 flex-row items-center gap-3 px-4 py-3 active:bg-field">
                <View className="flex-1">
                  <Text className="text-base text-fg">{item.name}</Text>
                  <Text className="text-sm text-muted">
                    {[item.version, item.license].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.subtle} />
              </Pressable>
              {expanded ? (
                <Text selectable className="px-4 pb-4 text-xs leading-5 text-muted">
                  {data.texts[item.text]}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
      <Text className="text-sm leading-5 text-muted">{REGION_DATA_CREDIT}</Text>
    </Screen>
  );
}
