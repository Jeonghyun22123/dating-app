import type { ReactNode } from 'react';
import { Modal, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { ThemeView } from '@/theme/theme-view';

type Props = {
  visible: boolean;
  /** 안드로이드 뒤로 가기, 웹 ESC 를 눌렀을 때 */
  onClose: () => void;
  title: string;
  /** 제목 위 그림 */
  art?: ReactNode;
  /** 축하 창: 제목을 24 크기 강조색으로 가운데에 둡니다. 보통 확인 창 제목은 20 */
  celebrate?: boolean;
  children: ReactNode;
};

/** 화면 가운데 뜨는 창의 공통 틀 (배경 어둡기 60%). 취소 버튼은 글자형(ghost)으로 넣습니다. */
export function Dialog({ visible, onClose, title, art, celebrate, children }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {/* Modal 은 별도 창에 그려지므로 테마 색을 다시 적용합니다 */}
      <ThemeView className="flex-1 items-center justify-center bg-black/60 px-6">
        <View accessibilityRole="alert" className="w-full max-w-sm gap-4 rounded-3xl bg-card p-6">
          {art}
          <Text
            className={
              celebrate ? 'text-center text-2xl font-bold text-brand-600' : 'text-xl font-bold text-fg'
            }>
            {title}
          </Text>
          {children}
        </View>
      </ThemeView>
    </Modal>
  );
}
