-- =====================================================================
-- Dating App · AI 주선자 4단계 (주선자에게만 하는 말) 마이그레이션
-- 선행 조건: supabase_matchmaker_3.sql 실행 완료
-- 사용법: Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 실행하세요.
--         여러 번 실행해도 됩니다. 기존 데이터는 지우지 않습니다.
--         나중에 supabase_matchmaker_3.sql 을 다시 실행했다면 이 파일도 다시 실행하세요.
--
-- 포함 내용
--   1. matchmaker_notes: "나는 이런 사람이에요"(about) 와 "이런 사람을 원해요"(want)
--   2. 회원용: my_notes / save_note
--   3. 서버 함수(matchmaker-write)용: note_material / save_note_facts
--   4. 소개 상대를 고를 때 서로 맞는 정도(note_fit)와 걸리는 것(note_conflict) 반영
--
-- 비밀을 지키는 방법
--   - 글과 AI 가 뽑은 내용(facts)은 본인만 my_notes 로 읽습니다. 다른 회원도 관리자 화면도 읽을 수 없습니다.
--   - 소개 카드를 쓰는 AI 에는 이 내용을 넘기지 않으므로 소개 이유에 드러나지 않습니다.
--   - AI 안내문 4판에 동의한 회원의 것만 씁니다. 동의를 철회하면 뽑은 내용은 바로 지웁니다.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. 테이블
-- ---------------------------------------------------------------------
create table if not exists matchmaker_notes (
  user_id uuid references profiles(id) on delete cascade not null,
  kind text not null check (kind in ('about', 'want')),
  body text not null check (char_length(body) between 1 and 500),
  -- AI 가 글에서 뽑은 내용. null 이면 아직 읽지 않은 글입니다.
  facts jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table matchmaker_notes enable row level security;
-- 아래 함수로만 읽고 씁니다 (정책과 권한 없음).
revoke all on matchmaker_notes from anon, authenticated;

-- 이 기능의 설명은 AI 안내문 4판부터 있습니다.
create or replace function public.notes_open()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select matchmaker_setting('notice_version', '1')::int >= 4;
$$;

-- 매칭에 써도 되는 내용. 동의하지 않았거나 아직 읽지 않았으면 null
create or replace function public.note_facts(p_user uuid, p_kind text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select n.facts from matchmaker_notes n
  where n.user_id = p_user and n.kind = p_kind
    and notes_open() and coalesce(ai_consent_state(p_user), false);
$$;

-- ---------------------------------------------------------------------
-- 2. 회원용
-- ---------------------------------------------------------------------
-- 내가 쓴 글. 안내문 4판 전에는 null 이라 앱에 메뉴가 보이지 않습니다.
create or replace function public.my_notes()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when notes_open() and auth.uid() is not null then coalesce(
    (select jsonb_object_agg(n.kind, jsonb_build_object('body', n.body, 'facts', n.facts))
     from matchmaker_notes n where n.user_id = auth.uid()), '{}'::jsonb) end;
$$;

-- 저장. 빈 글이면 지웁니다. 글이 바뀌면 예전 글에서 뽑은 내용은 버립니다.
create or replace function public.save_note(p_kind text, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  next_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if not is_active_user() then
    raise exception '이용할 수 없는 계정입니다.';
  end if;
  if p_kind is null or p_kind not in ('about', 'want') then
    raise exception '잘못된 요청입니다.';
  end if;
  if next_body is null then
    delete from matchmaker_notes where user_id = me and kind = p_kind;
    return my_notes();
  end if;
  if char_length(next_body) > 500 then
    raise exception '500자까지 쓸 수 있어요.';
  end if;
  -- 쓰지 못할 정보는 받지 않습니다.
  if not notes_open() or ai_consent_state(me) is distinct from true then
    raise exception 'AI 사용을 켠 뒤에 저장할 수 있어요.';
  end if;
  insert into matchmaker_notes as n (user_id, kind, body) values (me, p_kind, next_body)
  on conflict (user_id, kind) do update
    set body = excluded.body, facts = null, updated_at = clock_timestamp()
    where n.body is distinct from excluded.body;
  return my_notes();
end;
$$;

-- ---------------------------------------------------------------------
-- 3. 서버 함수용
-- ---------------------------------------------------------------------
create or replace function public.note_material(p_user uuid, p_kind text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'consent', notes_open() and coalesce(ai_consent_state(p.id), false),
    'body', (select n.body from matchmaker_notes n where n.user_id = p.id and n.kind = p_kind)
  )
  from profiles p where p.id = p_user and not p.is_banned;
$$;

-- 읽는 사이에 글이 바뀌었거나 동의를 철회했으면 저장하지 않습니다.
create or replace function public.save_note_facts(p_user uuid, p_kind text, p_body text, p_facts jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not notes_open() or ai_consent_state(p_user) is distinct from true then
    return false;
  end if;
  update matchmaker_notes set facts = p_facts
  where user_id = p_user and kind = p_kind and body = p_body;
  return found;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. 매칭
-- ---------------------------------------------------------------------
-- 싫다고 분명히 적은 것에 상대가 해당하는지. 상대가 적지 않았으면 걸리지 않습니다.
create or replace function public.note_conflict(p_want jsonb, p_about jsonb)
returns boolean
language sql
immutable
as $$
  select coalesce(p_want ->> 'smoking' = '안 피움' and p_about ->> 'smoking' = '피움', false)
      or coalesce(p_want ->> 'drinking' in ('안 마심', '가볍게') and p_about ->> 'drinking' = '자주 마심', false);
$$;

-- 원하는 점과 맞는 정도. 순서를 정하는 데만 쓰고, 한쪽이 적지 않은 항목은 0점입니다.
-- 연봉은 확인할 수 없고 악용되기 쉬워 가장 약하게 반영합니다.
create or replace function public.note_fit(p_want jsonb, p_about jsonb)
returns int
language sql
immutable
as $$
  select case when p_want is null or p_about is null then 0 else
    case
      when p_about ->> 'height_cm' is null
        or (p_want ->> 'height_min' is null and p_want ->> 'height_max' is null) then 0
      when (p_about ->> 'height_cm')::int
        between coalesce((p_want ->> 'height_min')::int, 0) and coalesce((p_want ->> 'height_max')::int, 999) then 3
      else -3
    end
    + case
        when p_about ->> 'job' is null or coalesce(jsonb_array_length(p_want -> 'jobs'), 0) = 0 then 0
        when p_want -> 'jobs' ? (p_about ->> 'job') then 3
        else -1
      end
    + case
        when p_about ->> 'school' is null or coalesce(jsonb_array_length(p_want -> 'schools'), 0) = 0 then 0
        when p_want -> 'schools' ? (p_about ->> 'school') then 3
        else -1
      end
    + case when p_want ->> 'grad_school' = 'true' and p_about ->> 'grad_school' = 'true' then 2 else 0 end
    + case when p_want ->> 'smoking' = '안 피움' and p_about ->> 'smoking' = '안 피움' then 2 else 0 end
    + case
        when p_want ->> 'drinking' = '안 마심' and p_about ->> 'drinking' = '안 마심' then 2
        when p_want ->> 'drinking' = '가볍게' and p_about ->> 'drinking' in ('안 마심', '가볍게') then 2
        else 0
      end
    + case
        when array_position(
               array['3천만 원 미만', '3천~5천만 원', '5천~7천만 원', '7천만~1억 원', '1억 원 이상'],
               p_about ->> 'income')
           > array_position(array['3천만 원', '5천만 원', '7천만 원', '1억 원'], p_want ->> 'income_min')
        then 1 else 0
      end
  end;
$$;

-- 두 사람이 서로의 조건에 맞는지. 누구를 먼저 넣어도 결과가 같습니다.
create or replace function public.introduction_fits(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1
    from profiles a
    join profiles b on b.id = p_b
    cross join lateral (
      select extract(year from age(a.birth_date))::int as a_age,
             extract(year from age(b.birth_date))::int as b_age
    ) y
    where a.id = p_a and a.id <> b.id
      and not a.is_banned and not b.is_banned
      and a.onboarding_completed_at is not null and b.onboarding_completed_at is not null
      -- 원하는 관계
      and a.purpose = b.purpose
      -- 성별
      and (a.pref_genders is null or b.gender = any (a.pref_genders))
      and (b.pref_genders is null or a.gender = any (b.pref_genders))
      -- 나이 (60 은 "60세 이상 모두")
      and y.b_age >= coalesce(a.pref_age_min, 19)
      and (coalesce(a.pref_age_max, 60) >= 60 or y.b_age <= a.pref_age_max)
      and y.a_age >= coalesce(b.pref_age_min, 19)
      and (coalesce(b.pref_age_max, 60) >= 60 or y.a_age <= b.pref_age_max)
      -- 지역: 두 사람이 정한 거리 중 짧은 쪽 안
      and st_dwithin(a.location, b.location,
                     least(coalesce(a.pref_distance_km, 30), coalesce(b.pref_distance_km, 30), 500) * 1000.0)
      -- 승인된 사진이 있는 사람만
      and exists (select 1 from profile_photos pp where pp.user_id = a.id and pp.moderation_status = 'approved')
      and exists (select 1 from profile_photos pp where pp.user_id = b.id and pp.moderation_status = 'approved')
      -- 주선자에게만 한 말: 싫다고 분명히 적은 것(담배, 술)이 서로 걸리지 않는지
      and not note_conflict(note_facts(a.id, 'want'), note_facts(b.id, 'about'))
      and not note_conflict(note_facts(b.id, 'want'), note_facts(a.id, 'about'))
      -- 차단했거나 신고한 사이, 이미 대화를 열었던 사이 제외
      and not is_blocked_between(a.id, b.id)
      and not exists (
        select 1 from reports r
        where (r.reporter_id = a.id and r.reported_user_id = b.id)
           or (r.reporter_id = b.id and r.reported_user_id = a.id)
      )
      and not exists (
        select 1 from matches m where m.user_a = least(a.id, b.id) and m.user_b = greatest(a.id, b.id)
      )
      -- 둘러보기에서 이미 넘긴 사이, 시그널로 답을 기다리는 사이 제외
      and not exists (
        select 1 from swipes s
        where s.action in ('pass', 'signal')
          and ((s.actor_id = a.id and s.target_id = b.id) or (s.actor_id = b.id and s.target_id = a.id))
      )
  );
$$;

create or replace function public.introduction_person(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', p.id,
    'purpose', p.purpose,
    'hobbies', coalesce(to_jsonb(p.hobbies), '[]'::jsonb),
    'ai', introduction_ai_allowed(p.id),
    -- 사람을 고를 때만 쓰고 소개 글을 쓰는 AI 에는 넘기지 않습니다 (matchmaker-introduce 참고)
    'wishes', coalesce(note_facts(p.id, 'want') -> 'points', '[]'::jsonb),
    'answers', case when introduction_ai_allowed(p.id) then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'question', q.question, 'choices', a.choices, 'custom_text', a.custom_text
      ) order by q.position)
      from interview_answers a join interview_questions q on q.id = a.question_id
      where a.user_id = p.id and a.is_public and not a.skipped
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from profiles p where p.id = p_user;
$$;

-- 후보는 서로 원하는 점이 맞는 순서로, 같으면 취미가 많이 겹치는 순서로 뽑습니다.
create or replace function public.introduction_material(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'me', introduction_person(me.id),
    'candidates', coalesce((
      select jsonb_agg(introduction_person(c.id) || jsonb_build_object('distance_km', c.km, 'fit', c.fit) order by c.rank)
      from (
        select p.id,
          greatest(1, round(st_distance(me.location, p.location) / 1000.0))::int as km,
          n.fit,
          row_number() over (
            order by
              n.fit desc,
              (select count(*) from unnest(p.hobbies) h where h = any (me.hobbies)) desc,
              (p.embedding <=> me.embedding) asc nulls last,
              st_distance(me.location, p.location),
              p.id
          ) as rank
        from profiles p
        -- 주선자에게만 한 말이 서로 맞는 정도
        cross join lateral (
          select note_fit(note_facts(me.id, 'want'), note_facts(p.id, 'about'))
               + note_fit(note_facts(p.id, 'want'), note_facts(me.id, 'about')) as fit
        ) n
        where p.id <> me.id
          and st_dwithin(me.location, p.location, least(coalesce(me.pref_distance_km, 30), 500) * 1000.0)
          and introduction_fits(me.id, p.id)
          and introduction_free(p.id)
          and not exists (
            select 1 from introductions i
            where i.user_a = least(me.id, p.id) and i.user_b = greatest(me.id, p.id)
          )
        order by rank
        limit 20
      ) c
    ), '[]'::jsonb)
  )
  from profiles me where me.id = p_user;
$$;

-- 소개 상대를 고르는 AI 호출은 회원 한 명에게 하루 4번까지 (고르기와 글쓰기를 따로 부릅니다)
create or replace function public.take_match_call(p_user uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  taken int;
begin
  if (select coalesce(sum(calls + match_calls), 0) from ai_usage where day = kst_today())
     >= matchmaker_setting('daily_total_limit', '300')::int then
    return 'total_limit';
  end if;
  insert into ai_usage as u (user_id, day, match_calls) values (p_user, kst_today(), 1)
  on conflict (user_id, day) do update set match_calls = u.match_calls + 1
    where u.match_calls < 4
  returning match_calls into taken;
  return case when taken is null then 'user_limit' else 'ok' end;
end;
$$;

-- 글을 바꾸거나 지우면, 그 전에 AI 로 고른 "승인 대기" 소개는 버립니다.
drop trigger if exists matchmaker_notes_drop_drafts on matchmaker_notes;
create trigger matchmaker_notes_drop_drafts
  after insert or update or delete on matchmaker_notes
  for each row execute function public.drop_stale_introduction_drafts();

-- AI 사용을 거부·철회하면 글에서 뽑은 내용을 지웁니다. 글은 회원이 지울 때까지 본인에게만 남습니다.
create or replace function public.clear_note_facts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind = 'ai_matchmaker' and not new.agreed then
    update matchmaker_notes set facts = null where user_id = new.user_id and facts is not null;
  end if;
  return null;
end;
$$;
drop trigger if exists user_consents_clear_notes on user_consents;
create trigger user_consents_clear_notes
  after insert on user_consents
  for each row execute function public.clear_note_facts();

-- ---------------------------------------------------------------------
-- 실행 권한
-- ---------------------------------------------------------------------
revoke execute on function
  public.notes_open(), public.note_facts(uuid, text), public.note_material(uuid, text),
  public.save_note_facts(uuid, text, text, jsonb), public.note_conflict(jsonb, jsonb),
  public.note_fit(jsonb, jsonb), public.clear_note_facts(), public.introduction_fits(uuid, uuid),
  public.introduction_person(uuid), public.introduction_material(uuid), public.take_match_call(uuid)
from public, anon, authenticated;
grant execute on function
  public.note_material(uuid, text), public.save_note_facts(uuid, text, text, jsonb),
  public.introduction_material(uuid), public.take_match_call(uuid)
to service_role;

revoke execute on function public.my_notes(), public.save_note(text, text) from public, anon;
grant execute on function public.my_notes(), public.save_note(text, text) to authenticated;

commit;
