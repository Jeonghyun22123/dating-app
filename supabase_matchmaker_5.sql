-- =====================================================================
-- AI 주선자 5단계: 매일 저녁 8시 자동 소개
--
-- 실행 전: supabase_matchmaker_4.sql 이 먼저 실행되어 있어야 합니다.
-- 실행 후: matchmaker-introduce 함수를 다시 배포하고, 새 앱의 관리자 > 소개에서 자동 소개를 켭니다.
--          켜기 전에는 아무것도 자동으로 나가지 않습니다. 여러 번 실행해도 됩니다.
--
-- 어떻게 도는지
--   1. 저녁 8시부터 1분마다 start_introduction_run() 이 돕니다 (pg_cron).
--   2. 오늘 할 일이 남았으면 한 번만 쓸 수 있는 암호를 만들어 matchmaker-introduce 함수를 부릅니다 (pg_net).
--   3. 함수가 암호를 확인하고 한 묶음을 소개한 뒤 결과를 적습니다.
--      남은 회원이 있으면 다음 1분에 이어서 하고, 없으면 그날은 끝입니다. 늦어도 9시에는 멈춥니다.
-- 비밀키는 어디에도 저장하지 않습니다. 저장하는 주소와 공개 키는 앱에 이미 들어 있는 값입니다.
-- =====================================================================
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

begin;

-- ---------------------------------------------------------------------
-- 1. 자동 소개 기록
-- ---------------------------------------------------------------------
create table if not exists introduction_runs (
  id uuid default gen_random_uuid() primary key,
  day date not null,
  -- 함수에 보낸 암호의 해시. 원문은 저장하지 않습니다.
  token_hash bytea not null unique,
  started_at timestamptz default now() not null,
  claimed_at timestamptz,
  finished_at timestamptz,
  made int default 0 not null,
  none int default 0 not null,
  -- 오늘 소개를 찾을 회원이 더 없으면 true
  done boolean default false not null
);
create index if not exists introduction_runs_day on introduction_runs (day);
alter table introduction_runs enable row level security;
revoke all on introduction_runs from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. 예약이 부르는 함수
-- ---------------------------------------------------------------------
create or replace function public.start_introduction_run()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  site text := matchmaker_setting('intro_url', '');
  api_key text := matchmaker_setting('intro_key', '');
begin
  if not matchmaker_setting('intro_auto', 'false')::boolean or site = '' or api_key = '' then
    return 'off';
  end if;
  if extract(hour from now() at time zone 'Asia/Seoul') <> 20 then
    return 'not_time';
  end if;
  perform pg_advisory_xact_lock(hashtext('introduction_runs'));
  if exists (select 1 from introduction_runs where day = kst_today() and done) then
    return 'done';
  end if;
  -- 앞의 묶음이 아직 도는 중이면 기다립니다. 3분이 지나도 결과가 없으면 실패로 보고 다시 부릅니다.
  if exists (select 1 from introduction_runs
             where day = kst_today() and finished_at is null and started_at > now() - interval '3 minutes') then
    return 'running';
  end if;
  delete from introduction_runs where day < kst_today() - 90;
  insert into introduction_runs (day, token_hash) values (kst_today(), sha256(convert_to(token, 'UTF8')));
  perform net.http_post(
    url := site || '/functions/v1/matchmaker-introduce',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', api_key,
      'Authorization', 'Bearer ' || api_key,
      'x-run-token', token
    ),
    timeout_milliseconds := 120000
  );
  return 'started';
end;
$$;

-- ---------------------------------------------------------------------
-- 3. 서버 함수(service_role)만 부르는 함수
-- ---------------------------------------------------------------------

-- 암호 확인. 2분 안에 한 번만 통하고, 맞지 않으면 null
create or replace function public.claim_introduction_run(p_token text)
returns uuid
language sql
security definer
set search_path = public
as $$
  update introduction_runs set claimed_at = now()
  where token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
    and claimed_at is null and started_at > now() - interval '2 minutes'
    and matchmaker_setting('intro_auto', 'false')::boolean
  returning id;
$$;

-- 도는 중에 관리자가 자동 소개를 껐으면 false. 함수가 회원마다 확인하고 바로 멈춥니다.
create or replace function public.introduction_auto_on()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select matchmaker_setting('intro_auto', 'false')::boolean;
$$;

create or replace function public.finish_introduction_run(p_id uuid, p_made int, p_none int, p_done boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update introduction_runs
  set finished_at = now(), made = p_made, none = p_none, done = p_done
  where id = p_id and claimed_at is not null and finished_at is null;
$$;

-- ---------------------------------------------------------------------
-- 4. 관리자용
-- ---------------------------------------------------------------------

-- 켜고 끄기. 켜면 승인 없이 보내도록 "승인한 소개만 보내기"도 함께 끕니다.
-- 주소와 공개 키는 관리자 화면이 자기가 쓰는 값을 그대로 넘깁니다.
create or replace function public.admin_set_introduction_auto(p_on boolean, p_url text, p_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform assert_admin();
  if p_on is null then
    raise exception '켤지 끌지 알 수 없어요.';
  end if;
  if p_on and (coalesce(p_url, '') !~ '^https://[a-z0-9-]+\.supabase\.co$'
               or coalesce(p_key, '') !~ '^[A-Za-z0-9._-]+$' or length(p_key) > 2000) then
    raise exception '서버 주소를 확인하지 못해 켤 수 없어요.';
  end if;
  update app_settings
  set value = value || case when p_on
        then jsonb_build_object('intro_auto', true, 'intro_review', false, 'intro_url', p_url, 'intro_key', p_key)
        else jsonb_build_object('intro_auto', false) end,
      updated_at = now(), updated_by = auth.uid()
  where key = 'matchmaker';
  insert into admin_actions (admin_id, action, detail)
  values (auth.uid(), 'introduction_auto_changed', jsonb_build_object('on', p_on));
end;
$$;

-- 관리자 화면의 소개 한 장
create or replace function public.admin_introduction_card(i introductions)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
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
  );
$$;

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
    'auto', matchmaker_setting('intro_auto', 'false')::boolean,
    -- 가장 최근에 자동 소개가 돈 날의 합계. done 이 false 면 아직 도는 중이거나 끝내지 못한 것입니다.
    'last_run', (
      select jsonb_build_object(
        'started_at', min(r.started_at),
        'made', sum(r.made), 'none', sum(r.none),
        'answered', bool_or(r.finished_at is not null),
        'done', bool_or(coalesce(r.done, false)),
        'running', bool_or(r.finished_at is null and r.started_at > now() - interval '3 minutes')
      )
      from introduction_runs r where r.day = (select max(day) from introduction_runs)
      having count(*) > 0
    ),
    -- 최근 30일 합계. 한쪽만 수락한 수는 누구의 답인지 짐작될 수 있어 보여주지 않습니다.
    'sent', (select count(*) from introductions where status = 'sent' and sent_at > now() - interval '30 days'),
    'opened', (select count(*) from introduction_decisions d join introductions i on i.id = d.introduction_id
               where i.sent_at > now() - interval '30 days'),
    'matched', (select count(*) from introductions i where i.sent_at > now() - interval '30 days'
                and (select count(*) from introduction_decisions d where d.introduction_id = i.id and d.accepted) = 2),
    -- 오늘 보낸 소개. 누가 열어 봤는지, 어떻게 답했는지는 넣지 않습니다.
    'sent_today', coalesce((
      select jsonb_agg(t.card order by t.sent_at desc)
      from (
        select admin_introduction_card(i) as card, i.sent_at
        from introductions i
        where i.status = 'sent' and (i.sent_at at time zone 'Asia/Seoul')::date = kst_today()
        order by i.sent_at desc limit 30
      ) t
    ), '[]'::jsonb),
    'drafts', coalesce((
      select jsonb_agg(admin_introduction_card(i) order by i.created_at)
      from introductions i where i.status = 'draft'
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 5. 회원용: 자동 소개가 켜져 있는지 추가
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
    -- 매일 저녁 8시 자동 소개가 켜져 있는지 (소개가 없을 때의 안내 문구에 씁니다)
    'auto', matchmaker_setting('intro_auto', 'false')::boolean,
    -- 오늘 조건에 맞는 사람을 찾지 못했으면 true
    'none_today', exists (select 1 from introduction_misses x where x.user_id = me.id and x.day = kst_today())
  )
  from profiles me
  where me.id = auth.uid() and not me.is_banned;
$$;

-- ---------------------------------------------------------------------
-- 실행 권한
-- ---------------------------------------------------------------------
revoke execute on function
  public.start_introduction_run(), public.claim_introduction_run(text), public.introduction_auto_on(),
  public.finish_introduction_run(uuid, int, int, boolean), public.admin_introduction_card(introductions)
from public, anon, authenticated;
grant execute on function
  public.claim_introduction_run(text), public.introduction_auto_on(),
  public.finish_introduction_run(uuid, int, int, boolean)
to service_role;

revoke execute on function
  public.admin_set_introduction_auto(boolean, text, text), public.admin_introductions(), public.my_introduction()
from public, anon;
grant execute on function
  public.admin_set_introduction_auto(boolean, text, text), public.admin_introductions(), public.my_introduction()
to authenticated;

commit;

-- ---------------------------------------------------------------------
-- 예약: 한국 시간 저녁 8시 ~ 8시 59분, 1분마다 (예약은 세계 표준시로 적어서 11시입니다)
-- 같은 이름으로 다시 실행하면 새 예약으로 바뀝니다.
-- ---------------------------------------------------------------------
select cron.schedule('daily-introduction', '* 11 * * *', 'select public.start_introduction_run()');
