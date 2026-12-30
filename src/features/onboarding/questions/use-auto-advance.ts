import { useEffect, useRef } from 'react';

import { useOnboardingStore } from '@/stores/onboarding-store';

/** 고른 답이 표시되는 것을 눈으로 확인할 만큼만 기다립니다 (ms) */
const BEAT_MS = 280;

/** 답을 고르면 잠깐 뒤 다음 질문으로 넘어갑니다. 그 사이 다른 답을 고르면 다시 셉니다. */
export function useAutoAdvance(step: number) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => useOnboardingStore.getState().advance(step), BEAT_MS);
  };
}
