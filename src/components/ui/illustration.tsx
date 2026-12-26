import { Image } from 'expo-image';
import { View } from 'react-native';

import { useThemeColors } from '@/theme/theme-view';

// 표지 그림에서 잘라 낸 장면. 밝은 테마는 낮, 어두운 테마는 밤 그림을 씁니다.
const ART = {
  /** 카페에 앉은 두 사람 */
  couple: {
    ratio: 652 / 374,
    day: require('../../../assets/illustrations/couple-day.webp'),
    night: require('../../../assets/illustrations/couple-night.webp'),
  },
  /** 탁자 위의 동네 지도와 하트 핀 */
  map: {
    ratio: 350 / 160,
    day: require('../../../assets/illustrations/map-day.webp'),
    night: require('../../../assets/illustrations/map-night.webp'),
  },
};

/** 장식용 그림 (화면 읽기 프로그램은 건너뜁니다). width 는 숫자(px)나 '100%' */
export function Illustration({ name, width = '100%' }: { name: keyof typeof ART; width?: number | '100%' }) {
  const { dark } = useThemeColors();
  const art = ART[name];
  return (
    <View
      aria-hidden
      pointerEvents="none"
      className="self-center overflow-hidden rounded-3xl"
      style={{ width, aspectRatio: art.ratio }}>
      <Image source={dark ? art.night : art.day} contentFit="cover" style={{ flex: 1 }} />
    </View>
  );
}
