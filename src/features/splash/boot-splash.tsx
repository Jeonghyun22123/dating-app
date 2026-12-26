import {
  BRAND,
  COVER,
  COVER_HEART_PATH,
  SCRIBBLE_LEN,
  SCRIBBLE_PATH,
  TAGLINE_PATH,
  WORD_PATH,
} from '@/features/brand/paths';

import { HEART_AT, LINE_AT, LINE_MS, TAG_AT, WORD_AT, WORD_MS } from './timing';

/**
 * 웹 표지 (+html.tsx 에서 서버가 미리 그려 둡니다).
 * 앱 코드가 내려받아지기 전부터 보이고, 준비가 끝나면 SplashCover 가 걷어 냅니다.
 * 애니메이션은 CSS 로만 돌아가서 앱 코드가 무거워도 끊기지 않습니다.
 */

// 저장된 테마를 먼저 읽어 표지 색과 그림(낮/밤)을 맞추고, 그림을 다 받으면 부드럽게 보여줍니다.
const THEME_SCRIPT = `(function(){window.__bootStart=Date.now();var c=${JSON.stringify(BRAND)};var t='dark';try{var raw=localStorage.getItem('display-theme');if(raw){var s=JSON.parse(raw);if(s&&s.state&&c[s.state.themeId])t=s.state.themeId}}catch(e){}var r=document.documentElement;for(var k in c[t])r.style.setProperty('--boot-'+k,c[t][k]);r.style.backgroundColor=c[t].bg;var u='/brand/cover-'+c[t].art+'.webp';r.style.setProperty('--boot-img','url('+u+')');var i=new Image();i.onload=function(){r.setAttribute('data-boot-art','1')};i.src=u})();`;

const D = BRAND.dark;

const STYLE = `
#boot-splash{position:fixed;top:0;left:0;width:100%;height:100%;overflow:hidden;z-index:2147483646;background:var(--boot-bg,${D.bg});transition:opacity .45s ease}
#boot-splash .stage{position:relative;height:100%;width:100%;max-width:56vh;margin:0 auto}
#boot-splash .art{position:absolute;top:0;right:0;bottom:0;left:0;background-image:var(--boot-img);background-size:cover;background-position:50% 100%;background-repeat:no-repeat;opacity:0;transition:opacity .6s ease}
html[data-boot-art] #boot-splash .art{opacity:1}
#boot-splash svg{position:absolute;left:0;top:${COVER.top * 100}%;width:100%;height:auto;overflow:visible}
#boot-splash .word{fill:var(--boot-word,${D.word});stroke:var(--boot-word,${D.word});stroke-width:1.7;animation:boot-write ${WORD_MS}ms cubic-bezier(.45,.1,.35,1) ${WORD_AT}ms both}
#boot-splash .pen{fill:none;stroke:var(--boot-accent,${D.accent});stroke-linecap:round;stroke-linejoin:round}
#boot-splash .heart{stroke-width:2.5;transform-box:fill-box;transform-origin:center;animation:boot-pop .55s cubic-bezier(.3,1.6,.5,1) ${HEART_AT}ms both}
#boot-splash .scribble{stroke-width:2.6;stroke-dasharray:${SCRIBBLE_LEN} ${SCRIBBLE_LEN + 20};animation:boot-line ${LINE_MS}ms ease-out ${LINE_AT}ms both}
#boot-splash .tag{fill:var(--boot-tag,${D.tag});animation:boot-up .8s cubic-bezier(.2,.7,.2,1) ${TAG_AT}ms both}
#boot-splash.boot-out{opacity:0;pointer-events:none}
@media (min-aspect-ratio:57/100){#boot-splash .art{-webkit-mask-image:linear-gradient(90deg,transparent,#000 9%,#000 91%,transparent);mask-image:linear-gradient(90deg,transparent,#000 9%,#000 91%,transparent)}}
@keyframes boot-write{from{clip-path:inset(-10% 100% -10% 0)}to{clip-path:inset(-10% 0 -10% 0)}}
@keyframes boot-pop{from{opacity:0;transform:scale(.2)}}
@keyframes boot-line{from{stroke-dashoffset:${SCRIBBLE_LEN + 4}}to{stroke-dashoffset:0}}
@keyframes boot-up{from{opacity:0;transform:translateY(8px)}}
@media (prefers-reduced-motion:reduce){#boot-splash svg,#boot-splash svg *{animation:none!important}}`;

export function BootSplashHead() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <style dangerouslySetInnerHTML={{ __html: STYLE }} />
    </>
  );
}

const VIEW_BOX = `0 0 ${COVER.width} ${COVER.height}`;

export function BootSplash() {
  return (
    <div id="boot-splash" aria-hidden="true">
      <div className="stage">
        <div className="art" />
        {/* 이름만 따로 둔 그림: 왼쪽부터 드러나게 해서 손으로 쓰는 느낌을 냅니다 */}
        <svg className="word" viewBox={VIEW_BOX} xmlns="http://www.w3.org/2000/svg">
          <path transform={COVER.word} d={WORD_PATH} />
        </svg>
        <svg viewBox={VIEW_BOX} xmlns="http://www.w3.org/2000/svg">
          <g transform={`translate(${COVER.heartX} ${COVER.heartY})`}>
            <path className="pen heart" d={COVER_HEART_PATH} />
          </g>
          <path className="pen scribble" d={SCRIBBLE_PATH} />
          <g transform={COVER.tagline}>
            <path className="tag" d={TAGLINE_PATH} />
          </g>
        </svg>
      </div>
    </div>
  );
}
