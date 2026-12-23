import { MARK_PATHS } from '@/features/brand/paths';

/** 표지 애니메이션 시간표 (웹과 휴대폰 앱이 같이 씁니다): 빛이 떠오르며 하트를 그림 → 이름 → 소개 문구 */
export const DRAW_MS = 800;
export const STAGGER_MS = 250;
export const DRAW_END = DRAW_MS + STAGGER_MS * (MARK_PATHS.length - 1);
/** 이름이 나타나기 시작하는 때 */
export const WORD_AT = 850;
/** 소개 문구가 나타나기 시작하는 때 */
export const TAG_AT = 1200;
