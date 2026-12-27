import { create } from 'zustand';

type DraftState = {
  /** 매칭 id → 아직 보내지 않은 글 */
  drafts: Record<string, string>;
  setDraft: (matchId: string, text: string) => void;
  clearDrafts: () => void;
};

/**
 * 채팅방마다 작성 중인 글. 방을 나갔다 돌아와도 남도록 화면 밖에 둡니다.
 * 기기에 저장하지 않고 메모리에만 두며, 로그아웃하거나 앱을 끄면 사라집니다.
 */
export const useDraftStore = create<DraftState>((set) => ({
  drafts: {},
  setDraft: (matchId, text) =>
    set((state) => {
      const { [matchId]: _old, ...rest } = state.drafts;
      return { drafts: text ? { ...rest, [matchId]: text } : rest };
    }),
  clearDrafts: () => set({ drafts: {} }),
}));
