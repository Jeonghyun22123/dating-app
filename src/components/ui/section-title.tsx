import { Text } from '@/components/ui/text';

/** 긴 화면을 나누는 구역 제목 (크기 18). 입력칸 하나의 이름표는 TextField 의 label 을 씁니다. */
export function SectionTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="text-lg font-bold text-fg">
      {children}
    </Text>
  );
}
