import { View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { useThemeColors } from '@/theme/theme-view';

/** 셀카 카메라 위의 얼굴 안내선: 얼굴 자리만 밝게 남기고 둘레를 어둡게 덮습니다. 찍힌 사진에는 들어가지 않습니다. */
export function FaceGuide() {
  const colors = useThemeColors();
  return (
    <View
      testID="face-guide"
      pointerEvents="none"
      aria-hidden
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      {/* 카메라 화면과 같은 3:4 비율 */}
      <Svg width="100%" height="100%" viewBox="0 0 300 400">
        <Path
          fill={colors.ink}
          fillOpacity={0.5}
          fillRule="evenodd"
          d="M0 0H300V400H0Z M150 62A92 122 0 1 0 150 306A92 122 0 1 0 150 62Z"
        />
        <Ellipse
          cx={150}
          cy={184}
          rx={92}
          ry={122}
          fill="none"
          stroke="#ffffff"
          strokeWidth={2.5}
          strokeDasharray="9 7"
        />
      </Svg>
    </View>
  );
}
