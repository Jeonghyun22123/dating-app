import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import {
  BRAND,
  COVER,
  COVER_HEART_PATH,
  SCRIBBLE_LEN,
  SCRIBBLE_PATH,
  TAGLINE_PATH,
  WORD_PATH,
} from '@/features/brand/paths';
import { useThemeStore } from '@/stores/theme-store';

import { SPLASH_MAX_MS, SPLASH_MIN_MS, useSplashStore } from './store';
import { HEART_AT, LINE_AT, LINE_MS, TAG_AT, WORD_AT, WORD_MS } from './timing';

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
const SOFT = Easing.bezier(0.2, 0.7, 0.2, 1);
const ART = {
  day: require('../../../public/brand/cover-day.webp'),
  night: require('../../../public/brand/cover-night.webp'),
};
const VIEW_BOX = `0 0 ${COVER.width} ${COVER.height}`;
const hideNativeSplash = () => {
  SplashScreen.hideAsync().catch(() => {});
};

/** 휴대폰 앱: 같은 표지를 화면 위에 그리고, 그림 → 이름 → 하트·밑줄 → 소개 문구 → 걷어 내기 순서로 움직입니다. */
function NativeSplashCover() {
  const themeId = useThemeStore((s) => s.themeId);
  const colors = BRAND[themeId] ?? BRAND.dark;
  const reduce = useReducedMotion();
  const window = useWindowDimensions();
  const hide = useShouldHide(START);
  const [gone, setGone] = useState(false);

  // 태블릿처럼 넓은 화면에서는 그림을 가운데에 휴대폰 비율로 둡니다.
  const width = Math.min(window.width, window.height * 0.56);
  const textHeight = (width * COVER.height) / COVER.width;

  const from = reduce ? 1 : 0;
  const word = useSharedValue(from);
  const heart = useSharedValue(from);
  const line = useSharedValue(from);
  const tag = useSharedValue(from);
  const cover = useSharedValue(1);

  useEffect(() => {
    // 그림을 읽지 못하더라도 기본 시작 화면에 멈춰 있지 않게 합니다.
    const timer = setTimeout(hideNativeSplash, 800);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (reduce) return;
    word.value = withDelay(
      WORD_AT,
      withTiming(1, { duration: WORD_MS, easing: Easing.bezier(0.45, 0.1, 0.35, 1) }),
    );
    heart.value = withDelay(HEART_AT, withSpring(1, { mass: 1, damping: 11, stiffness: 180 }));
    line.value = withDelay(LINE_AT, withTiming(1, { duration: LINE_MS, easing: Easing.out(Easing.quad) }));
    tag.value = withDelay(TAG_AT, withTiming(1, { duration: 800, easing: SOFT }));
  }, [heart, line, reduce, tag, word]);

  useEffect(() => {
    if (!hide) return;
    cover.value = withTiming(0, { duration: 450 });
    const timer = setTimeout(() => {
      setGone(true);
      useSplashStore.setState({ done: true });
    }, 480);
    return () => clearTimeout(timer);
  }, [cover, hide]);

  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.value }));
  // 글자를 가린 창을 왼쪽에서 오른쪽으로 넓혀 손으로 쓰는 느낌을 냅니다.
  const wordStyle = useAnimatedStyle(() => ({ width: word.value * width * COVER.wordEnd }));
  const heartStyle = useAnimatedStyle(() => ({
    opacity: Math.min(heart.value * 2, 1),
    transform: [{ scale: 0.2 + heart.value * 0.8 }],
  }));
  const tagStyle = useAnimatedStyle(() => ({
    opacity: tag.value,
    transform: [{ translateY: (1 - tag.value) * 8 }],
  }));
  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: (1 - line.value) * (SCRIBBLE_LEN + 4) }));

  if (gone) return null;
  const unit = width / COVER.width;
  const heartSize = 48 * unit;
  return (
    <Animated.View
      pointerEvents={hide ? 'none' : 'auto'}
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colors.bg, alignItems: 'center', zIndex: 1000 },
        coverStyle,
      ]}>
      <View style={{ width, height: '100%' }}>
        <Image
          source={ART[colors.art]}
          contentFit="cover"
          contentPosition="bottom"
          onLoad={hideNativeSplash}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: window.height * COVER.top,
            width,
            height: textHeight,
          }}>
          <Animated.View style={[{ height: '100%', overflow: 'hidden' }, wordStyle]}>
            <Svg width={width} height={textHeight} viewBox={VIEW_BOX}>
              <Path
                transform={COVER.word}
                d={WORD_PATH}
                fill={colors.word}
                stroke={colors.word}
                strokeWidth={1.7}
              />
            </Svg>
          </Animated.View>
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: COVER.heartX * unit - heartSize / 2,
                top: COVER.heartY * unit - heartSize / 2,
              },
              heartStyle,
            ]}>
            <Svg width={heartSize} height={heartSize} viewBox="-24 -24 48 48">
              <Path
                d={COVER_HEART_PATH}
                fill="none"
                stroke={colors.accent}
                strokeWidth={2.5}
                strokeLinejoin="round"
              />
            </Svg>
          </Animated.View>
          <Svg style={StyleSheet.absoluteFill} width={width} height={textHeight} viewBox={VIEW_BOX}>
            <AnimatedPath
              d={SCRIBBLE_PATH}
              fill="none"
              stroke={colors.accent}
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={[SCRIBBLE_LEN, SCRIBBLE_LEN + 20]}
              animatedProps={lineProps}
            />
          </Svg>
          <Animated.View style={[StyleSheet.absoluteFill, tagStyle]}>
            <Svg width={width} height={textHeight} viewBox={VIEW_BOX}>
              <Path transform={COVER.tagline} d={TAGLINE_PATH} fill={colors.tag} />
            </Svg>
          </Animated.View>
        </View>
      </View>
    </Animated.View>
  );
}

/**
 * 앱을 처음 켤 때 화면을 덮는 그림 표지.
 * 첫 화면이 준비되면(markAppReady) 최소 3초, 최대 5초 규칙에 맞춰 부드럽게 사라집니다.
 */
export function SplashCover() {
  return Platform.OS === 'web' ? <WebSplashCover /> : <NativeSplashCover />;
}
