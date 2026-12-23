import Svg, { G, Path } from 'react-native-svg';

import {
  APP_NAME,
  BRAND,
  LOGO,
  MARK_PATHS,
  MARK_STROKE,
  WORD_PATHS,
  WORD_STROKE,
} from '@/features/brand/paths';
import { useThemeStore } from '@/stores/theme-store';

/**
 * 하트 + "피데라" 가로 로고. 선으로 그린 벡터라 어떤 크기에서도 선명하고, 색은 현재 테마의 브랜드 색을 따릅니다.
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
      style={{ alignSelf: 'center', marginTop: 16, marginBottom: 12 }}>
      <G transform={LOGO.mark} fill="none" strokeWidth={MARK_STROKE} strokeLinecap="round">
        {MARK_PATHS.map((path) => (
          <Path key={path.d} d={path.d} stroke={colors[path.tone]} />
        ))}
      </G>
      <G
        transform={LOGO.word}
        fill="none"
        stroke={colors.word}
        strokeWidth={WORD_STROKE}
        strokeLinecap="round"
        strokeLinejoin="round">
        {WORD_PATHS.map((d) => (
          <Path key={d} d={d} />
        ))}
      </G>
    </Svg>
  );
}
