/**
 * 화면 테마 정의.
 * 색은 "R G B" 숫자 세 개로 적습니다 (Tailwind 가 투명도를 붙일 수 있는 형식).
 * 화면 코드에서는 색 이름 대신 역할 이름을 씁니다:
 *   bg-bg 배경 · bg-card 카드/입력창 · bg-field 옅은 채움 · border-line 테두리
 *   text-fg 본문 · text-muted 보조 글자 · text-subtle 흐린 글자 · brand-* 강조색 · text-danger 오류 · text-success 완료 · leaf-* 두 번째 강조색(초록)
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
  /** 강조색 단계. 500 이 버튼 색, 600/700 은 글자 색, 50/100/300 은 옅은 배경 */
  brand50: string;
  brand100: string;
  brand300: string;
  brand500: string;
  brand600: string;
  brand700: string;
  /** 강조색 버튼을 누르고 있을 때. 흰 글자가 흐려지지 않도록 500 보다 진합니다 */
  brandPress: string;
  /** 사진 위 흰 버튼의 글자와 진한 표시. 사진 위에서는 테마와 상관없이 같은 색을 씁니다 */
  ink: string;
  /** 오류·탈퇴처럼 주의가 필요한 글자 */
  danger: string;
  /** 저장 완료, 하트 받음 같은 긍정 글자 */
  success: string;
  /** 두 번째 강조색(잎사귀 초록): 신뢰 배지, 공통점(함께 고른 취미).
   * 일반 취미는 중립색(field), 누르는 것은 강조색을 씁니다. 500 은 흰 글자를 얹는 진한 색, 600 은 글자 색 */
  leaf50: string;
  leaf500: string;
  leaf600: string;
};

export type Theme = {
  id: ThemeId;
  label: string;
  description: string;
  /** 어두운 테마면 상단 상태바 글자를 밝게 합니다 */
  dark: boolean;
  palette: Palette;
};

// 반할지도 브랜드 색: 표지 그림(동네 카페의 낮과 밤)에서 가져왔습니다. 종이 같은 아이보리와 저녁 카페의 갈색 바탕에
// 테라코타(지도 핀)와 잎사귀 초록(스웨터·화분)을 강조색으로 씁니다.
// 테마 id 는 기기에 저장된 설정과 맞아야 하므로 이름(label)만 바꾸고 id 는 그대로 둡니다.
export const THEMES: Theme[] = [
  {
    id: 'white',
    label: '낮의 카페',
    description: '햇살이 드는 아이보리색 화면',
    dark: false,
    palette: {
      bg: '251 250 245',
      card: '255 255 255',
      field: '243 239 229',
      line: '224 216 202',
      fg: '46 36 31',
      muted: '104 91 81',
      // 흐린 글자도 크림 배경에서 읽을 수 있는 진하기 (대비 약 4.5:1)
      subtle: '120 108 98',
      brand50: '253 241 235',
      brand100: '250 222 211',
      brand300: '233 158 134',
      brand500: '196 73 45',
      brand600: '172 60 36',
      brand700: '140 48 28',
      brandPress: '172 60 36',
      ink: '46 36 31',
      danger: '200 30 30',
      success: '66 98 62',
      leaf50: '234 241 228',
      leaf500: '84 117 79',
      leaf600: '66 98 62',
    },
  },
  {
    id: 'dark',
    label: '밤의 카페',
    description: '눈이 편한 따뜻한 갈색 화면',
    dark: true,
    palette: {
      bg: '33 25 20',
      card: '46 36 29',
      field: '62 49 40',
      line: '86 70 58',
      fg: '250 243 234',
      muted: '208 193 177',
      subtle: '166 149 133',
      brand50: '74 43 33',
      brand100: '96 52 39',
      brand300: '160 84 60',
      // 흰 글자가 또렷하게 보이는 진하기 (대비 4.5:1 이상)
      brand500: '200 78 50',
      brand600: '246 160 131',
      brand700: '249 196 175',
      brandPress: '172 63 38',
      ink: '46 36 31',
      danger: '248 113 113',
      success: '172 202 160',
      leaf50: '48 59 42',
      leaf500: '92 126 86',
      leaf600: '172 202 160',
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
      brandPress: '174 59 26',
      ink: '46 36 31',
      danger: '248 113 113',
      success: '172 202 160',
      leaf50: '26 36 24',
      leaf500: '86 120 80',
      leaf600: '172 202 160',
    },
  },
];

// 처음 설치했거나 테마를 고른 적 없는 사용자에게 보이는 테마. 설정에서 고른 테마는 기기에 저장되어 그대로 유지됩니다.
export const DEFAULT_THEME: ThemeId = 'dark';

export function getTheme(id: ThemeId): Theme {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}

/** "196 73 45" → "#c4492d" (아이콘·로딩 표시처럼 클래스로 색을 줄 수 없는 곳에 사용) */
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
    '--c-brand-press': p.brandPress,
    '--c-ink': p.ink,
    '--c-danger': p.danger,
    '--c-success': p.success,
    '--c-leaf-50': p.leaf50,
    '--c-leaf-500': p.leaf500,
    '--c-leaf-600': p.leaf600,
  };
}
