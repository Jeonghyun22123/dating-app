-- =====================================================================
-- Dating App · AI 주선자 3단계 (하루 한 명 소개) 마이그레이션
-- 선행 조건: supabase_matchmaker_2.sql, supabase_photo_privacy.sql 실행 완료
-- 사용법: Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 실행하세요.
--         여러 번 실행해도 됩니다. 기존 데이터는 지우지 않습니다.
--         나중에 supabase_mbti.sql 이나 supabase_photo_privacy.sql 을 다시 실행했다면 이 파일도 다시 실행하세요.
--
-- 포함 내용
--   1. 소개, 소개에 대한 답, 후보가 없던 날의 기록 (테이블 3개)
--   2. 서로 조건이 맞는지 양방향으로 확인하는 함수
--   3. 회원용: my_introduction / open_introduction / decide_introduction
--   4. 관리자용: admin_introductions / admin_review_introduction / admin_set_introduction_review
--   5. 서버 함수(matchmaker-introduce)용: introduction_targets / introduction_material /
--                                        save_introduction / mark_no_introduction / take_match_call
--   6. 둘러보기 목록과 사진 열람 범위에 소개 반영
--
-- 수락·거절을 지키는 방법
--   - introduction_decisions 는 회원도 관리자도 앱에서 직접 읽을 수 없습니다.
--   - 회원에게는 "내 답"과, 둘 다 수락해 열린 대화만 알려 줍니다. 상대의 답은 어떤 응답에도 넣지 않습니다.
--   - 거절해도 상대 화면은 그대로이고, 답이 없을 때와 똑같이 3일 뒤에 사라집니다.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. 설정값과 테이블
--    intro_review : true 면 관리자가 승인한 소개만 나갑니다 (비공개 테스트용. 관리자 화면에서 끕니다)
-- ---------------------------------------------------------------------
update app_settings
set value = '{"intro_review": true}'::jsonb || value
where key = 'matchmaker';

create table if not exists introductions (
  id uuid default gen_random_uuid() primary key,
  user_a uuid references profiles(id) on delete cascade not null,
  user_b uuid references profiles(id) on delete cascade not null,
  -- draft: 관리자 승인 대기 / sent: 두 사람에게 보임 / rejected: 관리자가 보내지 않기로 함
  status text not null default 'draft' check (status in ('draft', 'sent', 'rejected')),
  -- {"reasons": ["…", "…"], "difference": "…", "question": "…"}
  content jsonb not null,
  source text not null check (source in ('ai', 'fallback')),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  expires_at timestamptz,
  check (user_a < user_b),
  -- 한 번 소개한 두 사람은 다시 소개하지 않습니다.
  unique (user_a, user_b)
);
create index if not exists introductions_user_b_idx on introductions (user_b);
create index if not exists introductions_status_idx on introductions (status, sent_at desc);

-- 소개를 열어 봤는지, 뭐라고 답했는지. accepted 가 null 이면 아직 답하지 않은 것입니다.
create table if not exists introduction_decisions (
  introduction_id uuid references introductions(id) on delete cascade not null,
  user_id uuid references profiles(id) on delete cascade not null,
  opened_at timestamptz not null default now(),
  accepted boolean,
  decided_at timestamptz,
  primary key (introduction_id, user_id)
);

-- 조건에 맞는 사람이 없던 날. 화면에 솔직하게 알리고, 같은 날 다시 찾지 않으려고 남깁니다.
create table if not exists introduction_misses (
  user_id uuid references profiles(id) on delete cascade not null,
  day date not null,
  primary key (user_id, day)
);

alter table introductions enable row level security;
alter table introduction_decisions enable row level security;
alter table introduction_misses enable row level security;
-- 아래 함수로만 읽고 씁니다 (정책과 권한 없음).
revoke all on introductions, introduction_decisions, introduction_misses from anon, authenticated;

-- 소개에 쓴 AI 횟수. 회원이 직접 쓰는 하루 5번에는 넣지 않고, 서비스 전체 한도에는 넣습니다.
alter table ai_usage add column if not exists match_calls int not null default 0;

create or replace function public.take_ai_call(p_user uuid)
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
  -- 한 문장으로 올리므로 버튼을 동시에 여러 번 눌러도 한도를 넘지 않습니다.
  insert into ai_usage as u (user_id, day, calls) values (p_user, kst_today(), 1)
  on conflict (user_id, day) do update set calls = u.calls + 1
    where u.calls < matchmaker_setting('daily_user_limit', '5')::int
  returning calls into taken;
  return case when taken is null then 'user_limit' else 'ok' end;
end;
$$;

-- 소개 상대를 고르는 AI 호출은 회원 한 명에게 하루 2번까지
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
    where u.match_calls < 2
  returning match_calls into taken;
  return case when taken is null then 'user_limit' else 'ok' end;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. 조건 확인
-- ---------------------------------------------------------------------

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

-- 오늘 새 소개를 받을 수 있는지: 승인을 기다리거나, 오늘 이미 받았거나, 답하지 않은 소개가 있으면 안 됩니다.
create or replace function public.introduction_free(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from introductions i
    where p_user in (i.user_a, i.user_b)
      and (
        i.status = 'draft'
        or (i.status = 'sent' and (i.sent_at at time zone 'Asia/Seoul')::date = kst_today())
        or (i.status = 'sent' and i.expires_at > now() and not exists (
              select 1 from introduction_decisions d
              where d.introduction_id = i.id and d.user_id = p_user and d.accepted is not null))
      )
  );
$$;

-- AI 로 상대를 골라도 되는 회원인지. 소개에 쓴다는 설명은 안내문 3판부터 있으므로,
-- 그 전 안내에 동의한 회원의 정보는 소개를 위해 AI 로 보내지 않습니다.
create or replace function public.introduction_ai_allowed(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select matchmaker_setting('notice_version', '1')::int >= 3 and coalesce(ai_consent_state(p_user), false);
$$;

-- 지금 이 회원에게 보이는 소개. 앱 화면과 사진 열람 범위가 함께 씁니다.
-- 상대가 답했는지, 뭐라고 답했는지는 여기에 넣지 않습니다.
create or replace function public.my_live_introductions(p_user uuid)
returns table (id uuid, partner uuid, sent_at timestamptz, accepted boolean, match_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select i.id, p.id, i.sent_at, coalesce(d.accepted, false), m.id
  from introductions i
  join profiles p on p.id = case when i.user_a = p_user then i.user_b else i.user_a end
  left join introduction_decisions d on d.introduction_id = i.id and d.user_id = p_user
  left join matches m on m.user_a = i.user_a and m.user_b = i.user_b
  where p_user in (i.user_a, i.user_b)
    and i.status = 'sent' and i.expires_at > now()
    and d.accepted is distinct from false
    and not p.is_banned
    and not is_blocked_between(p_user, p.id)
    and (m.id is null or m.is_active);
$$;

-- ---------------------------------------------------------------------
-- 3. 회원용
-- ---------------------------------------------------------------------
create or replace function public.my_introduction()
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id,
        'sent_at', l.sent_at,
        'accepted', l.accepted,
        'match_id', l.match_id,
        'reasons', i.content -> 'reasons',
        'difference', i.content ->> 'difference',
        'question', i.content ->> 'question',
        'person', jsonb_build_object(
          'id', p.id,
          'nickname', p.nickname,
          'age', extract(year from age(p.birth_date))::int,
          'purpose', p.purpose,
          'hobbies', p.hobbies,
          'bio', p.bio,
          'mbti', p.mbti,
          'neighborhood_name', p.neighborhood_name,
          'distance_km', greatest(1, round(st_distance(me.location, p.location) / 1000.0))::int,
          'verification_status', p.verification_status,
          'trust_level', trust_level(p.trust_score),
          'photo_paths', coalesce((
            select jsonb_agg(pp.storage_path order by pp.position, pp.created_at)
            from profile_photos pp where pp.user_id = p.id and pp.moderation_status = 'approved'
          ), '[]'::jsonb)
        )
      ) order by l.accepted, l.sent_at desc)
      from my_live_introductions(me.id) l
      join introductions i on i.id = l.id
      join profiles p on p.id = l.partner
    ), '[]'::jsonb),
    -- 오늘 조건에 맞는 사람을 찾지 못했으면 true
    'none_today', exists (select 1 from introduction_misses x where x.user_id = me.id and x.day = kst_today())
  )
  from profiles me
  where me.id = auth.uid() and not me.is_banned;
$$;

create or replace function public.open_introduction(p_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into introduction_decisions (introduction_id, user_id)
  select l.id, auth.uid() from my_live_introductions(auth.uid()) l where l.id = p_id
  on conflict do nothing;
$$;

-- 답하기. 한 번 정하면 바꿀 수 없습니다. 둘 다 수락했을 때만 대화 id 를 돌려주고, 그 밖에는 늘 null 입니다.
create or replace function public.decide_introduction(p_id uuid, p_accept boolean)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  i introductions;
  opened uuid;
begin
  if me is null or not is_active_user() then
    raise exception '이용할 수 없는 계정입니다.';
  end if;
  if p_accept is null then
    raise exception '답을 골라 주세요.';
  end if;
  -- 두 사람이 동시에 눌러도 차례로 처리해, 대화가 빠지거나 두 번 열리지 않게 합니다.
  select * into i from introductions where id = p_id and me in (user_a, user_b) for update;
  if i.id is null or not exists (select 1 from my_live_introductions(me) l where l.id = p_id) then
    raise exception '더 이상 볼 수 없는 소개예요.';
  end if;

  insert into introduction_decisions as d (introduction_id, user_id, accepted, decided_at)
  values (p_id, me, p_accept, now())
  on conflict (introduction_id, user_id) do update set accepted = excluded.accepted, decided_at = now()
    where d.accepted is null;

  if (select count(*) from introduction_decisions where introduction_id = p_id and accepted) = 2 then
    insert into matches (user_a, user_b) values (i.user_a, i.user_b)
    on conflict (user_a, user_b) do nothing;
  end if;
  select m.id into opened from matches m
  where m.user_a = i.user_a and m.user_b = i.user_b and m.is_active;
  return opened;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. 관리자용
-- ---------------------------------------------------------------------
create or replace function public.admin_introductions()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  perform assert_admin();
  return jsonb_build_object(
    'review', matchmaker_setting('intro_review', 'true')::boolean,
    -- 최근 30일 합계. 한쪽만 수락한 수는 누구의 답인지 짐작될 수 있어 보여주지 않습니다.
    'sent', (select count(*) from introductions where status = 'sent' and sent_at > now() - interval '30 days'),
    'opened', (select count(*) from introduction_decisions d join introductions i on i.id = d.introduction_id
               where i.sent_at > now() - interval '30 days'),
    'matched', (select count(*) from introductions i where i.sent_at > now() - interval '30 days'
                and (select count(*) from introduction_decisions d where d.introduction_id = i.id and d.accepted) = 2),
    'drafts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id,
        'created_at', i.created_at,
        'source', i.source,
        'reasons', i.content -> 'reasons',
        'difference', i.content ->> 'difference',
        'question', i.content ->> 'question',
        'people', (
          select jsonb_agg(jsonb_build_object(
            'id', p.id,
            'nickname', p.nickname,
            'age', extract(year from age(p.birth_date))::int,
            'gender', p.gender,
            'purpose', p.purpose,
            'hobbies', p.hobbies,
            'bio', p.bio,
            'neighborhood_name', p.neighborhood_name,
            'verification_status', p.verification_status,
            'report_count', (select count(*) from reports r where r.reported_user_id = p.id),
            'photo_path', (select pp.storage_path from profile_photos pp
                           where pp.user_id = p.id and pp.moderation_status = 'approved'
                           order by pp.position, pp.created_at limit 1)
          ) order by p.id = i.user_b)
          from profiles p where p.id in (i.user_a, i.user_b)
        )
      ) order by i.created_at)
      from introductions i where i.status = 'draft'
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_review_introduction(p_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  i introductions;
begin
  perform assert_admin();
  select * into i from introductions where id = p_id for update;
  if i.id is null or i.status <> 'draft' then
    raise exception '이미 처리했거나 없어진 소개예요.';
  end if;
  -- 승인을 기다리는 사이 차단·신고하거나 만남 조건을 바꿨을 수 있어 다시 확인합니다.
  if p_approve and not introduction_fits(i.user_a, i.user_b) then
    raise exception '그사이 두 분의 조건이 달라져서 보낼 수 없어요. 보내지 않기를 눌러 주세요.';
  end if;
  update introductions
  set status = case when p_approve then 'sent' else 'rejected' end,
      sent_at = case when p_approve then now() end,
      expires_at = case when p_approve then now() + interval '3 days' end
  where id = p_id;
  insert into admin_actions (admin_id, action, detail)
  values (auth.uid(), case when p_approve then 'introduction_sent' else 'introduction_rejected' end,
          jsonb_build_object('introduction_id', p_id));
end;
$$;

create or replace function public.admin_set_introduction_review(p_on boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform assert_admin();
  update app_settings
  set value = value || jsonb_build_object('intro_review', coalesce(p_on, true)), updated_at = now(), updated_by = auth.uid()
  where key = 'matchmaker';
  insert into admin_actions (admin_id, action, detail)
  values (auth.uid(), 'introduction_review_changed', jsonb_build_object('on', coalesce(p_on, true)));
end;
$$;

-- ---------------------------------------------------------------------
-- 5. 서버 함수(service_role)만 부르는 함수
-- ---------------------------------------------------------------------

-- 오늘 소개를 찾아 줄 회원. 소개받은 지 오래된 사람부터
create or replace function public.introduction_targets(p_limit int)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select p.id
  from profiles p
  left join lateral (
    select max(i.sent_at) as last_at from introductions i where p.id in (i.user_a, i.user_b) and i.status = 'sent'
  ) x on true
  where not p.is_banned and p.onboarding_completed_at is not null and p.location is not null
    and exists (select 1 from profile_photos pp where pp.user_id = p.id and pp.moderation_status = 'approved')
    and not exists (select 1 from introduction_misses m where m.user_id = p.id and m.day = kst_today())
    and introduction_free(p.id)
  order by x.last_at nulls first, p.created_at
  limit p_limit;
$$;

-- 한 회원의 소개 후보 (최대 20명)와 글의 재료.
-- 답변은 공개를 켰고 AI 사용에 동의한 회원의 것만 넣습니다. 이름·나이·동네는 넣지 않습니다.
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
      select jsonb_agg(introduction_person(c.id) || jsonb_build_object('distance_km', c.km) order by c.rank)
      from (
        select p.id,
          greatest(1, round(st_distance(me.location, p.location) / 1000.0))::int as km,
          row_number() over (
            order by
              (select count(*) from unnest(p.hobbies) h where h = any (me.hobbies)) desc,
              (p.embedding <=> me.embedding) asc nulls last,
              st_distance(me.location, p.location),
              p.id
          ) as rank
        from profiles p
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

-- 소개 저장. AI 가 고른 사람이라도 서버가 조건을 처음부터 다시 확인합니다. 저장하지 못하면 null
create or replace function public.save_introduction(
  p_user uuid, p_partner uuid, p_content jsonb, p_source text, p_used_ai boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  review boolean := matchmaker_setting('intro_review', 'true')::boolean;
begin
  -- 여러 번 눌러 동시에 돌아가도 한 사람에게 하루 두 번 소개되지 않게 차례로 저장합니다.
  perform pg_advisory_xact_lock(hashtext('introductions'));
  if not introduction_free(p_user) or not introduction_free(p_partner)
     or not introduction_fits(p_user, p_partner) then
    return null;
  end if;
  -- AI 가 쓰는 사이에 동의를 철회했으면 그 글은 버립니다.
  if p_used_ai and not (introduction_ai_allowed(p_user) and introduction_ai_allowed(p_partner)) then
    return null;
  end if;
  insert into introductions (user_a, user_b, content, source, status, sent_at, expires_at)
  values (least(p_user, p_partner), greatest(p_user, p_partner), p_content, p_source,
          case when review then 'draft' else 'sent' end,
          case when not review then now() end,
          case when not review then now() + interval '3 days' end)
  on conflict (user_a, user_b) do nothing;
  if not found then
    return null;
  end if;
  return case when review then 'draft' else 'sent' end;
end;
$$;

create or replace function public.mark_no_introduction(p_user uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into introduction_misses (user_id, day) values (p_user, kst_today()) on conflict do nothing;
$$;

-- ---------------------------------------------------------------------
-- 6. 둘러보기와 사진 열람 범위
-- ---------------------------------------------------------------------
create or replace function public.discover_profiles(p_limit int default 20)
returns table (
  id uuid,
  nickname text,
  age int,
  gender text,
  purpose text,
  hobbies text[],
  bio text,
  neighborhood_name text,
  verification_status text,
  trust_level text,
  signal_message text,
  mbti text,
  distance_km int,
  photo_paths text[]
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  with me as (
    select
      p.id, p.location, p.purpose, p.embedding, p.gender,
      extract(year from age(p.birth_date))::int as age,
      p.pref_genders,
      coalesce(p.pref_age_min, 19) as age_min,
      coalesce(p.pref_age_max, 60) as age_max,
      least(coalesce(p.pref_distance_km, 30), 500) as max_km,
      -- 무료 회원은 남은 횟수 + 1명(뒤에 흐리게 깔리는 카드)까지만 받습니다
      case when q.unlimited then 50 else q.remaining + 1 end as max_rows
    from profiles p
    cross join lateral (select * from my_swipe_quota_internal(p.id)) q
    where p.id = auth.uid()
      and not p.is_banned
      -- 오늘 둘러보기 횟수를 다 쓴 무료 회원에게는 아무도 내려주지 않습니다 (화면 밖에서 미리 보기 방지)
      and (q.unlimited or q.remaining > 0)
      and p.onboarding_completed_at is not null
      and p.location is not null
  ),
  candidates as (
    select
      p.*,
      extract(year from age(p.birth_date))::int as age,
      st_distance(me.location, p.location) as meters
    from profiles p
    cross join me
    where p.id <> me.id
      and not p.is_banned
      and p.onboarding_completed_at is not null
      and p.location is not null
      and st_dwithin(me.location, p.location, me.max_km * 1000.0)
  )
  select
    c.id,
    c.nickname,
    c.age,
    c.gender,
    c.purpose,
    c.hobbies,
    c.bio,
    c.neighborhood_name,
    c.verification_status,
    trust_level(c.trust_score),
    sig.message,
    c.mbti,
    greatest(1, round(c.meters / 1000.0))::int,
    (
      select array_agg(pp.storage_path order by pp.position, pp.created_at)
      from profile_photos pp
      where pp.user_id = c.id and pp.moderation_status = 'approved'
    )
  from candidates c
  cross join me
  -- 이 사람이 나에게 보낸 시그널 (있으면 메시지와 함께 맨 앞에 보여줍니다)
  left join swipes sig
    on sig.actor_id = c.id and sig.target_id = me.id and sig.action = 'signal'
  where
    -- 내 조건에 상대가 맞는지
    (me.pref_genders is null or c.gender = any (me.pref_genders))
    and c.age >= me.age_min
    and (me.age_max >= 60 or c.age <= me.age_max)
    -- 상대의 조건에 내가 맞는지
    and (c.pref_genders is null or me.gender = any (c.pref_genders))
    and me.age >= coalesce(c.pref_age_min, 19)
    and (coalesce(c.pref_age_max, 60) >= 60 or me.age <= c.pref_age_max)
    and c.meters <= least(coalesce(c.pref_distance_km, 500), 500) * 1000.0
    and exists (
      select 1 from profile_photos pp
      where pp.user_id = c.id and pp.moderation_status = 'approved'
    )
    and not exists (
      select 1 from swipes s where s.actor_id = me.id and s.target_id = c.id
    )
    -- 주선자가 소개한 사이: 답하는 3일 동안은 두 사람 모두에게서 빼고, 그 뒤에는 "내가" 거절한 사람만 뺍니다.
    -- 상대가 거절했는지에 따라 목록이 달라지지 않으므로, 목록을 보고 거절을 짐작할 수 없습니다.
    and not exists (
      select 1 from introductions i
      where i.status = 'sent'
        and i.user_a = least(me.id, c.id) and i.user_b = greatest(me.id, c.id)
        and (
          i.expires_at > now()
          or exists (select 1 from introduction_decisions d
                     where d.introduction_id = i.id and d.user_id = me.id and d.accepted is false)
        )
    )
    -- 소개로 이어진 사이는 넘기기 기록이 없으므로 매칭 기록으로 뺍니다.
    and not exists (
      select 1 from matches m
      where m.user_a = least(me.id, c.id) and m.user_b = greatest(me.id, c.id)
    )
    and not exists (
      select 1 from blocks b
      where (b.blocker_id = me.id and b.blocked_id = c.id)
         or (b.blocker_id = c.id and b.blocked_id = me.id)
    )
  order by
    (sig.id is not null) desc,
    -- 스포트라이트 사용 중인 사람을 그다음으로
    (c.spotlight_until is not null and c.spotlight_until > now()) desc,
    (c.purpose = me.purpose) desc,
    (c.embedding <=> me.embedding) asc nulls last,
    floor(c.meters / 10000.0) asc,
    c.trust_score desc,
    c.meters asc
  limit least(greatest(p_limit, 1), 50, (select max_rows from me));
$$;

create or replace function public.my_visible_photo_paths()
returns setof text
language sql
stable
security definer
set search_path = public, extensions
as $$
  -- 둘러보기: 서버가 나에게 추천한 사람 (하루 횟수 제한도 그대로 적용됨)
  select unnest(d.photo_paths) from discover_profiles(50) d
  union
  -- 채팅 목록의 대표 사진 (끝난 대화 포함, 차단·정지는 제외)
  select m.photo_path from my_matches() m where m.photo_path is not null
  union
  -- 매칭 중인 사람, 답하지 않은 시그널을 보낸 사람, (프리미엄) 관심을 보낸 사람의 모든 사진
  select pp.storage_path
  from (
    select case when m.user_a = auth.uid() then m.user_b else m.user_a end as id
    from matches m
    where m.is_active and auth.uid() in (m.user_a, m.user_b)
    union
    select s.actor_id
    from swipes s
    where s.target_id = auth.uid() and s.action = 'signal'
      and not exists (select 1 from swipes mine where mine.actor_id = auth.uid() and mine.target_id = s.actor_id)
    union
    -- 주선자가 지금 소개하고 있는 사람
    select l.partner from my_live_introductions(auth.uid()) l
    union
    select b.liker
    from received_likes_base(auth.uid()) b
    where exists (select 1 from profiles me where me.id = auth.uid() and is_premium_active(me))
  ) visible
  join profiles p on p.id = visible.id and not p.is_banned
  join profile_photos pp on pp.user_id = p.id and pp.moderation_status = 'approved'
  where is_active_user() and not is_blocked_between(auth.uid(), p.id);
$$;

-- 답변을 바꾸거나 공개를 끄거나 지우거나 AI 사용을 끄면, 그 전에 AI 로 쓴 "승인 대기" 소개는 버립니다.
-- (이미 보낸 소개는 3일 뒤에 사라집니다)
create or replace function public.drop_stale_introduction_drafts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  who uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
begin
  -- 두 테이블이 함께 쓰므로, 이 테이블에만 있는 열은 테이블을 확인한 뒤에 읽어야 합니다.
  if tg_table_name = 'user_consents' then
    if new.kind <> 'ai_matchmaker' or new.agreed then
      return null;
    end if;
  end if;
  delete from introductions where status = 'draft' and source = 'ai' and who in (user_a, user_b);
  return null;
end;
$$;

drop trigger if exists interview_answers_drop_drafts on interview_answers;
create trigger interview_answers_drop_drafts
  after update or delete on interview_answers
  for each row execute function public.drop_stale_introduction_drafts();
drop trigger if exists user_consents_drop_drafts on user_consents;
create trigger user_consents_drop_drafts
  after insert on user_consents
  for each row execute function public.drop_stale_introduction_drafts();

-- ---------------------------------------------------------------------
-- 실행 권한
-- ---------------------------------------------------------------------
-- 서버끼리만 쓰는 함수: 앱에서는 부를 수 없습니다.
revoke execute on function
  public.take_ai_call(uuid), public.take_match_call(uuid),
  public.introduction_fits(uuid, uuid), public.introduction_free(uuid), public.introduction_ai_allowed(uuid),
  public.my_live_introductions(uuid), public.introduction_targets(int), public.introduction_person(uuid),
  public.introduction_material(uuid), public.save_introduction(uuid, uuid, jsonb, text, boolean),
  public.mark_no_introduction(uuid), public.drop_stale_introduction_drafts()
from public, anon, authenticated;
grant execute on function
  public.take_ai_call(uuid), public.take_match_call(uuid), public.introduction_targets(int),
  public.introduction_material(uuid), public.save_introduction(uuid, uuid, jsonb, text, boolean),
  public.mark_no_introduction(uuid)
to service_role;

revoke execute on function
  public.my_introduction(), public.open_introduction(uuid), public.decide_introduction(uuid, boolean),
  public.admin_introductions(), public.admin_review_introduction(uuid, boolean),
  public.admin_set_introduction_review(boolean), public.my_visible_photo_paths(), public.discover_profiles(int)
from public, anon;
grant execute on function
  public.my_introduction(), public.open_introduction(uuid), public.decide_introduction(uuid, boolean),
  public.admin_introductions(), public.admin_review_introduction(uuid, boolean),
  public.admin_set_introduction_review(boolean), public.my_visible_photo_paths(), public.discover_profiles(int)
to authenticated;

commit;
