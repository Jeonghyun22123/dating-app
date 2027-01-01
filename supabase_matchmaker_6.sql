-- =====================================================================
-- AI 주선자 6단계: 매칭 이유 기록, 상대가 찾던 점 보여주기
--
-- 실행 전: supabase_matchmaker_5.sql 이 먼저 실행되어 있어야 합니다.
-- 실행 후: matchmaker-introduce 함수를 다시 배포합니다 (반드시 이 SQL 이 먼저). 여러 번 실행해도 됩니다.
--
-- 비공개 글에서 나온 이유는 회원이 안내문 5판에 동의한 뒤부터 기록합니다 (supabase_matchmaker_6_notice.sql).
-- 그 전에는 거리, 취미, 후보 수처럼 비공개가 아닌 이유만 기록합니다.
-- =====================================================================
begin;

-- 매칭 이유. 회원은 my_introduction() 으로 자기 몫만, 관리자는 관리자 화면에서 봅니다.
--   distance_km, shared, similarity, how, total, rank
--   안내문 5판부터: got {회원: [상대가 찾던 것과 맞춰 본 내 항목]}, wishes {회원: [바라는 점]}, why, others
alter table introductions add column if not exists basis jsonb;

-- ---------------------------------------------------------------------
-- 1. 점수를 항목별로 (합계가 note_fit 입니다. 점수를 바꾸려면 여기만 고치세요)
-- ---------------------------------------------------------------------
create or replace function public.note_fit_items(p_want jsonb, p_about jsonb)
returns table (item text, label text, points int)
language sql
immutable
as $$
  select v.item, v.label, v.points
  from (values
    ('height', '키 ' || (p_about ->> 'height_cm') || 'cm', case
      when p_about ->> 'height_cm' is null
        or (p_want ->> 'height_min' is null and p_want ->> 'height_max' is null) then null
      when (p_about ->> 'height_cm')::int
        between coalesce((p_want ->> 'height_min')::int, 0) and coalesce((p_want ->> 'height_max')::int, 999) then 3
      else -3 end),
    ('job', p_about ->> 'job', case
      when coalesce(jsonb_array_length(p_want -> 'jobs'), 0) = 0 then null
      when p_want -> 'jobs' ? (p_about ->> 'job') then 3
      else -1 end),
    ('school', p_about ->> 'school', case
      when coalesce(jsonb_array_length(p_want -> 'schools'), 0) = 0 then null
      when p_want -> 'schools' ? (p_about ->> 'school') then 3
      else -1 end),
    ('grad_school', '대학원', case
      when p_want ->> 'grad_school' = 'true' and p_about ->> 'grad_school' = 'true' then 2 end),
    ('smoking', '담배 ' || (p_about ->> 'smoking'), case
      when p_want ->> 'smoking' = '안 피움' and p_about ->> 'smoking' = '안 피움' then 2 end),
    ('drinking', '술 ' || (p_about ->> 'drinking'), case
      when p_want ->> 'drinking' = '안 마심' and p_about ->> 'drinking' = '안 마심' then 2
      when p_want ->> 'drinking' = '가볍게' and p_about ->> 'drinking' in ('안 마심', '가볍게') then 2 end),
    ('income', '연봉 ' || (p_about ->> 'income'), case
      when array_position(
             array['3천만 원 미만', '3천~5천만 원', '5천~7천만 원', '7천만~1억 원', '1억 원 이상'],
             p_about ->> 'income')
         > array_position(array['3천만 원', '5천만 원', '7천만 원', '1억 원'], p_want ->> 'income_min')
      then 1 end)
  ) v(item, label, points)
  where v.label is not null and v.points is not null;
$$;

create or replace function public.note_fit(p_want jsonb, p_about jsonb)
returns int
language sql
immutable
set search_path = public
as $$
  select coalesce(sum(points), 0)::int from note_fit_items(p_want, p_about);
$$;

-- ---------------------------------------------------------------------
-- 2. 매칭 이유 만들기
-- ---------------------------------------------------------------------
create or replace function public.fill_names(p_text text, p_a text, p_b text)
returns text
language sql
immutable
as $$
  -- 별명에 "B님" 이 들어 있어도 섞이지 않게 B 를 먼저 다른 글자로 바꿔 둡니다.
  select replace(replace(replace(p_text, 'B님', chr(2)), 'A님', p_a || '님'), chr(2), p_b || '님');
$$;

-- p_pick: 함수가 넘기는 고른 과정 {how: 'ai'|'order'|'only', why, total, rank, others: [{id, fit}]}
create or replace function public.introduction_basis(p_user uuid, p_partner uuid, p_pick jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public, extensions
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'distance_km', greatest(1, round(st_distance(a.location, b.location) / 1000.0))::int,
    'shared', (select coalesce(jsonb_agg(h), '[]'::jsonb) from unnest(a.hobbies) h where h = any (b.hobbies)),
    'similarity', round((1 - (a.embedding <=> b.embedding))::numeric, 2),
    'how', p_pick -> 'how',
    'total', p_pick -> 'total',
    'rank', p_pick -> 'rank'
  )) || case when matchmaker_setting('notice_version', '1')::int < 5 then '{}'::jsonb else
    jsonb_strip_nulls(jsonb_build_object(
      'why', fill_names(p_pick ->> 'why', a.nickname, b.nickname),
      'others', p_pick -> 'others',
      'got', jsonb_build_object(
        a.id::text, (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb)
                     from note_fit_items(note_facts(b.id, 'want'), note_facts(a.id, 'about')) f),
        b.id::text, (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb)
                     from note_fit_items(note_facts(a.id, 'want'), note_facts(b.id, 'about')) f)),
      'wishes', jsonb_build_object(
        a.id::text, coalesce(note_facts(a.id, 'want') -> 'points', '[]'::jsonb),
        b.id::text, coalesce(note_facts(b.id, 'want') -> 'points', '[]'::jsonb))
    )) end
  from profiles a, profiles b
  where a.id = p_user and b.id = p_partner;
$$;

-- 그 회원이 쓴 글 중 상대가 찾던 점. 회원 화면과 관리자 화면이 함께 씁니다. 연봉은 넣지 않습니다.
create or replace function public.introduction_points(p_basis jsonb, p_user uuid)
returns jsonb
language sql
immutable
as $$
  select coalesce(jsonb_agg(x ->> 'label'), '[]'::jsonb)
  from jsonb_array_elements(p_basis -> 'got' -> p_user::text) x
  where (x ->> 'points')::int > 0 and x ->> 'item' <> 'income';
$$;

-- 인자가 늘었으므로 예전 함수를 지우고 새로 만듭니다.
drop function if exists public.save_introduction(uuid, uuid, jsonb, text, boolean);
create or replace function public.save_introduction(
  p_user uuid, p_partner uuid, p_content jsonb, p_source text, p_used_ai boolean,
  p_pick jsonb default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  review boolean := matchmaker_setting('intro_review', 'true')::boolean;
  name_a text := (select nickname from profiles where id = p_user);
  name_b text := (select nickname from profiles where id = p_partner);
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
  -- 매칭 이유는 30일만 둡니다.
  update introductions set basis = null where basis is not null and created_at < now() - interval '30 days';
  insert into introductions (user_a, user_b, content, basis, source, status, sent_at, expires_at)
  values (least(p_user, p_partner), greatest(p_user, p_partner),
          -- AI 에는 별명을 보내지 않으므로, 글에 쓴 "A님"(p_user)과 "B님"(p_partner)을 여기서 별명으로 바꿉니다.
          p_content || jsonb_strip_nulls(jsonb_build_object(
            'reasons', (select jsonb_agg(fill_names(r, name_a, name_b) order by n)
                        from jsonb_array_elements_text(p_content -> 'reasons') with ordinality x(r, n)),
            'difference', fill_names(p_content ->> 'difference', name_a, name_b),
            'question', fill_names(p_content ->> 'question', name_a, name_b)
          )),
          introduction_basis(p_user, p_partner, p_pick),
          p_source,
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

-- AI 사용을 끄거나 글을 지우면, 그 회원의 비공개 글에서 나온 이유를 지웁니다.
create or replace function public.clear_introduction_basis()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  who uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
begin
  if tg_table_name = 'user_consents' then
    if new.kind <> 'ai_matchmaker' or new.agreed then
      return null;
    end if;
  end if;
  update introductions set basis = basis - array['got', 'wishes', 'why', 'others']
  where who in (user_a, user_b) and basis is not null;
  update introductions
  set basis = jsonb_set(basis, '{others}', coalesce((
    select jsonb_agg(x) from jsonb_array_elements(basis -> 'others') x where x ->> 'id' <> who::text
  ), '[]'::jsonb))
  where basis -> 'others' @> jsonb_build_array(jsonb_build_object('id', who));
  return null;
end;
$$;
drop trigger if exists matchmaker_notes_clear_basis on matchmaker_notes;
create trigger matchmaker_notes_clear_basis
  after delete on matchmaker_notes
  for each row execute function public.clear_introduction_basis();
drop trigger if exists user_consents_clear_basis on user_consents;
create trigger user_consents_clear_basis
  after insert on user_consents
  for each row execute function public.clear_introduction_basis();

-- ---------------------------------------------------------------------
-- 3. 회원용: 내가 쓴 글 중 상대가 찾던 점 추가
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
        'my_points', introduction_points(i.basis, me.id),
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
-- 4. 관리자용: 매칭 이유와 최근 7일 소개
-- ---------------------------------------------------------------------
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
    -- 두 사람에게 각각 보이는 "상대가 찾던 점"
    'points', jsonb_build_object(
      i.user_a::text, introduction_points(i.basis, i.user_a),
      i.user_b::text, introduction_points(i.basis, i.user_b)),
    -- 매칭 이유. 남은 후보는 번호 대신 별명으로 바꿉니다.
    'basis', case when i.basis is null then null else
      (i.basis - 'others') || jsonb_build_object('others', coalesce((
        select jsonb_agg(jsonb_build_object('nickname', o.nickname, 'fit', (x ->> 'fit')::int) order by n)
        from jsonb_array_elements(i.basis -> 'others') with ordinality y(x, n)
        join profiles o on o.id = (x ->> 'id')::uuid
      ), '[]'::jsonb))
    end,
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
    -- 최근 7일 동안 보낸 소개. 누가 열어 봤는지, 어떻게 답했는지는 넣지 않습니다.
    'sent_recent', coalesce((
      select jsonb_agg(t.card order by t.sent_at desc)
      from (
        select admin_introduction_card(i) as card, i.sent_at
        from introductions i
        where i.status = 'sent' and i.sent_at > now() - interval '7 days'
        order by i.sent_at desc limit 50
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
-- 실행 권한
-- ---------------------------------------------------------------------
revoke execute on function
  public.note_fit_items(jsonb, jsonb), public.note_fit(jsonb, jsonb), public.introduction_basis(uuid, uuid, jsonb),
  public.introduction_points(jsonb, uuid), public.fill_names(text, text, text), public.save_introduction(uuid, uuid, jsonb, text, boolean, jsonb),
  public.clear_introduction_basis(), public.admin_introduction_card(introductions)
from public, anon, authenticated;
grant execute on function public.save_introduction(uuid, uuid, jsonb, text, boolean, jsonb) to service_role;

revoke execute on function public.admin_introductions(), public.my_introduction() from public, anon;
grant execute on function public.admin_introductions(), public.my_introduction() to authenticated;

commit;
