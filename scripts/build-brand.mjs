// 로고 원본 SVG 와 앱 아이콘 PNG 를 src/features/brand/paths.ts 의 선 데이터로 다시 만듭니다.
// 로고 모양이나 브랜드 색을 바꾼 뒤 한 번 실행하세요:
//   node scripts/build-brand.mjs
// - assets/brand/{icon,icon-safe,wordmark}.svg
// - assets/images/{icon,android-icon-foreground,splash-icon,favicon}.png
// - public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png
// 선 길이(len)가 paths.ts 와 다르면 바른 값을 출력합니다 (표지 애니메이션용).
// Playwright 의 Chromium 으로 그림을 그립니다 (개발 PC 에서는 `npx playwright install chromium` 이 필요할 수 있습니다).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import {
  BRAND,
  COVER,
  MARK_PATHS,
  MARK_STROKE,
  WORD_LETTERS,
  WORD_STROKE,
  WORD_WIDTH,
} from '../src/features/brand/paths.ts';

// playwright 는 이 프로젝트 의존성이 아니라서, 전역 설치본도 찾을 수 있게 require 로 불러옵니다.
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => path.join(root, p);
const { bg, ink } = BRAND.dark;

const markGroup = (stroke = MARK_STROKE) =>
  `<g fill="none" stroke="${ink}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${MARK_PATHS.map((p) => `<path d="${p.d}"/>`).join('')}</g>`;
const wordGroup = (stroke = WORD_STROKE) =>
  `<g fill="none" stroke="${ink}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${WORD_LETTERS.map((l) => `<path transform="translate(${l.x} 0)" d="${l.d}"/>`).join('')}</g>`;

/** 마크 + 글자를 정사각형 가운데에 놓습니다. scale = 마크 폭이 화면에서 차지하는 비율 */
function lockup(size, scale, { background = true, word = true } = {}) {
  const markW = 720;
  const totalH = word ? COVER.wordY + 100 * COVER.wordScale : 290;
  const k = (size * scale) / markW;
  const x = (size - markW * k) / 2;
  const y = (size - totalH * k) / 2;
  const wordPart = word
    ? `<g transform="translate(${COVER.wordX} ${COVER.wordY}) scale(${COVER.wordScale})">${wordGroup(WORD_STROKE * 1.25)}</g>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${
    background ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ''
  }<g transform="translate(${x} ${y}) scale(${k})">${markGroup()}${wordPart}</g></svg>`;
}

const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WORD_WIDTH + 24} 124" width="${WORD_WIDTH + 24}" height="124"><g transform="translate(12 12)">${wordGroup()}</g></svg>`;

const svgs = {
  'assets/brand/icon.svg': lockup(1024, 0.72),
  'assets/brand/icon-safe.svg': lockup(1024, 0.56),
  'assets/brand/wordmark.svg': wordmark,
};
for (const [file, svg] of Object.entries(svgs)) fs.writeFileSync(out(file), svg);

const pngs = [
  ['assets/images/icon.png', lockup(1024, 0.72), 1024],
  ['assets/images/android-icon-foreground.png', lockup(1024, 0.56), 1024],
  ['assets/images/splash-icon.png', lockup(1024, 0.72, { background: false }), 1024],
  // 작은 아이콘은 글자가 안 보이므로 마크만 넣습니다.
  ['assets/images/favicon.png', lockup(1024, 0.84, { word: false }), 48],
  ['public/icons/icon-192.png', lockup(1024, 0.72), 192],
  ['public/icons/icon-512.png', lockup(1024, 0.72), 512],
  ['public/icons/icon-maskable-512.png', lockup(1024, 0.56), 512],
  ['public/icons/apple-touch-icon.png', lockup(1024, 0.72), 180],
];

const browser = await chromium.launch();
const page = await browser.newPage();

// 선 길이 재기
await page.setContent(
  `<svg xmlns="http://www.w3.org/2000/svg">${MARK_PATHS.map((p) => `<path class="m" d="${p.d}"/>`).join('')}${WORD_LETTERS.map((l) => `<path class="w" d="${l.d}"/>`).join('')}</svg>`,
);
const lens = await page.evaluate(() => ({
  mark: [...document.querySelectorAll('.m')].map((p) => Math.ceil(p.getTotalLength())),
  word: [...document.querySelectorAll('.w')].map((p) => Math.ceil(p.getTotalLength())),
}));
const wrong = [
  ...MARK_PATHS.flatMap((p, i) => (p.len === lens.mark[i] ? [] : [`MARK_PATHS[${i}].len = ${lens.mark[i]}`])),
  ...WORD_LETTERS.flatMap((l, i) => (l.len === lens.word[i] ? [] : [`WORD_LETTERS[${i}].len = ${lens.word[i]}`])),
];
if (wrong.length) console.log('paths.ts 의 선 길이를 이렇게 고쳐 주세요:\n  ' + wrong.join('\n  '));

for (const [file, svg, size] of pngs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace(/width="1024" height="1024"/, `width="${size}" height="${size}"`)}</body></html>`,
  );
  await page.locator('svg').screenshot({ path: out(file), omitBackground: true });
}
await browser.close();
console.log(`만든 파일: ${Object.keys(svgs).length + pngs.length}개`);
