/**
 * 결이 로고의 선 데이터 (한 곳에서만 관리합니다).
 * 원본 그림과 앱 아이콘 PNG 는 이 데이터로 만듭니다: `node scripts/build-brand.mjs`
 * len 은 선 길이(펜으로 그리는 애니메이션에 사용)이고, 같은 스크립트가 계산해 알려줍니다.
 */

/** 앱 이름 (화면·알림 문구에 씁니다) */
export const APP_NAME = '결이';
export const APP_NAME_EN = 'GYEORI';

/** 브랜드 색 (테마별). 표지와 로고에 씁니다. 테마 id 는 저장된 설정과 맞아야 하므로 바꾸지 않습니다. */
export const BRAND = {
  white: { bg: '#faf7f2', ink: '#c2552f' },
  dark: { bg: '#161310', ink: '#e8805c' },
  blackpink: { bg: '#000000', ink: '#ff8a65' },
} as const;

/**
 * 결이 마크: 720 x 290 상자, 선 굵기 30
 * - "결" 의 받침 ㄹ 을 물결(나뭇결)처럼 이어 그리고, 그 선이 "이" 아래까지 흘러갑니다.
 * - "이" 의 ㅇ 자리는 하트입니다. 두 사람의 결이 맞닿는 순간이라는 뜻이에요.
 */
export const MARK_STROKE = 30;
export const MARK_PATHS: { d: string; len: number; heart?: 'big' | 'small' }[] = [
  { d: 'M24 24H164Q190 24 190 50V142', len: 275 }, // ㄱ
  { d: 'M300 12V152', len: 140 }, // ㅕ 기둥
  { d: 'M232 58H300', len: 68 }, // ㅕ 위 획
  { d: 'M232 108H300', len: 68 }, // ㅕ 아래 획
  // 받침 ㄹ: 물결처럼 굽이치다 오른쪽 끝까지 흘러가는 선
  {
    d: 'M40 174H262Q306 174 306 201Q306 228 262 228H84Q40 228 40 255Q40 282 84 282H700',
    len: 1250,
  },
  {
    // ㅇ 자리의 하트
    d: 'M500 206C460 168 410 128 410 84C410 44 436 20 468 20C486 20 498 32 500 60C502 32 514 20 532 20C564 20 590 44 590 84C590 128 540 168 500 206Z',
    len: 620,
    heart: 'big',
  },
  { d: 'M664 14V226', len: 212 }, // ㅣ
];
/** 하트가 두근거릴 때 중심점 */
export const HEART_CENTERS = { big: [500, 113] } as const;

/** GYEORI 글자: 높이 100 상자, 선 굵기 16 */
export const WORD_STROKE = 16;
export const WORD_WIDTH = 576;
export const WORD_LETTERS: { d: string; x: number; len: number }[] = [
  { d: 'M91 22A50 50 0 1 0 100 50H58', x: 0, len: 327 }, // G
  { d: 'M0 0L42 50L84 0M42 50V100', x: 130, len: 181 }, // Y
  { d: 'M68 0H0V100H68M0 50H58', x: 244, len: 294 }, // E
  { d: 'M50 0A50 50 0 1 1 49.99 0Z', x: 342, len: 315 }, // O
  { d: 'M0 100V0H44A26 26 0 0 1 44 52H0M40 52L74 100', x: 472, len: 329 }, // R
  { d: 'M0 0V100', x: 576, len: 100 }, // I
];

/** 표지 그림 배치: 마크 아래에 글자 (글자 폭 = 마크의 70%) */
export const COVER = {
  viewBox: '-24 -24 768 496',
  wordScale: (720 * 0.7) / WORD_WIDTH,
  wordX: (720 - 720 * 0.7) / 2,
  wordY: 290 + 80,
};
