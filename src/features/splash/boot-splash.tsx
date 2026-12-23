import {
  BRAND,
  COVER,
  MARK_PATHS,
  MARK_STROKE,
  TAGLINE_PATH,
  WORD_PATHS,
  WORD_STROKE,
} from '@/features/brand/paths';

import { DRAW_END, DRAW_MS, STAGGER_MS, TAG_AT, WORD_AT } from './timing';

/**
 * 웹 표지 (+html.tsx 에서 서버가 미리 그려 둡니다).
 * 앱 코드가 내려받아지기 전부터 보이고, 준비가 끝나면 SplashCover 가 걷어 냅니다.
 * 애니메이션은 CSS 로만 돌아가서 앱 코드가 무거워도 끊기지 않습니다.
 */

// 저장된 테마를 먼저 읽어 표지 색을 맞춥니다 (화이트 테마 사용자가 어두운 표지를 보지 않도록).
const THEME_SCRIPT = `(function(){window.__bootStart=Date.now();try{var c=${JSON.stringify(BRAND)};var t='dark';var raw=localStorage.getItem('display-theme');if(raw){var s=JSON.parse(raw);if(s&&s.state&&c[s.state.themeId])t=s.state.themeId}var r=document.documentElement;for(var k in c[t])r.style.setProperty('--boot-'+k,c[t][k]);r.style.backgroundColor=c[t].bg}catch(e){}})();`;

const D = BRAND.dark;

const STYLE = `
#boot-splash{position:fixed;top:0;left:0;width:100%;height:100%;overflow:hidden;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:var(--boot-bg,${D.bg});transition:opacity .45s ease}
#boot-splash .glow{position:absolute;top:0;right:0;bottom:0;left:0;opacity:var(--boot-glowOpacity,${D.glowOpacity});background:radial-gradient(ellipse 110% 47% at 50% 107%,rgb(var(--boot-glow,${D.glow})),rgb(var(--boot-glow,${D.glow}) / .42) 45%,rgb(var(--boot-glow,${D.glow}) / 0));animation:boot-rise 1.8s cubic-bezier(.2,.7,.2,1) both}
#boot-splash svg{position:relative;width:min(62vw,280px);height:auto;overflow:visible}
#boot-splash .line{fill:none;stroke-linecap:round;stroke-linejoin:round}
#boot-splash .ink{stroke:var(--boot-ink,${D.ink})}
#boot-splash .ink2{stroke:var(--boot-ink2,${D.ink2})}
#boot-splash .word{stroke:var(--boot-word,${D.word});animation:boot-up .8s cubic-bezier(.2,.7,.2,1) ${WORD_AT}ms both}
#boot-splash .tag{fill:var(--boot-tag,${D.tag});animation:boot-up 1s cubic-bezier(.2,.7,.2,1) ${TAG_AT}ms both}
#boot-splash .draw{stroke-dasharray:var(--len) var(--gap);animation:boot-draw ${DRAW_MS}ms cubic-bezier(.6,0,.3,1) var(--delay) both}
#boot-splash .heart{transform-box:fill-box;transform-origin:center;animation:boot-beat 1.8s ease-in-out ${DRAW_END}ms infinite}
#boot-splash.boot-out{opacity:0;pointer-events:none}
@keyframes boot-draw{from{stroke-dashoffset:var(--start)}to{stroke-dashoffset:0}}
@keyframes boot-beat{0%,100%{transform:scale(1)}40%{transform:scale(1.045)}}
@keyframes boot-up{from{opacity:0;transform:translateY(10px)}}
@keyframes boot-rise{from{opacity:0;transform:translateY(12%)}}
@keyframes boot-fade{from{opacity:0}}
@media (prefers-reduced-motion:reduce){
#boot-splash .glow,#boot-splash .draw,#boot-splash .heart,#boot-splash .word,#boot-splash .tag{animation:none}
#boot-splash svg{animation:boot-fade .4s ease-out}
}`;

export function BootSplashHead() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <style dangerouslySetInnerHTML={{ __html: STYLE }} />
    </>
  );
}

export function BootSplash() {
  return (
    <div id="boot-splash" aria-hidden="true">
      <div className="glow" />
      <svg viewBox={COVER.viewBox} xmlns="http://www.w3.org/2000/svg">
        <g transform={COVER.mark}>
          <g className="line heart" strokeWidth={MARK_STROKE}>
            {MARK_PATHS.map((path, index) => (
              <path
                key={index}
                d={path.d}
                className={`draw ${path.tone}`}
                style={{
                  ['--len' as string]: path.len,
                  // 빈칸과 시작 위치를 선 굵기보다 넉넉히 밀어야 그리기 전에 선 끝에 둥근 점이 생기지 않습니다.
                  ['--gap' as string]: path.len + 100,
                  ['--start' as string]: path.len + MARK_STROKE,
                  ['--delay' as string]: `${index * STAGGER_MS}ms`,
                }}
              />
            ))}
          </g>
        </g>
        <g transform={COVER.word}>
          <g className="line word" strokeWidth={WORD_STROKE}>
            {WORD_PATHS.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        </g>
        <g transform={COVER.tagline}>
          <path className="tag" d={TAGLINE_PATH} />
        </g>
      </svg>
    </div>
  );
}
