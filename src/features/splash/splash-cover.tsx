import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, G, Path, RadialGradient, Stop } from 'react-native-svg';

import {
  BRAND,
  COVER,
  MARK_PATHS,
  MARK_STROKE,
  TAGLINE_PATH,
  WORD_PATHS,
  WORD_STROKE,
} from '@/features/brand/paths';
import { useThemeStore } from '@/stores/theme-store';

import { SPLASH_MAX_MS, SPLASH_MIN_MS, useSplashStore } from './store';
import { DRAW_END, DRAW_MS, STAGGER_MS, TAG_AT, WORD_AT } from './timing';

// 휴대폰 앱: 기본 시작 화면을 바로 닫지 않고, 같은 모양의 표지(아래)가 그려진 뒤에 닫습니다.
if (Platform.OS !== 'web') SplashScreen.preventAutoHideAsync().catch(() => {});

const START = Date.now();

/** 남은 최소·최대 시간을 지켜 표지를 걷을 시점을 알려줍니다. */
function useShouldHide(start: number) {
  // 첫 화면이 준비되고, 다른 탭 미리 받기도 끝나야 걷습니다 (최대 시간이 지나면 무조건 걷음).
  const ready = useSplashStore((s) => s.ready && !s.warming);
  const [hide, setHide] = useState(false);
  useEffect(() => {
    const elapsed = Date.now() - start;
    const max = setTimeout(() => setHide(true), Math.max(0, SPLASH_MAX_MS - elapsed));
    const min = ready ? setTimeout(() => setHide(true), Math.max(0, SPLASH_MIN_MS - elapsed)) : undefined;
    return () => {
      clearTimeout(max);
      if (min) clearTimeout(min);
    };
  }, [ready, start]);
  return hide;
}

/** 웹: 서버가 미리 그려 둔 표지(boot-splash.tsx)를 준비가 끝나면 부드럽게 걷어 냅니다. */
function WebSplashCover() {
  const start =
    typeof window === 'undefined' ? START : ((window as { __bootStart?: number }).__bootStart ?? START);
  const hide = useShouldHide(start);
  useEffect(() => {
    if (!hide || typeof document === 'undefined') return;
    const el = document.getElementById('boot-splash');
    if (!el) return;
    el.classList.add('boot-out');
    const timer = setTimeout(() => {
      el.remove();
      // 혹시 문서가 조금이라도 밀려 있으면 제자리로 돌립니다 (iOS 홈 화면 앱).
      window.scrollTo(0, 0);
      useSplashStore.setState({ done: true });
    }, 500);
    return () => clearTimeout(timer);
  }, [hide]);
  return null;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

type DrawnPathProps = { d: string; len: number; stroke: string; index: number; reduce: boolean };

function DrawnPath({ d, len, stroke, index, reduce }: DrawnPathProps) {
  // 선 길이보다 선 굵기만큼 더 밀어 두어야 그리기 전 시작점·끝점에 둥근 점이 생기지 않습니다.
  const offset = useSharedValue(reduce ? 0 : len + MARK_STROKE);
  useEffect(() => {
    if (reduce) return;
    offset.value = withDelay(
      index * STAGGER_MS,
      withTiming(0, { duration: DRAW_MS, easing: Easing.bezier(0.6, 0, 0.3, 1) }),
    );
  }, [index, offset, reduce]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: offset.value }));
  return <AnimatedPath d={d} stroke={stroke} strokeDasharray={[len, len + 100]} animatedProps={props} />;
}

const SOFT = Easing.bezier(0.2, 0.7, 0.2, 1);

/** 휴대폰 앱: 같은 표지를 화면 위에 그리고, 빛·하트 → 이름 → 소개 문구 → 걷어 내기 순서로 움직입니다. */
function NativeSplashCover() {
  const themeId = useThemeStore((s) => s.themeId);
  const colors = BRAND[themeId] ?? BRAND.dark;
  const reduce = useReducedMotion();
  const hide = useShouldHide(START);
  const [gone, setGone] = useState(false);

  const from = reduce ? 1 : 0;
  const glow = useSharedValue(from);
  const word = useSharedValue(from);
  const tag = useSharedValue(from);
  const beat = useSharedValue(1);
  const cover = useSharedValue(1);

  useEffect(() => {
    if (reduce) return;
    glow.value = withTiming(1, { duration: 1800, easing: SOFT });
    word.value = withDelay(WORD_AT, withTiming(1, { duration: 800, easing: SOFT }));
    tag.value = withDelay(TAG_AT, withTiming(1, { duration: 1000, easing: SOFT }));
    beat.value = withDelay(
      DRAW_END,
      withRepeat(
        withSequence(withTiming(1.045, { duration: 720 }), withTiming(1, { duration: 1080 })),
        -1,
      ),
    );
  }, [beat, glow, reduce, tag, word]);

  useEffect(() => {
    if (!hide) return;
    cover.value = withTiming(0, { duration: 450 }, () => {});
    const timer = setTimeout(() => {
      setGone(true);
      useSplashStore.setState({ done: true });
    }, 480);
    return () => clearTimeout(timer);
  }, [cover, hide]);

  const coverStyle = useAnimatedStyle(() => ({
    opacity: cover.value,
    transform: [{ scale: reduce ? 1 : 1 + (1 - cover.value) * 0.06 }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value * colors.glowOpacity,
    transform: [{ translateY: (1 - glow.value) * 90 }],
  }));
  const heartStyle = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));
  const wordStyle = useAnimatedStyle(() => ({
    opacity: word.value,
    transform: [{ translateY: (1 - word.value) * 5 }],
  }));
  const tagStyle = useAnimatedStyle(() => ({
    opacity: tag.value,
    transform: [{ translateY: (1 - tag.value) * 5 }],
  }));

  if (gone) return null;
  const glowColor = `rgb(${colors.glow.split(' ').join(', ')})`;
  return (
    <Animated.View
      pointerEvents={hide ? 'none' : 'auto'}
      onLayout={() => SplashScreen.hideAsync().catch(() => {})}
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
        coverStyle,
      ]}>
      {/* 아래에서 떠오르는 새벽빛 (웹의 radial-gradient 와 같은 모양) */}
      <Animated.View style={[StyleSheet.absoluteFill, glowStyle]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id="glow" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={glowColor} stopOpacity={1} />
              <Stop offset="0.45" stopColor={glowColor} stopOpacity={0.42} />
              <Stop offset="1" stopColor={glowColor} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={50} cy={107} rx={110} ry={47} fill="url(#glow)" />
        </Svg>
      </Animated.View>

      <Animated.View style={{ width: '62%', maxWidth: 280, aspectRatio: COVER.width / COVER.height }}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transformOrigin: ['50%', `${COVER.markCenterY * 100}%`, 0] },
            heartStyle,
          ]}>
          <Svg width="100%" height="100%" viewBox={COVER.viewBox}>
            <G transform={COVER.mark} fill="none" strokeWidth={MARK_STROKE} strokeLinecap="round">
              {MARK_PATHS.map((path, index) => (
                <DrawnPath
                  key={index}
                  d={path.d}
                  len={path.len}
                  stroke={colors[path.tone]}
                  index={index}
                  reduce={reduce}
                />
              ))}
            </G>
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, wordStyle]}>
          <Svg width="100%" height="100%" viewBox={COVER.viewBox}>
            <G
              transform={COVER.word}
              fill="none"
              stroke={colors.word}
              strokeWidth={WORD_STROKE}
              strokeLinecap="round"
              strokeLinejoin="round">
              {WORD_PATHS.map((d) => (
                <Path key={d} d={d} />
              ))}
            </G>
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, tagStyle]}>
          <Svg width="100%" height="100%" viewBox={COVER.viewBox}>
            <Path transform={COVER.tagline} d={TAGLINE_PATH} fill={colors.tag} />
          </Svg>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/**
 * 앱을 처음 켤 때 화면을 덮는 로고 표지.
 * 첫 화면이 준비되면(markAppReady) 최소 2.5초, 최대 5초 규칙에 맞춰 부드럽게 사라집니다.
 */
export function SplashCover() {
  return Platform.OS === 'web' ? <WebSplashCover /> : <NativeSplashCover />;
}
