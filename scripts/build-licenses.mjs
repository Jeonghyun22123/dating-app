// 설정 > "오픈소스 라이선스" 화면의 목록(src/features/legal/licenses.json)을 만듭니다.
// 패키지를 추가하거나 업데이트한 뒤 한 번 실행하세요 (1~2분 걸립니다):
//   node scripts/build-licenses.mjs
// 웹·iOS·안드로이드용으로 앱을 묶어 보고, 그 안에 실제로 들어간 패키지의 라이선스 원문을 모읍니다.
// 글꼴처럼 패키지가 아닌 것은 scripts/extra-licenses/<이름>.txt 로 넣습니다.
// iOS·안드로이드 전용 네이티브 라이브러리(SDWebImage 등)는 npm 패키지가 아니라 여기에 잡히지 않습니다.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'src/features/legal/licenses.json');
const EXTRA = path.join(root, 'scripts/extra-licenses');

/** 라이선스 파일이 빠진 채 배포된 패키지 → 같은 저장소에서 나온 다른 패키지의 파일을 씁니다 */
const SAME_REPO = [
  [/^expo-router$|^@expo\/ui$/, 'expo'],
  [/^@react-native\/|^metro-runtime$/, 'react-native'],
];
/** 라이선스 파일도, 같은 저장소의 패키지도 없을 때: package.json 의 라이선스와 만든 사람으로 채웁니다 */
const COPYRIGHT = { 'standard-navigation': 'Copyright (c) Satyajit Sahoo' };
/** 코드가 아니라 스타일(CSS)로 들어가서 묶음 지도에 나오지 않는 패키지 */
const ALWAYS = ['tailwindcss'];

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const walk = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

/** 묶음 지도(source map)에 나온 파일 경로에서 패키지 폴더를 찾습니다 */
function packagesIn(dir) {
  const found = new Set();
  for (const file of walk(dir).filter((f) => f.endsWith('.map'))) {
    const map = read(file);
    const sources = map.sections ? map.sections.flatMap((s) => s.map.sources) : (map.sources ?? []);
    for (const source of sources) {
      const name = source.match(/^.*node_modules\/((?:@[^/]+\/)?[^/]+)\//);
      if (name) found.add(source.slice(source.indexOf('node_modules/'), name[0].length - 1));
    }
  }
  return found;
}

/** 휴대폰 화면에서 어색하게 끊기지 않도록, 빈 줄로 나뉜 문단 안의 줄바꿈을 폅니다 */
const reflow = (text) =>
  text
    .replace(/\r/g, '')
    // 긴 구분선은 지우고, OFL 의 제목 줄은 문단에서 떼어 놓습니다
    .replace(/^[ \t]*[-=*_]{5,}[ \t]*$/gm, '')
    .replace(/^(PREAMBLE|DEFINITIONS|PERMISSION & CONDITIONS|TERMINATION|DISCLAIMER)$/gm, '\n$1\n')
    .trim()
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .split('\n')
        .map((line) => line.trim())
        .join('\n')
        .replace(/\n(?!copyright|\(c\)|[-*=•]|\(?\d+[.)]|https?:)/gi, ' '),
    )
    .join('\n\n');

const fileIn = (dir) => {
  const names = fs.readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f));
  const texts = names
    .filter((f) => fs.statSync(path.join(dir, f)).isFile())
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'));
  return texts.length ? texts.join('\n\n') : null;
};

const mitBody = () => {
  const text = fileIn(path.join(root, 'node_modules/react-native'));
  return text.slice(text.indexOf('Permission is hereby'));
};

function licenseOf(name, dir, type) {
  const own = fileIn(dir);
  if (own) return own;
  const parent = SAME_REPO.find(([pattern]) => pattern.test(name))?.[1];
  if (parent) return fileIn(path.join(root, 'node_modules', parent));
  if (COPYRIGHT[name] && type === 'MIT') return `MIT License\n\n${COPYRIGHT[name]}\n\n${mitBody()}`;
  throw new Error(`${name}: 라이선스 원문을 찾지 못했어요. SAME_REPO 나 COPYRIGHT 에 추가해 주세요.`);
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'licenses-'));
try {
  const run = promisify(execFile);
  await Promise.all(
    ['web', 'ios', 'android'].map((platform) =>
      run(
        'npx',
        [
          'expo',
          'export',
          '--platform',
          platform,
          '--source-maps',
          '--no-bytecode',
          '--output-dir',
          path.join(temp, platform),
        ],
        { cwd: root, maxBuffer: 1 << 26 },
      ),
    ),
  );

  const dirs = packagesIn(temp);
  // package.json 에 직접 적은 패키지와 네이티브 코드만 있는 패키지도 앱에 들어갑니다.
  for (const name of [...Object.keys(read(path.join(root, 'package.json')).dependencies), ...ALWAYS])
    dirs.add(`node_modules/${name}`);

  const rows = new Map();
  const add = (name, version, license, raw) =>
    rows.set(`${name}@${version}`, { name, version, license, text: reflow(raw) });
  for (const rel of dirs) {
    const dir = path.join(root, rel);
    const { name, version, license } = read(path.join(dir, 'package.json'));
    add(name, version, license, licenseOf(name, dir, license));
  }
  for (const file of fs.readdirSync(EXTRA).filter((f) => f.endsWith('.txt'))) {
    const raw = fs.readFileSync(path.join(EXTRA, file), 'utf8');
    add(file.slice(0, -4).normalize('NFC'), '', /SIL Open Font/i.test(raw) ? 'OFL-1.1' : 'MIT', raw);
  }

  // 같은 원문은 한 번만 저장합니다.
  const texts = [];
  const items = [...rows.values()]
    .sort((a, b) => a.name.replace('@', '').localeCompare(b.name.replace('@', ''), 'en'))
    .map(({ text, ...item }) => {
      if (!texts.includes(text)) texts.push(text);
      return { ...item, text: texts.indexOf(text) };
    });
  fs.writeFileSync(OUT, `${JSON.stringify({ items, texts }, null, 2)}\n`);
  console.log(`${items.length}개 항목, 원문 ${texts.length}종 → ${path.relative(root, OUT)}`);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
