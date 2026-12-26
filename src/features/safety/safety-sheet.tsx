import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { ThemeView } from '@/theme/theme-view';

import { blockUser, REPORT_REASONS, reportUser, type ReportReason } from './api';

type Props = {
  visible: boolean;
  onClose: () => void;
  myId: string;
  target: { id: string; nickname: string };
  /** 채팅방에서 열었을 때만 전달 → 신고 시 대화 증거가 함께 접수됩니다. */
  matchId?: string;
  /** 매칭 해제 메뉴를 보여줄지 (채팅방 전용) */
  onUnmatch?: () => Promise<void>;
  /** 차단·해제 등으로 이 상대를 더 볼 수 없게 된 뒤 호출 */
  onRemoved: () => void;
};

type Mode = 'menu' | 'report' | 'reported' | 'confirmBlock' | 'confirmUnmatch';

const NO_KEYBOARD = { paddingTop: 0, paddingBottom: 0 };

/**
 * 아이폰 웹은 키보드가 올라와도 화면 높이가 그대로라 시트 아래쪽이 키보드에 가려집니다.
 * 실제로 보이는 영역(visualViewport)에 맞춰 위아래 여백을 돌려줍니다. (앱은 KeyboardAvoidingView 가 처리)
 */
function useWebKeyboardPadding(enabled: boolean) {
  const [padding, setPadding] = useState(NO_KEYBOARD);
  useEffect(() => {
    const viewport = Platform.OS === 'web' && enabled ? window.visualViewport : null;
    if (!viewport) return;
    const update = () => {
      const hidden = window.innerHeight - viewport.height;
      // 손가락으로 확대한 상태(scale)는 키보드가 아닙니다.
      if (hidden < 150 || viewport.scale > 1.01) return setPadding(NO_KEYBOARD);
      const paddingTop = Math.max(viewport.offsetTop, 0);
      setPadding({ paddingTop, paddingBottom: Math.max(hidden - paddingTop, 0) });
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      setPadding(NO_KEYBOARD);
    };
  }, [enabled]);
  return padding;
}

/** 신고 · 차단 · 매칭 해제를 모아 둔 하단 시트. */
export function SafetySheet({ visible, onClose, myId, target, matchId, onUnmatch, onRemoved }: Props) {
  const [mode, setMode] = useState<Mode>('menu');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const webKeyboard = useWebKeyboardPadding(visible);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // 설명 입력칸에 커서가 있는지
  const typing = useRef(false);

  function close() {
    setMode('menu');
    setReason(null);
    setDescription('');
    setError(null);
    onClose();
  }

  async function run(action: () => Promise<void>, failMessage: string) {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch {
      setError(failMessage);
    } finally {
      setBusy(false);
    }
  }

  const handleReport = () =>
    run(async () => {
      if (!reason) return;
      await reportUser({ reporterId: myId, reportedUserId: target.id, matchId, reason, description });
      setMode('reported');
    }, '신고를 접수하지 못했어요. 잠시 후 다시 시도해 주세요.');

  const handleBlock = () =>
    run(async () => {
      await blockUser(myId, target.id);
      close();
      onRemoved();
    }, '차단하지 못했어요. 잠시 후 다시 시도해 주세요.');

  const handleUnmatch = () =>
    run(async () => {
      await onUnmatch?.();
      close();
      onRemoved();
    }, '매칭을 해제하지 못했어요. 잠시 후 다시 시도해 주세요.');

  const title = {
    menu: `${target.nickname}님`,
    report: '신고 사유를 선택해 주세요',
    reported: '신고가 접수되었어요',
    confirmBlock: `${target.nickname}님을 차단할까요?`,
    confirmUnmatch: `${target.nickname}님과 매칭을 해제할까요?`,
  }[mode];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      {/* Modal 은 별도 창에 그려지므로 테마 색을 다시 적용합니다 */}
      <ThemeView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          style={[{ flex: 1 }, webKeyboard]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {/* 내용이 길어도 위쪽에 바깥 영역이 남아 눌러서 닫을 수 있습니다 */}
          <Pressable
            accessibilityLabel="닫기"
            className="flex-1 bg-black/50"
            style={{ minHeight: insets.top + 24 }}
            onPress={close}
          />
          {/* 제목과 아래 버튼은 고정하고, 자리가 모자라면 가운데 내용만 스크롤합니다 */}
          <View className="shrink items-center bg-card px-6 pb-8 pt-6">
            <View className="w-full max-w-md shrink gap-3">
              <Text className="text-lg font-bold text-fg">{title}</Text>

              <ScrollView
                ref={scrollRef}
                // 입력칸 포커스 테두리가 스크롤 영역 가장자리에서 잘리지 않도록 4px 여유를 둡니다.
                className="-m-1 shrink grow-0"
                contentContainerClassName="gap-3 p-1"
                keyboardShouldPersistTaps="handled"
                // 키보드가 올라와 자리가 줄어들면 입력칸이 보이도록 끝까지 내립니다.
                onLayout={() => {
                  if (typing.current) scrollRef.current?.scrollToEnd({ animated: false });
                }}>
                {mode === 'menu' ? (
                  <>
                    <Button title="신고하기" variant="secondary" onPress={() => setMode('report')} />
                    <Button title="차단하기" variant="danger" onPress={() => setMode('confirmBlock')} />
                    {onUnmatch ? (
                      <Button title="매칭 해제" variant="danger" onPress={() => setMode('confirmUnmatch')} />
                    ) : null}
                    <Text className="text-sm leading-5 text-muted">
                      차단하면 서로의 추천과 채팅 목록에서 사라지고, 상대에게는 알림이 가지 않아요.
                    </Text>
                  </>
                ) : null}

                {mode === 'confirmBlock' ? (
                  <Text className="text-base leading-6 text-muted">
                    서로의 추천과 채팅 목록에서 사라지고, 나누던 대화도 더 볼 수 없어요. 상대에게는 알림이
                    가지 않아요.{'\n'}
                    <Text className="font-semibold text-fg">차단하면 되돌릴 수 없어요.</Text>
                  </Text>
                ) : null}

                {mode === 'confirmUnmatch' ? (
                  <Text className="text-base leading-6 text-muted">
                    대화가 종료되어 서로 메시지를 보낼 수 없어요. 지난 대화는 채팅 목록에 남아요.{'\n'}
                    <Text className="font-semibold text-fg">해제하면 되돌릴 수 없어요.</Text>
                  </Text>
                ) : null}

                {mode === 'report' ? (
                  <>
                    {REPORT_REASONS.map((item) => {
                      const selected = reason === item.value;
                      return (
                        <Pressable
                          key={item.value}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected }}
                          aria-checked={selected}
                          onPress={() => setReason(item.value)}
                          className={`rounded-2xl border px-4 py-3 ${selected ? 'border-brand-500 bg-brand-50' : 'border-line bg-card'}`}>
                          <Text
                            className={`text-base ${selected ? 'font-semibold text-brand-600' : 'text-fg'}`}>
                            {item.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                    <TextField
                      value={description}
                      onChangeText={setDescription}
                      placeholder="자세한 내용을 적어주세요 (선택)"
                      maxLength={1000}
                      onFocus={() => {
                        typing.current = true;
                      }}
                      onBlur={() => {
                        typing.current = false;
                      }}
                    />
                    {matchId ? (
                      <Text className="text-sm leading-5 text-muted">
                        신고하면 이 대화의 최근 메시지가 증거로 운영팀에 전달됩니다.
                      </Text>
                    ) : null}
                  </>
                ) : null}

                {mode === 'reported' ? (
                  <Text className="text-base leading-6 text-muted">
                    운영팀이 확인 후 조치할게요. 이 사용자를 더 보고 싶지 않다면 차단할 수 있어요.
                  </Text>
                ) : null}
              </ScrollView>

              {error ? <Text className="text-sm text-danger">{error}</Text> : null}
              {mode === 'report' ? (
                <Button title="신고 접수" onPress={handleReport} loading={busy} disabled={!reason} />
              ) : null}
              {mode === 'reported' ? (
                <Button title="차단하기" variant="danger" onPress={() => setMode('confirmBlock')} />
              ) : null}
              {mode === 'confirmBlock' ? (
                <Button title="차단하기" variant="danger" onPress={handleBlock} loading={busy} />
              ) : null}
              {mode === 'confirmUnmatch' ? (
                <Button title="매칭 해제하기" variant="danger" onPress={handleUnmatch} loading={busy} />
              ) : null}
              <Button
                title={mode === 'confirmBlock' || mode === 'confirmUnmatch' ? '취소' : '닫기'}
                variant="ghost"
                onPress={close}
                disabled={busy}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </ThemeView>
    </Modal>
  );
}
