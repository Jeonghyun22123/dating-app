import { useQuery } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';

import { refreshEmbedding } from '@/features/profile/api';
import { queryClient } from '@/lib/query-client';
import { supabase } from '@/lib/supabase';

export type InterviewQuestion = {
  id: string;
  question: string;
  options: string[];
  max_choices: number;
  placeholder: string | null;
  default_public: boolean;
};

export type InterviewAnswer = {
  question_id: string;
  choices: string[];
  custom_text: string | null;
  is_public: boolean;
  skipped: boolean;
};

/** 소개 초안의 한 문장. sources 는 근거가 된 답변(질문 id)이나 'purpose' | 'hobbies' 입니다 */
export type IntroSentence = { text: string; sources: string[] };

export type Interview = {
  /** AI 안내문 버전. 서버가 올리면 다시 동의를 받습니다 */
  notice_version: string;
  /** true 동의, false 거부·철회, null 아직 묻지 않음 */
  consent: boolean | null;
  finished: boolean;
  questions: InterviewQuestion[];
  answers: InterviewAnswer[];
  draft: { sentences: IntroSentence[]; source: 'ai' | 'fallback' } | null;
  /** 오늘 더 쓸 수 있는 AI 횟수 */
  remaining: number;
};

/** 내 주선자 화면의 질문 하나. answer 가 null 이면 아직 답하지 않은 질문입니다 */
export type MyAnswer = InterviewQuestion & {
  kind: 'signup' | 'daily';
  is_active: boolean;
  answer: InterviewAnswer | null;
};

export type TodayQuestion = { id: string; question: string };

const interviewKey = (userId: string | undefined) => ['interview', userId] as const;

/** 내 인터뷰 상태. DB 에 아직 기능이 없으면(SQL 실행 전) null 이라 가입이 인터뷰 없이 이어집니다. */
export function useInterview(userId: string | undefined) {
  return useQuery({
    queryKey: interviewKey(userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_interview');
      if (error?.code === 'PGRST202') return null;
      if (error) throw error;
      return data as Interview | null;
    },
  });
}

const answersKey = (userId: string | undefined) => ['my-answers', userId] as const;
const todayKey = (userId: string | undefined) => ['today-question', userId] as const;

/** 내 주선자의 질문과 답변. DB 에 아직 기능이 없으면(SQL 실행 전) null */
export function useMyAnswers(userId: string | undefined) {
  return useQuery({
    queryKey: answersKey(userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_answers');
      if (error?.code === 'PGRST202') return null;
      if (error) throw error;
      return data as MyAnswer[] | null;
    },
  });
}

/** 오늘의 질문. 답했거나 건너뛰었거나 DB 에 아직 기능이 없으면 null */
export function useTodayQuestion(userId: string | undefined) {
  return useQuery({
    queryKey: todayKey(userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('today_question');
      if (error?.code === 'PGRST202') return null;
      if (error) throw error;
      return data as TodayQuestion | null;
    },
  });
}

/** 오늘은 그만 보기. 화면에서 먼저 치우고 저장합니다 (실패하면 다음에 열 때 다시 보입니다). */
export async function skipTodayQuestion(userId: string) {
  queryClient.setQueryData(todayKey(userId), null);
  await supabase.rpc('skip_today_question');
}

/** 답변이 바뀐 뒤 내 주선자 목록과 홈의 오늘의 질문을 새로 읽습니다. */
export async function refreshAnswers(userId: string) {
  queryClient.invalidateQueries({ queryKey: todayKey(userId) });
  await queryClient.invalidateQueries({ queryKey: answersKey(userId) });
}

export async function deleteAnswer(userId: string, questionId: string) {
  const { error } = await supabase.rpc('delete_interview_answer', { p_question: questionId });
  if (error) throw error;
  queryClient.invalidateQueries({ queryKey: interviewKey(userId) });
  await refreshAnswers(userId);
}

/** 서버 함수들은 바뀐 뒤의 내 상태를 통째로 돌려주므로 그대로 화면에 반영합니다. */
async function call(userId: string, name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  queryClient.setQueryData(interviewKey(userId), data as Interview);
  return data as Interview;
}

export async function setAiConsent(userId: string, version: string, agreed: boolean) {
  const next = await call(userId, 'set_ai_consent', { p_version: version, p_agreed: agreed });
  if (agreed) refreshEmbedding();
  return next;
}

export function saveAnswer(
  userId: string,
  questionId: string,
  answer: { choices: string[]; custom: string } | 'skip',
) {
  return call(userId, 'save_interview_answer', {
    p_question: questionId,
    p_choices: answer === 'skip' ? [] : answer.choices,
    p_custom: answer === 'skip' ? null : answer.custom,
    p_skipped: answer === 'skip',
  });
}

export function setAnswerVisibility(userId: string, questionId: string, isPublic: boolean) {
  return call(userId, 'set_answer_visibility', { p_question: questionId, p_public: isPublic });
}

/** 확인한 소개를 프로필에 저장하고 인터뷰를 마칩니다. 빈 글이면 소개 없이 넘어갑니다. */
export async function saveIntro(userId: string, bio: string) {
  const next = await call(userId, 'save_intro', { p_bio: bio });
  // 동의하지 않은 회원이면 서버가 알아서 건너뜁니다.
  if (bio.trim()) refreshEmbedding();
  return next;
}

/** 오늘 쓸 수 있는 횟수를 다 쓴 경우 */
export class AiLimitError extends Error {}

/** AI 에게 소개 초안을 부탁합니다. 끝나면 내 상태에 초안이 들어 있습니다. */
export async function writeIntro(userId: string) {
  const { error } = await supabase.functions.invoke('matchmaker-write');
  const limited = error instanceof FunctionsHttpError && error.context?.status === 429;
  // 실패했어도 남은 횟수는 바뀌었을 수 있어 항상 새로 읽습니다.
  await queryClient.invalidateQueries({ queryKey: interviewKey(userId) });
  if (limited) throw new AiLimitError();
  if (error) throw error;
}

/** 답변 하나로 소개에 더할 문장을 받습니다. AI 를 쓸 수 없으면 고른 보기로 만든 기본 문장이 옵니다. */
export async function writeSentence(userId: string, questionId: string) {
  const { data, error } = await supabase.functions.invoke<{ source: 'ai' | 'fallback'; sentence?: string }>(
    'matchmaker-write',
    { body: { mode: 'sentence', question_id: questionId } },
  );
  await queryClient.invalidateQueries({ queryKey: interviewKey(userId) });
  if (error || typeof data?.sentence !== 'string') throw error ?? new Error('no_sentence');
  return { source: data.source, sentence: data.sentence };
}

export function answerOf(interview: Interview, questionId: string) {
  return interview.answers.find((answer) => answer.question_id === questionId);
}

/** 화면에 보여줄 답변 한 줄 */
export function answerText(answer: InterviewAnswer) {
  return [...answer.choices, answer.custom_text].filter(Boolean).join(', ');
}

/** 공개를 켠 답변. 하나라도 있어야 AI 가 소개를 쓸 수 있습니다 */
export function publicAnswers(interview: Interview) {
  return interview.answers.filter((answer) => !answer.skipped && answer.is_public);
}

/** 초안에서 비공개로 바꾼 답변을 근거로 쓴 문장을 뺀 나머지 */
export function visibleSentences(interview: Interview) {
  const hidden = interview.answers.filter((answer) => !answer.is_public).map((answer) => answer.question_id);
  return (interview.draft?.sentences ?? []).filter(
    (sentence) => !sentence.sources.some((source) => hidden.includes(source)),
  );
}
