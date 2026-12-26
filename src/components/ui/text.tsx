import type { ComponentProps } from 'react';
import { Text as NativeText } from 'react-native';

/**
 * 앱 공통 글자. 아이폰은 기본값이면 한글을 단어 중간에서도 줄바꿈하므로("모두 봤어/요")
 * 단어 단위로 끊게 합니다. 웹은 global.css 의 word-break 가 같은 일을 합니다.
 */
export function Text(props: ComponentProps<typeof NativeText>) {
  return <NativeText lineBreakStrategyIOS="hangul-word" {...props} />;
}
