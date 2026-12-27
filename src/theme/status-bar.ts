import { useEffect } from 'react';
import { create } from 'zustand';

import { useThemeColors } from './theme-view';

/** 화면을 검게 덮는 창(사진 크게 보기)이 몇 개 열려 있는지 */
const useDarkCoverStore = create<{ count: number }>(() => ({ count: 0 }));

/**
 * 상단 상태바(시계·배터리) 글자색. 휴대폰의 라이트/다크 설정이 아니라 앱 테마를 따릅니다.
 * 앱(네이티브)에서는 화면 묶음(Stack)이 상태바를 정하는데, 값을 주지 않으면 휴대폰 설정을 따라가서
 * 다크 모드 휴대폰 + 밝은 테마일 때 글자가 보이지 않습니다. 그래서 Stack 마다 이 값을 넘깁니다.
 */
export function useStatusBarStyle(): 'light' | 'dark' {
  const { dark } = useThemeColors();
  const covered = useDarkCoverStore((s) => s.count > 0);
  return dark || covered ? 'light' : 'dark';
}

/** 검은 배경으로 덮는 창이 열려 있는 동안 상태바 글자를 밝게 합니다. */
export function useDarkCover(open: boolean) {
  useEffect(() => {
    if (!open) return;
    useDarkCoverStore.setState((s) => ({ count: s.count + 1 }));
    return () => useDarkCoverStore.setState((s) => ({ count: s.count - 1 }));
  }, [open]);
}
