import { useQuery } from '@tanstack/react-query';

import { matchesKey } from '@/features/chat/api';
import { signPhotoPaths } from '@/features/photos/api';
import type { MemberProfile } from '@/features/profile/member';
import { queryClient } from '@/lib/query-client';
import { supabase } from '@/lib/supabase';

/** 주선자가 소개한 사람. 상대가 답했는지는 서버가 알려주지 않습니다 (둘 다 수락하면 match_id 가 생깁니다). */
export type Introduction = {
  id: string;
  sent_at: string;
  /** 내가 "만나볼래요"를 눌렀는지. 넘긴 소개는 목록에 오지 않습니다 */
  accepted: boolean;
  match_id: string | null;
  reasons: string[];
  difference: string;
  question: string;
  /** 내가 주선자에게 쓴 글 중 상대가 찾던 점. 나에게만 옵니다 (supabase_matchmaker_6.sql 실행 전에는 없음) */
  my_points?: string[];
  person: Omit<MemberProfile, 'match_id'> & { distance_km: number };
};

export type Introductions = {
  items: Introduction[];
  /** 오늘 조건에 맞는 사람을 찾지 못했으면 true */
  none_today: boolean;
  /** 매일 저녁 8시 자동 소개가 켜져 있으면 true (supabase_matchmaker_5.sql 실행 전에는 없음) */
  auto?: boolean;
};

const introductionKey = (userId: string | undefined) => ['introduction', userId] as const;

/** 지금 볼 수 있는 소개. 답하지 않은 소개가 맨 앞입니다. DB 에 아직 기능이 없으면(SQL 실행 전) null */
export function useIntroductions(userId: string | undefined) {
  return useQuery({
    queryKey: introductionKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<Introductions | null> => {
      const { data, error } = await supabase.rpc('my_introduction');
      if (error?.code === 'PGRST202') return null;
      if (error) throw error;
      const result = data as Introductions | null;
      if (!result) return null;
      const urls = await signPhotoPaths(result.items.flatMap((item) => item.person.photo_paths));
      return {
        ...result,
        items: result.items.map((item) => ({
          ...item,
          person: {
            ...item.person,
            photoUrls: item.person.photo_paths.flatMap((path) => urls.get(path) ?? []),
          },
        })),
      };
    },
  });
}

/** 소개를 열어 봤다는 기록. 실패해도 화면에는 영향이 없습니다. */
export async function openIntroduction(id: string) {
  await supabase.rpc('open_introduction', { p_id: id });
}

/** 답하기. 둘 다 수락했으면 대화 id, 아니면 null (상대가 넘겼는지, 아직 안 봤는지는 구별되지 않습니다) */
export async function decideIntroduction(userId: string, id: string, accept: boolean) {
  const { data, error } = await supabase.rpc('decide_introduction', { p_id: id, p_accept: accept });
  if (error) throw error;
  const matchId = (data as string | null) ?? null;
  if (matchId) queryClient.invalidateQueries({ queryKey: matchesKey });
  await queryClient.invalidateQueries({ queryKey: introductionKey(userId) });
  return matchId;
}

export function refreshIntroductions(userId: string) {
  return queryClient.invalidateQueries({ queryKey: introductionKey(userId) });
}
