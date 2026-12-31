import { FunctionsHttpError } from '@supabase/supabase-js';
import { useQuery } from '@tanstack/react-query';

import { AiLimitError } from '@/features/matchmaker/api';
import { queryClient } from '@/lib/query-client';
import { supabase } from '@/lib/supabase';

/** 주선자에게만 하는 말. about: 나는 이런 사람이에요, want: 이런 사람을 원해요 */
export type NoteKind = 'about' | 'want';

/** AI 가 글에서 뽑은 내용. 항목과 값은 matchmaker-write 함수가 정합니다 */
type Facts = {
  height_cm?: number;
  job?: string;
  school?: string;
  income?: string;
  height_min?: number;
  height_max?: number;
  jobs?: string[];
  schools?: string[];
  income_min?: string;
  grad_school?: boolean;
  smoking?: string;
  drinking?: string;
  points?: string[];
};

/** facts 가 null 이면 주선자가 아직 읽지 않은 글입니다 */
export type Note = { body: string; facts: Facts | null };
export type Notes = Partial<Record<NoteKind, Note>>;

export const NOTE_MAX = 500;

const notesKey = (userId: string | undefined) => ['matchmaker-notes', userId] as const;

/** 내가 쓴 글. 아직 열리지 않은 기능이면(SQL 실행 전, 안내문 4판 전) null */
export function useNotes(userId: string | undefined) {
  return useQuery({
    queryKey: notesKey(userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_notes');
      if (error?.code === 'PGRST202') return null;
      if (error) throw error;
      return data as Notes | null;
    },
  });
}

/** 저장합니다. 빈 글이면 지웁니다. */
export async function saveNote(userId: string, kind: NoteKind, body: string) {
  const { data, error } = await supabase.rpc('save_note', { p_kind: kind, p_body: body });
  if (error) throw error;
  queryClient.setQueryData(notesKey(userId), data as Notes);
  return (data as Notes)[kind];
}

/** 저장한 글을 주선자(AI)가 읽고 매칭에 쓸 내용을 뽑습니다. */
export async function readNote(userId: string, kind: NoteKind) {
  const { error } = await supabase.functions.invoke('matchmaker-write', { body: { mode: 'note', kind } });
  if (error instanceof FunctionsHttpError && error.context?.status === 429) throw new AiLimitError();
  if (error) throw error;
  await queryClient.invalidateQueries({ queryKey: notesKey(userId) });
}

/** 뽑은 내용을 짧은 말로. 본인 화면에만 보여줍니다 */
export function factLabels(facts: Facts): string[] {
  const { height_cm, height_min, height_max, smoking, drinking } = facts;
  return [
    height_cm && `키 ${height_cm}cm`,
    height_min && height_max
      ? `키 ${height_min}~${height_max}cm`
      : height_min
        ? `키 ${height_min}cm 이상`
        : height_max && `키 ${height_max}cm 이하`,
    facts.job,
    ...(facts.jobs ?? []),
    facts.school,
    ...(facts.schools ?? []),
    facts.grad_school && '대학원',
    facts.income && `연봉 ${facts.income}`,
    facts.income_min && `연봉 ${facts.income_min} 이상`,
    smoking && `담배 ${smoking}`,
    drinking && `술 ${drinking}`,
    ...(facts.points ?? []),
  ].filter((label): label is string => !!label);
}
