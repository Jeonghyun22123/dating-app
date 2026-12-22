import type { ViewStyle } from 'react-native';

/**
 * 웹에서 끌거나 누르는 동안 글자가 선택(파란 블록)되지 않게 합니다.
 * React Native 의 스타일 타입에는 userSelect 가 없어서 여기서 한 번만 형 변환합니다. 앱(iOS·Android)에서는 무시됩니다.
 */
export const noSelect = { userSelect: 'none' } as ViewStyle;
