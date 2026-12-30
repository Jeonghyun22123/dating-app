import { type ReactNode, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { TitleLine } from '@/components/ui/title-line';
import { TopBar } from '@/components/ui/top-bar';
import { useThemeColors } from '@/theme/theme-view';
import { useMarkAppReady } from '@/features/splash/store';

/** 가입 화면처럼 위쪽 머리 영역을 바깥에서 따로 그릴 때 넘기는 값 */
export type JourneyFrame = {
  /** 제목 위의 한마디 */
  note: string;
  /** 화면 맨 위에서 머리 영역 끝까지의 높이 (시계 줄 포함). 키보드가 버튼을 가리지 않게 계산할 때 씁니다 */
  headerHeight: number;
};

type Props = {
  title?: string;
  subtitle?: string;
  /** 있으면 위쪽 여백과 상단 바 없이, 바깥에서 그린 머리 영역 아래에 들어갑니다 */
  journey?: JourneyFrame;
  children: ReactNode;
  /** 화면 아래에 고정되는 영역 (주로 버튼) */
  footer?: ReactNode;
  /** 있으면 화면 위에 고정된 상단 바에 뒤로 가기를 보여줍니다 */
  onBack?: () => void;
  /** 상단 바 가운데에 늘 보이는 제목. 없으면 큰 제목이 스크롤로 가려졌을 때만 title 을 보여줍니다 */
  barTitle?: string;
  /** 상단 바 오른쪽 버튼 (IconButton) */
  barRight?: ReactNode;
  /** 제목 위에 넣을 내용 (예: 로그인 화면의 로고) */
  hero?: ReactNode;
  /** 시계 줄·홈 바 여백을 넣을 방향. 탭 화면은 아래를 탭 바가 차지하므로 TAB_EDGES 를 넘깁니다 */
  edges?: readonly Edge[];
};

const ALL_EDGES: readonly Edge[] = ['top', 'right', 'bottom', 'left'];
/** 탭 화면용: 탭 바가 이미 홈 바 여백을 가지고 있어 아래쪽을 뺍니다 */
export const TAB_EDGES: readonly Edge[] = ['top', 'right', 'left'];

const BELOW_HEADER_EDGES: readonly Edge[] = ['right', 'bottom', 'left'];

/** 이만큼 스크롤하면 큰 제목이 상단 바에 가려진 것으로 봅니다 (px) */
const TITLE_HIDDEN_AT = 40;

/** 모든 화면의 공통 틀: 안전 영역, 키보드 대응, 스크롤, 웹에서의 최대 너비. */
export function Screen({
  title,
  subtitle,
  journey,
  children,
  footer,
  onBack,
  barTitle,
  barRight,
  hero,
  edges = journey ? BELOW_HEADER_EDGES : ALL_EDGES,
}: Props) {
  const [scrollY, setScrollY] = useState<'top' | 'moved' | 'titleHidden'>('top');
  // 일반 화면이 그려지면 첫 화면 준비가 끝난 것으로 보고 표지를 걷습니다.
  useMarkAppReady();
  return (
    <SafeAreaView edges={edges} className="flex-1 bg-bg">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={journey?.headerHeight ?? 0}>
        {onBack ? (
          <TopBar
            onBack={onBack}
            title={barTitle ?? (scrollY === 'titleHidden' ? title : undefined)}
            right={barRight}
            divider={scrollY !== 'top'}
          />
        ) : null}
        <ScrollView
          className="flex-1"
          contentContainerClassName={`items-center px-6 pb-8 ${onBack ? 'pt-3' : journey ? 'pt-5' : 'pt-10'}`}
          scrollEventThrottle={32}
          onScroll={(event) => {
            const y = event.nativeEvent.contentOffset.y;
            // 값이 바뀔 때만 다시 그려지도록 세 단계로만 기억합니다.
            setScrollY(y > TITLE_HIDDEN_AT ? 'titleHidden' : y > 2 ? 'moved' : 'top');
          }}
          keyboardShouldPersistTaps="handled">
          <View className="w-full max-w-md gap-6">
            {hero}
            {title ? (
              <View className="gap-2">
                {journey ? (
                  <Text className="text-base font-semibold text-brand-600">{journey.note}</Text>
                ) : null}
                <Text className="text-3xl font-bold text-fg">{title}</Text>
                {/* 뒤로 가기가 없는 첫 화면(탭, 로그인)에만 손그림 밑줄을 둡니다 */}
                {onBack || journey ? null : <TitleLine />}
                {subtitle ? <Text className="text-base leading-6 text-muted">{subtitle}</Text> : null}
              </View>
            ) : null}
            {children}
          </View>
        </ScrollView>
        {footer ? (
          <View className="items-center border-t border-line bg-bg px-6 py-4">
            <View className="w-full max-w-md gap-3">{footer}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function LoadingScreen() {
  const colors = useThemeColors();
  return (
    <View className="flex-1 items-center justify-center bg-bg">
      <ActivityIndicator size="large" color={colors.brand} />
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <Text className="text-sm text-danger">{children}</Text> : null;
}
