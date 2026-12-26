// 로고 원본 SVG 와 앱 아이콘 PNG 를 src/features/brand/paths.ts 의 그림 데이터로 다시 만듭니다.
// 로고 모양이나 브랜드 색을 바꾼 뒤 한 번 실행하세요:
//   node scripts/build-brand.mjs
// - assets/brand/{icon,icon-safe,wordmark}.svg
// - assets/images/{icon,android-icon-foreground,splash-icon,favicon}.png
// - public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png
// 표지 그림(public/brand, assets/illustrations)은 이 스크립트가 만들지 않습니다.
// Playwright 의 Chromium 으로 그림을 그립니다 (개발 PC 에서는 `npx playwright install chromium` 이 필요할 수 있습니다).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import {
  BRAND,
  ICON,
  LOGO,
  PIN_HEART_PATH,
  PIN_PATH,
  ROAD_PATHS,
  SCRIBBLE_LEN,
  SCRIBBLE_PATH,
  WORD_PATH,
} from '../src/features/brand/paths.ts';

// playwright 는 이 프로젝트 의존성이 아니라서, 전역 설치본도 찾을 수 있게 require 로 불러옵니다.
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => path.join(root, p);

const pin = (color, heart) =>
  `<path d="${PIN_PATH}" fill="${color}"/><path d="${PIN_HEART_PATH}" fill="${heart}"/>`;

/** 앱 아이콘: 테라코타 지도 위의 크림색 하트 핀. scale = 핀 높이가 아이콘에서 차지하는 비율 */
function icon(scale) {
  const k = (320 * scale) / 226;
  // 핀이 차지하는 칸(y 36~262)의 가운데가 아이콘 가운데에 오게 놓습니다.
  const place = `translate(${160 - 160 * k} ${160 - 149 * k}) scale(${k})`;
  const roads = ROAD_PATHS.map((d) => `<path d="${d}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="1024" height="1024"><rect width="320" height="320" fill="${ICON.bg}"/><g fill="none" stroke="${ICON.road}" stroke-width="20">${roads}</g><g transform="${place}"><ellipse cx="160" cy="265" rx="38" ry="9" fill="${ICON.shadow}"/>${pin(ICON.pin, ICON.heart)}</g></svg>`;
}

/** 휴대폰 앱의 기본 시작 화면: 가운데에 핀만 둡니다 (바탕은 투명, 색은 app.json) */
const splash = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-160 -171 640 640" width="1024" height="1024">${pin(BRAND.dark.pin, BRAND.dark.pinHeart)}</svg>`;

const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LOGO.width} ${LOGO.height}" width="${LOGO.width}" height="${LOGO.height}"><g transform="${LOGO.pin}">${pin(BRAND.white.pin, BRAND.white.pinHeart)}</g><path transform="${LOGO.word}" d="${WORD_PATH}" fill="${BRAND.white.word}" stroke="${BRAND.white.word}" stroke-width="1.7"/></svg>`;

const svgs = {
  'assets/brand/icon.svg': icon(0.7),
  'assets/brand/icon-safe.svg': icon(0.5),
  'assets/brand/wordmark.svg': wordmark,
};
for (const [file, svg] of Object.entries(svgs)) fs.writeFileSync(out(file), svg);

const pngs = [
  ['assets/images/icon.png', icon(0.7), 1024],
  ['assets/images/android-icon-foreground.png', icon(0.5), 1024],
  ['assets/images/splash-icon.png', splash, 1024],
  ['assets/images/favicon.png', icon(0.84), 48],
  ['public/icons/icon-192.png', icon(0.7), 192],
  ['public/icons/icon-512.png', icon(0.7), 512],
  ['public/icons/icon-maskable-512.png', icon(0.56), 512],
  ['public/icons/apple-touch-icon.png', icon(0.7), 180],
];

const browser = await chromium.launch();
const page = await browser.newPage();

// 밑줄 선 길이 확인
await page.setContent(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${SCRIBBLE_PATH}"/></svg>`);
const len = Math.ceil(await page.evaluate(() => document.querySelector('path').getTotalLength()));
if (len !== SCRIBBLE_LEN) console.log(`paths.ts 의 SCRIBBLE_LEN 을 ${len} 으로 고쳐 주세요.`);

for (const [file, svg, size] of pngs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace(/width="1024" height="1024"/, `width="${size}" height="${size}"`)}</body></html>`,
  );
  await page.locator('svg').screenshot({ path: out(file), omitBackground: true });
}
await browser.close();
console.log(`만든 파일: ${Object.keys(svgs).length + pngs.length}개`);
