import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type NoneNoticeState = {
  /** "오늘은 맞는 사람을 찾지 못했어요" 안내를 마지막으로 확인한 날 */
  seenDay: string | null;
  markSeen: (day: string) => void;
};

/** 한국 날짜 (예: 2027-01-01). 서버도 한국 시간 자정에 하루를 바꿉니다. */
export const todayKey = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** 홈의 안내를 확인했는지는 이 기기에만 기억합니다. */
export const useNoneNoticeStore = create<NoneNoticeState>()(
  persist(
    (set) => ({
      seenDay: null,
      markSeen: (seenDay) => set({ seenDay }),
    }),
    {
      name: 'none-notice',
      storage: createJSONStorage(() => AsyncStorage),
      // 웹 정적 빌드(서버 렌더링) 중에는 저장소가 없으므로 건너뜁니다.
      skipHydration: typeof window === 'undefined',
    },
  ),
);
