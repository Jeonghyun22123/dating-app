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

import { BRAND, COVER, ICON, LOGO, MARK_PATHS, MARK_STROKE, WORD_PATHS, WORD_STROKE } from '../src/features/brand/paths.ts';

// playwright 는 이 프로젝트 의존성이 아니라서, 전역 설치본도 찾을 수 있게 require 로 불러옵니다.
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => path.join(root, p);

const markGroup = (colors) =>
  `<g fill="none" stroke-width="${MARK_STROKE}" stroke-linecap="round">${MARK_PATHS.map((p) => `<path d="${p.d}" stroke="${colors[p.tone]}"/>`).join('')}</g>`;
const wordGroup = (color) =>
  `<g fill="none" stroke="${color}" stroke-width="${WORD_STROKE}" stroke-linecap="round" stroke-linejoin="round">${WORD_PATHS.map((d) => `<path d="${d}"/>`).join('')}</g>`;

/** 앱 아이콘: 테라코타 바탕 가운데에 하트. scale = 하트 폭이 아이콘에서 차지하는 비율 */
function icon(scale) {
  // 하트가 실제로 차지하는 칸 (선 굵기 포함): x 28~292, y 36~276
  const k = (1024 * scale) / 264;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${ICON.top}"/><stop offset="1" stop-color="${ICON.bottom}"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#bg)"/><g transform="translate(${512 - 160 * k} ${512 - 156 * k}) scale(${k})">${markGroup(ICON)}</g></svg>`;
}

/** 휴대폰 앱의 기본 시작 화면: 표지와 같은 자리에 하트만 둡니다 (바탕은 투명, 색은 app.json) */
const splash = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(COVER.width - COVER.height) / 2} 0 ${COVER.height} ${COVER.height}" width="1024" height="1024"><g transform="${COVER.mark}">${markGroup(BRAND.dark)}</g></svg>`;

const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LOGO.width} ${LOGO.height}" width="${LOGO.width}" height="${LOGO.height}"><g transform="${LOGO.mark}">${markGroup(BRAND.white)}</g><g transform="${LOGO.word}">${wordGroup(BRAND.white.word)}</g></svg>`;

const svgs = {
  'assets/brand/icon.svg': icon(0.6),
  'assets/brand/icon-safe.svg': icon(0.44),
  'assets/brand/wordmark.svg': wordmark,
};
for (const [file, svg] of Object.entries(svgs)) fs.writeFileSync(out(file), svg);

const pngs = [
  ['assets/images/icon.png', icon(0.6), 1024],
  ['assets/images/android-icon-foreground.png', icon(0.44), 1024],
  ['assets/images/splash-icon.png', splash, 1024],
  ['assets/images/favicon.png', icon(0.76), 48],
  ['public/icons/icon-192.png', icon(0.6), 192],
  ['public/icons/icon-512.png', icon(0.6), 512],
  ['public/icons/icon-maskable-512.png', icon(0.5), 512],
  ['public/icons/apple-touch-icon.png', icon(0.6), 180],
];

const browser = await chromium.launch();
const page = await browser.newPage();

// 선 길이 재기
await page.setContent(
  `<svg xmlns="http://www.w3.org/2000/svg">${MARK_PATHS.map((p) => `<path d="${p.d}"/>`).join('')}</svg>`,
);
const lens = await page.evaluate(() =>
  [...document.querySelectorAll('path')].map((p) => Math.ceil(p.getTotalLength())),
);
const wrong = MARK_PATHS.flatMap((p, i) => (p.len === lens[i] ? [] : [`MARK_PATHS[${i}].len = ${lens[i]}`]));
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
