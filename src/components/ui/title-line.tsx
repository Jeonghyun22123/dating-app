import Svg, { Path } from 'react-native-svg';

import { SCRIBBLE_PATH } from '@/features/brand/paths';
import { useThemeColors } from '@/theme/theme-view';

/** 큰 제목 아래에 손으로 그은 듯한 밑줄 (표지의 밑줄과 같은 모양) */
export function TitleLine() {
  const colors = useThemeColors();
  return (
    <Svg aria-hidden width={92} height={12} viewBox="30 113 122 18">
      <Path
        d={SCRIBBLE_PATH}
        fill="none"
        stroke={colors.brandText}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.8}
      />
    </Svg>
  );
}
