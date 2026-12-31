import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type IntroTextState = {
  userId: string | null;
  /** 회원이 직접 쓰거나 고치는 중인 소개. null 이면 아직 손대지 않은 것입니다 */
  text: string | null;
  write: (userId: string, text: string) => void;
  clear: () => void;
};

/** 쓰다 만 소개 글. 앱을 껐다 켜도 이어 쓸 수 있게 이 기기에만 두고, 저장하거나 로그아웃하면 지웁니다. */
export const useIntroTextStore = create<IntroTextState>()(
  persist(
    (set) => ({
      userId: null,
      text: null,
      write: (userId, text) => set({ userId, text }),
      clear: () => set({ userId: null, text: null }),
    }),
    {
      name: 'intro-text',
      storage: createJSONStorage(() => AsyncStorage),
      // 웹 정적 빌드(서버 렌더링) 중에는 저장소가 없으므로 건너뜁니다.
      skipHydration: typeof window === 'undefined',
    },
  ),
);
