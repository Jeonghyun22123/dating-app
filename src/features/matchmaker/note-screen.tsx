import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { CARD } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { ErrorText, LoadingScreen, Screen } from '@/components/ui/screen';
import { SectionTitle } from '@/components/ui/section-title';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { IconButton } from '@/components/ui/top-bar';
import { AiLimitError, useInterview } from '@/features/matchmaker/api';
import {
  factLabels,
  type Note,
  NOTE_MAX,
  type NoteKind,
  readNote,
  saveNote,
  useNotes,
} from '@/features/matchmaker/notes';
import { AnalyticsEvent, track } from '@/lib/analytics';
import { useAuthStore } from '@/stores/auth-store';

const COPY: Record<
  NoteKind,
  { title: string; subtitle: string; placeholder: string; notice: string; tip: string }
> = {
  about: {
    title: '나는 이런 사람이에요',
    subtitle: '상대방에게 어필하고 싶은 나의 스펙을 써주세요.',
    placeholder: '예: 키는 178이고 대기업에 다녀요. 담배는 안 피우고 술은 가끔 한 잔 해요.',
    notice: '이 내용은 다른 회원 누구도 볼 수 없고, 매칭용으로만 사용됩니다.',
    tip: '이름, 연락처, 회사 이름, 재산은 적지 마세요. 키나 학력처럼 분명한 내용만 매칭에 써요.',
  },
  want: {
    title: '이런 사람을 원해요',
    subtitle: '만나고 싶은 사람을 편하게 말해 주세요.',
    placeholder: '예: 다정하게 말하고 산책을 좋아하는 사람. 키는 175 이상, 담배는 안 피웠으면 좋겠어요.',
    notice:
      '쓴 글은 다른 회원이 볼 수 없어요. 다만 소개받은 상대와 맞은 점(키, 직장, 학력, 담배, 술)은 그 상대에게 "찾던 점"으로 보여요.',
    tip: '담배를 싫어하거나 술을 많이 마시는 사람이 싫다고 쓰면 그런 분은 빼고 소개해요. 나머지는 참고해서 골라요.',
  },
};

/** 내 주선자 > 주선자에게만 하는 말. 쓰고 저장하면 주선자가 읽고 매칭에 쓸 내용을 뽑습니다. */
export function NoteScreen({ kind }: { kind: NoteKind }) {
  const router = useRouter();
  const userId = useAuthStore((s) => s.session?.user.id);
  const notes = useNotes(userId);
  const interview = useInterview(userId);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/matchmaker'));
  const copy = COPY[kind];

  if (!userId || notes.isPending || interview.isPending) return <LoadingScreen />;
  if (!notes.data || !interview.data) {
    return (
      <Screen title="화면을 불러오지 못했어요" subtitle="인터넷 연결을 확인해 주세요." onBack={back}>
        <Button
          title="다시 시도"
          variant="secondary"
          onPress={() => {
            notes.refetch();
            interview.refetch();
          }}
          loading={notes.isFetching || interview.isFetching}
        />
      </Screen>
    );
  }
  const note = notes.data[kind];
  if (interview.data.consent !== true && !note) {
    return (
      <Screen
        title={copy.title}
        subtitle={copy.subtitle}
        onBack={back}
        footer={<Button title="AI 사용 안내 보기" onPress={() => router.push('/ai-consent')} />}>
        <Text className="text-base leading-6 text-muted">
          AI 주선자가 글을 읽고 어울리는 사람을 찾아요. 안내를 읽고 AI 사용을 켜면 쓸 수 있어요.
        </Text>
      </Screen>
    );
  }
  return (
    <NoteForm userId={userId} kind={kind} note={note} consent={interview.data.consent === true} back={back} />
  );
}

function NoteForm({
  userId,
  kind,
  note,
  consent,
  back,
}: {
  userId: string;
  kind: NoteKind;
  note: Note | undefined;
  consent: boolean;
  back: () => void;
}) {
  const router = useRouter();
  const copy = COPY[kind];
  const [text, setText] = useState(note?.body ?? '');
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changed = text.trim() !== (note?.body ?? '');
  const labels = !changed && note?.facts ? factLabels(note.facts) : null;
  // 저장은 됐지만 주선자가 읽지 못한 글은 고치지 않아도 다시 읽게 할 수 있습니다.
  const unread = !changed && !!note && !note.facts;

  async function save() {
    setError(null);
    setBusy('save');
    let saved = !changed;
    try {
      if (changed) {
        const next = await saveNote(userId, kind, text);
        saved = true;
        setText(next?.body ?? '');
      }
      await readNote(userId, kind);
      track(AnalyticsEvent.MatchmakerNoteSaved, { kind });
    } catch (e) {
      setError(
        !saved
          ? '저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'
          : e instanceof AiLimitError
            ? '글은 저장했어요. 오늘은 주선자가 더 읽을 수 없으니 내일 다시 읽기를 눌러 주세요.'
            : '글은 저장했는데 주선자가 아직 읽지 못했어요. 잠시 후 다시 읽기를 눌러 주세요.',
      );
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setError(null);
    setBusy('delete');
    try {
      await saveNote(userId, kind, '');
      setConfirmDelete(false);
      back();
    } catch {
      setConfirmDelete(false);
      setError('지우지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen
      title={copy.title}
      subtitle={copy.subtitle}
      onBack={back}
      barRight={
        note ? (
          <IconButton icon="trash-outline" label="글 지우기" onPress={() => setConfirmDelete(true)} />
        ) : undefined
      }
      footer={
        <>
          <ErrorText>{error}</ErrorText>
          {!consent ? (
            <Button title="AI 사용 안내 보기" onPress={() => router.push('/ai-consent')} />
          ) : labels ? (
            <Button title="완료" onPress={back} />
          ) : (
            <Button
              title={unread ? '다시 읽기' : '저장'}
              loading={busy === 'save'}
              disabled={busy !== null || !text.trim()}
              onPress={save}
            />
          )}
        </>
      }>
      {/* 작은 화면에서도 저장한 결과가 바로 보이게 입력칸 위에 둡니다 */}
      {labels ? (
        <View className="gap-2">
          <SectionTitle>주선자가 기억한 내용</SectionTitle>
          <View className={`gap-3 p-4 ${CARD}`}>
            {labels.length > 0 ? (
              <>
                <View className="flex-row flex-wrap gap-1.5">
                  {labels.map((label) => (
                    <View key={label} className="rounded-full bg-field px-3 py-1.5">
                      <Text className="text-sm text-fg">{label}</Text>
                    </View>
                  ))}
                </View>
                <Text className="text-sm leading-5 text-muted">
                  다르게 이해한 게 있으면 글을 고쳐서 다시 저장해 주세요.
                </Text>
              </>
            ) : (
              <Text className="text-base leading-6 text-muted">
                매칭에 쓸 만한 내용을 찾지 못했어요. 조금 더 구체적으로 써 주세요.
              </Text>
            )}
          </View>
        </View>
      ) : null}

      <View className="gap-2">
        {/* 글이 AI 업체에는 전달되므로 "아무도"가 아니라 "다른 회원 누구도"라고 적습니다 */}
        <Text className="text-sm font-semibold leading-5 text-brand-600">{copy.notice}</Text>
        <TextField
          accessibilityLabel={copy.title}
          value={text}
          onChangeText={setText}
          placeholder={copy.placeholder}
          multiline
          editable={consent && busy === null}
          style={{ minHeight: 176, lineHeight: 26 }}
          maxLength={NOTE_MAX}
          hint={`${text.length}/${NOTE_MAX}자`}
        />
        <Text className="text-sm leading-5 text-muted">{copy.tip}</Text>
        {consent ? null : (
          <Text className="text-sm leading-5 text-danger">
            AI 사용이 꺼져 있거나 안내가 새로 바뀌어서 지금은 매칭에 쓰지 않아요.
          </Text>
        )}
      </View>

      <Dialog visible={confirmDelete} onClose={() => setConfirmDelete(false)} title="글을 지울까요?">
        <Text className="text-base leading-6 text-muted">
          주선자가 기억한 내용도 함께 지워져서 더는 매칭에 쓰지 않아요.
        </Text>
        <Button title="글 지우기" variant="danger" loading={busy === 'delete'} onPress={remove} />
        <Button title="취소" variant="ghost" onPress={() => setConfirmDelete(false)} />
      </Dialog>
    </Screen>
  );
}
