import Svg, { G, Path } from 'react-native-svg';

import { APP_NAME, BRAND, LOGO, PIN_HEART_PATH, PIN_PATH, WORD_PATH } from '@/features/brand/paths';
import { useThemeStore } from '@/stores/theme-store';

/**
 * 하트 지도 핀 + "반할지도" 손글씨 가로 로고. 벡터라 어떤 크기에서도 선명하고, 색은 현재 테마의 브랜드 색을 따릅니다.
 * 원본: assets/brand/wordmark.svg (앱 아이콘 원본은 assets/brand/icon.svg)
 */
export function BrandLogo({ width = 180 }: { width?: number }) {
  const colors = BRAND[useThemeStore((s) => s.themeId)] ?? BRAND.dark;
  return (
    <Svg
      accessibilityLabel={APP_NAME}
      width={width}
      height={(width * LOGO.height) / LOGO.width}
      viewBox={`0 0 ${LOGO.width} ${LOGO.height}`}
      style={{ alignSelf: 'center' }}>
      <G transform={LOGO.pin}>
        <Path d={PIN_PATH} fill={colors.pin} />
        <Path d={PIN_HEART_PATH} fill={colors.pinHeart} />
      </G>
      <Path transform={LOGO.word} d={WORD_PATH} fill={colors.word} stroke={colors.word} strokeWidth={1.7} />
    </Svg>
  );
}
