import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { BirthDateInput } from '@/features/identity/adult-verification';
import type { GenderChoice } from '@/features/preferences/api';
import type { MbtiDraft } from '@/features/profile/mbti-picker';
import type { Gender, Purpose } from '@/types/db';

/** 프로필을 만들기 전까지 모아 두는 가입 답변 */
type Answers = {
  gender: Gender | null;
  birth: BirthDateInput;
  nickname: string;
  purpose: Purpose | null;
  hobbies: string[];
  mbti: MbtiDraft;
  prefGender: GenderChoice | null;
};

type OnboardingState = Answers & {
  /** 이 답변을 쓴 계정. 다른 계정으로 로그인하면 버립니다 */
  userId: string | null;
  /** 지금 보고 있는 질문 번호 (questions/index.ts 의 순서) */
  step: number;
  /** 프로필을 저장하는 중 (이 동안 뒤로 가기를 막습니다) */
  saving: boolean;
  /** 기기에 저장된 답변을 읽어 왔는지 */
  hydrated: boolean;
  /** 이 계정의 답변을 이어서 씁니다. 다른 계정의 답변이 남아 있으면 처음부터 시작합니다. */
  begin: (userId: string) => void;
  answer: (answers: Partial<Answers>) => void;
  /** from 번 질문에 아직 머물러 있을 때만 다음으로 (두 번 눌러도 한 칸만 넘어가도록) */
  advance: (from: number) => void;
  goTo: (step: number) => void;
  setSaving: (saving: boolean) => void;
  reset: () => void;
};

const EMPTY = {
  userId: null,
  step: 0,
  gender: null,
  birth: { year: '', month: '', day: '' },
  nickname: '',
  purpose: null,
  hobbies: [],
  mbti: [null, null, null, null],
  prefGender: null,
};

/**
 * 가입 답변. 앱을 껐다 켜도 하던 질문부터 이어지도록 이 기기에만 저장하고,
 * 프로필이 만들어지거나 로그아웃하면 지웁니다.
 */
export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      saving: false,
      hydrated: false,
      begin: (userId) => {
        if (get().userId !== userId) set({ ...EMPTY, userId });
      },
      answer: (answers) => set(answers),
      advance: (from) => {
        if (get().step === from) set({ step: from + 1 });
      },
      goTo: (step) => set({ step }),
      setSaving: (saving) => set({ saving }),
      reset: () => set({ ...EMPTY, saving: false }),
    }),
    {
      name: 'onboarding-draft',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ userId, step, gender, birth, nickname, purpose, hobbies, mbti, prefGender }) => ({
        userId,
        step,
        gender,
        birth,
        nickname,
        purpose,
        hobbies,
        mbti,
        prefGender,
      }),
      // 웹 정적 빌드(서버 렌더링) 중에는 저장소가 없으므로 건너뜁니다.
      skipHydration: typeof window === 'undefined',
      onRehydrateStorage: () => () => useOnboardingStore.setState({ hydrated: true }),
    },
  ),
);
