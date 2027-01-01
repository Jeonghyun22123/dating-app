import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { CARD } from '@/components/ui/card';
import { SectionTitle } from '@/components/ui/section-title';
import { Text } from '@/components/ui/text';
import { type Note, type NoteKind, useNotes } from '@/features/matchmaker/notes';
import { useThemeColors } from '@/theme/theme-view';

const ROWS: Record<NoteKind, { title: string; empty: string }> = {
  about: { title: '나는 이런 사람이에요', empty: '어필하고 싶은 나의 스펙' },
  want: { title: '이런 사람을 원해요', empty: '만나고 싶은 사람' },
};

function preview(note: Note | undefined, empty: string) {
  if (!note) return empty;
  return note.facts ? note.body : '주선자가 아직 읽지 않았어요';
}

function NoteRow({ kind, note }: { kind: NoteKind; note: Note | undefined }) {
  const router = useRouter();
  const colors = useThemeColors();
  const { title, empty } = ROWS[kind];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/matchmaker/${kind}`)}
      className="min-h-14 flex-row items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 active:bg-field">
      <View className="flex-1 gap-0.5">
        <Text className="text-base text-fg">{title}</Text>
        <Text numberOfLines={1} className="text-sm text-muted">
          {preview(note, empty)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.subtle} />
    </Pressable>
  );
}

/** 내 주선자 화면의 "주선자에게만 하는 말". 기능이 아직 열리지 않았으면 보이지 않습니다. */
export function NotesSection({ userId }: { userId: string }) {
  const { data } = useNotes(userId);
  if (!data) return null;

  return (
    <View className="gap-2">
      <SectionTitle>주선자에게만 하는 말</SectionTitle>
      <Text className="text-sm leading-5 text-muted">
        쓴 글은 다른 회원에게 보이지 않고, 어울리는 사람을 찾을 때 써요.
      </Text>
      <View className={`overflow-hidden ${CARD}`}>
        <NoteRow kind="about" note={data.about} />
        <NoteRow kind="want" note={data.want} />
      </View>
    </View>
  );
}

/** 만남 조건 화면 아래의 "이런 사람을 원해요" 한 칸. 하루 한 명 소개에만 쓰인다는 것과 쓰임새를 함께 알립니다. */
export function WantNoteField({ userId }: { userId: string }) {
  const { data } = useNotes(userId);
  if (!data) return null;

  return (
    <View className="gap-2">
      <Text className="text-sm font-medium text-muted">주선자에게만 하는 말</Text>
      <View className={`overflow-hidden ${CARD}`}>
        <NoteRow kind="want" note={data.want} />
      </View>
      <Text className="text-sm leading-5 text-subtle">
        하루 한 명 소개에만 써요. 담배나 술이 싫다고 쓰면 그런 사람은 빼고 찾고, 나머지는 누구를 먼저 소개할지
        정할 때 참고해요.
      </Text>
    </View>
  );
}
