/**
 * 화면 테마 정의.
 * 색은 "R G B" 숫자 세 개로 적습니다 (Tailwind 가 투명도를 붙일 수 있는 형식).
 * 화면 코드에서는 색 이름 대신 역할 이름을 씁니다:
 *   bg-bg 배경 · bg-card 카드/입력창 · bg-field 옅은 채움 · border-line 테두리
 *   text-fg 본문 · text-muted 보조 글자 · text-subtle 흐린 글자 · brand-* 강조색 · text-danger 오류 · text-success 완료
 * 테마를 추가하려면 아래 THEMES 에 항목을 하나 더 넣으면 됩니다.
 */
export type ThemeId = 'white' | 'dark' | 'blackpink';

type Palette = {
  bg: string;
  card: string;
  field: string;
  line: string;
  fg: string;
  muted: string;
  subtle: string;
  /** 강조색 단계. 500 이 버튼 색, 600/700 은 글자·눌림 색, 50/100/300 은 옅은 배경 */
  brand50: string;
  brand100: string;
  brand300: string;
  brand500: string;
  brand600: string;
  brand700: string;
  /** 오류·탈퇴처럼 주의가 필요한 글자 */
  danger: string;
  /** 저장 완료, 하트 받음 같은 긍정 글자 */
  success: string;
};

export type Theme = {
  id: ThemeId;
  label: string;
  description: string;
  /** 어두운 테마면 상단 상태바 글자를 밝게 합니다 */
  dark: boolean;
  palette: Palette;
};

// 피데라 브랜드 색: 따뜻한 크림·숯색 바탕에 테라코타(구운 흙빛) 강조색. 새벽빛처럼 편안하고 따뜻한 느낌을 냅니다.
// 테마 id 는 기기에 저장된 설정과 맞아야 하므로 이름(label)만 바꾸고 id 는 그대로 둡니다.
export const THEMES: Theme[] = [
  {
    id: 'white',
    label: '크림',
    description: '따뜻하고 밝은 크림색 화면',
    dark: false,
    palette: {
      bg: '250 247 242',
      card: '255 255 255',
      field: '242 237 229',
      line: '221 213 202',
      fg: '38 32 28',
      muted: '102 92 84',
      // 흐린 글자도 크림 배경에서 읽을 수 있는 진하기 (대비 약 4.5:1)
      subtle: '122 112 103',
      brand50: '253 242 236',
      brand100: '250 224 212',
      brand300: '232 160 132',
      brand500: '194 85 47',
      brand600: '170 72 38',
      brand700: '140 58 30',
      danger: '200 30 30',
      success: '4 120 87',
    },
  },
  {
    id: 'dark',
    label: '다크',
    description: '눈이 편한 따뜻한 숯색 화면',
    dark: true,
    palette: {
      bg: '22 19 16',
      card: '33 29 25',
      field: '47 42 37',
      line: '69 62 55',
      fg: '246 241 234',
      muted: '192 182 170',
      subtle: '140 130 119',
      brand50: '56 32 24',
      brand100: '78 42 30',
      brand300: '150 82 58',
      // 흰 글자가 또렷하게 보이는 진하기 (대비 4.5:1 이상)
      brand500: '192 84 50',
      brand600: '238 146 117',
      brand700: '245 184 162',
      danger: '248 113 113',
      success: '52 211 153',
    },
  },
  {
    id: 'blackpink',
    label: '블랙 & 코랄',
    description: '검정 바탕에 선명한 코랄',
    dark: true,
    palette: {
      bg: '0 0 0',
      card: '20 18 17',
      field: '34 30 28',
      line: '64 56 50',
      fg: '255 255 255',
      muted: '206 196 186',
      subtle: '140 130 120',
      brand50: '58 24 14',
      brand100: '84 34 20',
      brand300: '170 80 52',
      // 흰 글자가 또렷하게 보이는 진하기 (대비 4.5:1 이상)
      brand500: '203 74 36',
      brand600: '255 150 120',
      brand700: '255 190 168',
      danger: '248 113 113',
      success: '52 211 153',
    },
  },
];

// 처음 설치했거나 테마를 고른 적 없는 사용자에게 보이는 테마. 설정에서 고른 테마는 기기에 저장되어 그대로 유지됩니다.
export const DEFAULT_THEME: ThemeId = 'dark';

export function getTheme(id: ThemeId): Theme {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}

/** "194 85 47" → "#c2552f" (아이콘·로딩 표시처럼 클래스로 색을 줄 수 없는 곳에 사용) */
export function hex(rgb: string): string {
  return `#${rgb
    .split(' ')
    .map((n) => Number(n).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Tailwind 클래스가 읽는 CSS 변수 묶음 */
export function themeVariables(theme: Theme): Record<string, string> {
  const p = theme.palette;
  return {
    '--c-bg': p.bg,
    '--c-card': p.card,
    '--c-field': p.field,
    '--c-line': p.line,
    '--c-fg': p.fg,
    '--c-muted': p.muted,
    '--c-subtle': p.subtle,
    '--c-brand-50': p.brand50,
    '--c-brand-100': p.brand100,
    '--c-brand-300': p.brand300,
    '--c-brand-500': p.brand500,
    '--c-brand-600': p.brand600,
    '--c-brand-700': p.brand700,
    '--c-danger': p.danger,
    '--c-success': p.success,
  };
}
