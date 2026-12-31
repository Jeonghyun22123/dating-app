-- =====================================================================
-- Dating App · AI 주선자 1단계 (가입 인터뷰) 마이그레이션
-- 선행 조건: 지금까지의 supabase_*.sql 실행 완료
-- 사용법: Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 실행하세요.
--         여러 번 실행해도 됩니다. 기존 데이터는 지우지 않습니다.
--
-- 포함 내용
--   1. AI 사용 동의 (user_consents 에 'ai_matchmaker' 종류 추가)
--   2. 질문, 답변, 진행 상태, 소개 초안, AI 사용 횟수 테이블
--   3. 앱이 부르는 함수: my_interview / set_ai_consent / save_interview_answer
--                       set_answer_visibility / save_intro
--   4. 서버 함수(Edge Function)만 부르는 함수: intro_material / take_ai_call / save_intro_draft
--                                          embedding_allowed / embedding_targets
--
-- 보안 원칙
--   - 답변은 본인만 읽습니다. 관리자도 앱에서 읽을 수 없습니다.
--   - 쓰기는 모두 함수로만 합니다 (테이블에 직접 쓰는 권한을 주지 않음).
--   - 비공개 답변은 intro_material 이 아예 내보내지 않으므로 AI 업체로 가지 않습니다.
--   - 회원과 연결된 테이블은 모두 on delete cascade 라서 탈퇴하면 함께 지워집니다.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. 동의 종류 추가, 설정값
--    notice_version : AI 안내문 버전. 보내는 정보나 업체가 바뀌면 올리세요 → 다시 동의를 받습니다.
--    daily_user_limit / daily_total_limit : 하루 AI 호출 한도 (회원 1명 / 서비스 전체)
-- ---------------------------------------------------------------------
alter table user_consents drop constraint if exists user_consents_kind_check;
alter table user_consents add constraint user_consents_kind_check
  check (kind in ('terms', 'privacy', 'location', 'marketing', 'biometric', 'ai_matchmaker'));

insert into app_settings (key, value) values
  ('matchmaker', '{"notice_version": "1", "daily_user_limit": 5, "daily_total_limit": 300}')
on conflict (key) do nothing;

create or replace function public.matchmaker_setting(p_key text, p_default text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select value ->> p_key from app_settings where key = 'matchmaker'), p_default);
$$;

-- 지금 AI 를 써도 되는지: true = 동의, false = 거부·철회, null = 아직 묻지 않음(또는 안내문이 바뀜)
create or replace function public.ai_consent_state(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when c.agreed and c.version is distinct from matchmaker_setting('notice_version', '1') then null
    else c.agreed
  end
  from user_consents c
  where c.user_id = p_user and c.kind = 'ai_matchmaker'
  order by c.created_at desc
  limit 1;
$$;

-- ---------------------------------------------------------------------
-- 2. 테이블
-- ---------------------------------------------------------------------

-- 질문. options 의 line 은 AI 를 쓸 수 없을 때 소개 글에 그대로 넣는 문장입니다.
create table if not exists interview_questions (
  id text primary key,
  kind text not null default 'signup' check (kind in ('signup', 'daily')),
  position int not null,
  question text not null,
  options jsonb not null default '[]',
  max_choices int not null default 1 check (max_choices between 1 and 5),
  placeholder text,
  default_public boolean not null default true,
  is_active boolean not null default true
);

create table if not exists interview_answers (
  user_id uuid references profiles(id) on delete cascade not null,
  question_id text references interview_questions(id) on delete cascade not null,
  choices text[] not null default '{}',
  custom_text text check (char_length(custom_text) <= 200),
  is_public boolean not null,
  skipped boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table if not exists interview_progress (
  user_id uuid references profiles(id) on delete cascade primary key,
  finished_at timestamptz not null default now()
);

-- 아직 저장하지 않은 소개 초안 (회원당 하나). sentences: [{ "text": 문장, "sources": [근거] }]
create table if not exists intro_drafts (
  user_id uuid references profiles(id) on delete cascade primary key,
  sentences jsonb not null,
  source text not null check (source in ('ai', 'fallback')),
  created_at timestamptz not null default now()
);

-- 회원별 하루 AI 호출 횟수 (내용은 남기지 않습니다)
create table if not exists ai_usage (
  user_id uuid references profiles(id) on delete cascade not null,
  day date not null,
  calls int not null default 0,
  primary key (user_id, day)
);
create index if not exists ai_usage_day_idx on ai_usage (day);

alter table interview_questions enable row level security;
alter table interview_answers enable row level security;
alter table interview_progress enable row level security;
alter table intro_drafts enable row level security;
alter table ai_usage enable row level security;

revoke all on interview_questions, interview_answers, interview_progress, intro_drafts, ai_usage
  from anon, authenticated;
grant select on interview_questions, interview_answers, interview_progress, intro_drafts to authenticated;

drop policy if exists "Members can view active questions" on interview_questions;
create policy "Members can view active questions"
on interview_questions for select to authenticated using (is_active);

-- 관리자 예외를 일부러 두지 않았습니다.
drop policy if exists "Users can view own answers" on interview_answers;
create policy "Users can view own answers"
on interview_answers for select to authenticated using (user_id = auth.uid());

drop policy if exists "Users can view own interview progress" on interview_progress;
create policy "Users can view own interview progress"
on interview_progress for select to authenticated using (user_id = auth.uid());

drop policy if exists "Users can view own intro draft" on intro_drafts;
create policy "Users can view own intro draft"
on intro_drafts for select to authenticated using (user_id = auth.uid());
-- ai_usage 는 서버만 씁니다 (정책과 권한 없음).

insert into interview_questions (id, position, question, options, max_choices, placeholder, default_public) values
  ('rest', 1, '쉬는 날엔 주로 어떻게 보내요?', '[
    {"label": "집에서 푹 쉬어요", "line": "쉬는 날엔 집에서 푹 쉬는 편이에요."},
    {"label": "맛집이나 카페를 찾아다녀요", "line": "쉬는 날엔 맛집이나 카페를 찾아다녀요."},
    {"label": "밖에서 몸을 움직여요", "line": "쉬는 날엔 밖에서 몸을 움직이는 걸 좋아해요."},
    {"label": "영화나 책을 봐요", "line": "쉬는 날엔 영화나 책을 봐요."},
    {"label": "친구들을 만나요", "line": "쉬는 날엔 친구들을 만나요."},
    {"label": "가까운 곳으로 훌쩍 떠나요", "line": "쉬는 날엔 가까운 곳으로 훌쩍 떠나요."}
  ]', 3, '예: 아침엔 늦잠, 오후엔 동네 산책', true),
  ('contact', 2, '연락은 어느 정도가 편해요?', '[
    {"label": "틈틈이 자주 해요", "line": "연락은 틈틈이 자주 하는 게 편해요."},
    {"label": "아침저녁으로 한두 번이면 좋아요", "line": "연락은 아침저녁으로 한두 번이면 좋아요."},
    {"label": "필요할 때 짧게 해요", "line": "연락은 필요할 때 짧게 하는 편이에요."},
    {"label": "톡보다 전화가 편해요", "line": "연락은 톡보다 전화가 편해요."},
    {"label": "답이 늦어도 괜찮아요", "line": "답이 조금 늦어도 괜찮아요."}
  ]', 2, '예: 일할 땐 늦지만 퇴근하면 꼭 답해요', true),
  ('dealbreaker', 3, '이것만은 안 맞는다 싶은 게 있어요?', '[
    {"label": "연락이 자주 끊기는 것", "line": "연락이 자주 끊기면 조금 힘들어요."},
    {"label": "약속 시간에 자주 늦는 것", "line": "약속 시간은 서로 지켰으면 해요."},
    {"label": "말을 거칠게 하는 것", "line": "말을 부드럽게 하는 사람이 편해요."},
    {"label": "담배", "line": "담배를 피우지 않는 사람이면 좋겠어요."},
    {"label": "술을 많이 마시는 것", "line": "술은 가볍게 즐기는 사람이 편해요."},
    {"label": "갑자기 약속을 잡는 것", "line": "약속은 미리 잡는 게 편해요."}
  ]', 3, '예: 식당에서 휴대폰만 보는 것', false)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 3. 앱이 부르는 함수
-- ---------------------------------------------------------------------

-- 인터뷰 화면에 필요한 내 정보를 한 번에. 아래 저장 함수들도 모두 이 값을 돌려줍니다.
create or replace function public.my_interview()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'notice_version', matchmaker_setting('notice_version', '1'),
    'consent', ai_consent_state(auth.uid()),
    'finished', exists (select 1 from interview_progress p where p.user_id = auth.uid()),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id,
        'question', q.question,
        'options', (select coalesce(jsonb_agg(o.value -> 'label' order by o.ordinality), '[]'::jsonb)
                    from jsonb_array_elements(q.options) with ordinality o),
        'max_choices', q.max_choices,
        'placeholder', q.placeholder,
        'default_public', q.default_public
      ) order by q.position)
      from interview_questions q where q.kind = 'signup' and q.is_active
    ), '[]'::jsonb),
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'question_id', a.question_id,
        'choices', a.choices,
        'custom_text', a.custom_text,
        'is_public', a.is_public,
        'skipped', a.skipped
      ))
      from interview_answers a where a.user_id = auth.uid()
    ), '[]'::jsonb),
    'draft', (
      select jsonb_build_object('sentences', d.sentences, 'source', d.source)
      from intro_drafts d where d.user_id = auth.uid()
    ),
    'remaining', greatest(
      matchmaker_setting('daily_user_limit', '5')::int
        - coalesce((select u.calls from ai_usage u
                    where u.user_id = auth.uid() and u.day = (now() at time zone 'Asia/Seoul')::date), 0),
      0)
  );
$$;

-- AI 사용 동의·거부·철회. p_version 은 화면에서 본 안내문 버전입니다.
create or replace function public.set_ai_consent(p_version text, p_agreed boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if not is_active_user() then
    raise exception '이용할 수 없는 계정입니다.';
  end if;
  if p_agreed is null then
    raise exception '동의 여부가 필요합니다.';
  end if;
  if p_version is distinct from matchmaker_setting('notice_version', '1') then
    raise exception 'AI 안내문이 새로 바뀌었어요. 화면을 다시 열어 확인해 주세요.';
  end if;

  if ai_consent_state(me) is distinct from p_agreed then
    insert into user_consents (user_id, kind, version, agreed, created_at)
    values (me, 'ai_matchmaker', p_version, p_agreed, clock_timestamp());
  end if;

  -- 거부·철회하면 AI 로 만든 초안과 성향 분석값을 바로 지웁니다.
  -- 이미 저장한 소개 글은 회원이 확인하고 올린 자기 글이라 그대로 둡니다.
  if not p_agreed then
    delete from intro_drafts where user_id = me;
    update profiles set embedding = null where id = me and embedding is not null;
  end if;
  return my_interview();
end;
$$;

-- 답변 저장 (건너뛰기 포함). 답이 바뀌면 예전 답으로 만든 초안은 버립니다.
create or replace function public.save_interview_answer(
  p_question text,
  p_choices text[] default '{}',
  p_custom text default null,
  p_skipped boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  q interview_questions%rowtype;
  next_choices text[];
  next_custom text := nullif(btrim(coalesce(p_custom, '')), '');
  changed int;
begin
  if not is_active_user() then
    raise exception '이용할 수 없는 계정입니다.';
  end if;
  select * into q from interview_questions where id = p_question and is_active;
  if not found then
    raise exception '질문을 찾을 수 없습니다.';
  end if;

  if coalesce(p_skipped, false) then
    next_choices := '{}';
    next_custom := null;
  else
    -- 보기에 있는 것만, 겹치지 않게, 보기 순서대로 저장합니다.
    select coalesce(array_agg(o.value ->> 'label' order by o.ordinality), '{}') into next_choices
    from jsonb_array_elements(q.options) with ordinality o
    where o.value ->> 'label' = any (coalesce(p_choices, '{}'));

    if cardinality(next_choices) > q.max_choices then
      raise exception '%개까지 고를 수 있어요.', q.max_choices;
    end if;
    if char_length(next_custom) > 200 then
      raise exception '직접 쓰기는 200자까지 쓸 수 있어요.';
    end if;
    if cardinality(next_choices) = 0 and next_custom is null then
      raise exception '답을 고르거나 직접 써 주세요.';
    end if;
  end if;

  insert into interview_answers as a (user_id, question_id, choices, custom_text, is_public, skipped)
  values (me, q.id, next_choices, next_custom, q.default_public, coalesce(p_skipped, false))
  on conflict (user_id, question_id) do update
    set choices = excluded.choices,
        custom_text = excluded.custom_text,
        skipped = excluded.skipped,
        updated_at = clock_timestamp()
    where (a.choices, a.custom_text, a.skipped)
      is distinct from (excluded.choices, excluded.custom_text, excluded.skipped);
  get diagnostics changed = row_count;
  if changed > 0 then
    delete from intro_drafts where user_id = me;
  end if;
  return my_interview();
end;
$$;

create or replace function public.set_answer_visibility(p_question text, p_public boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_active_user() then
    raise exception '이용할 수 없는 계정입니다.';
  end if;
  update interview_answers set is_public = coalesce(p_public, false), updated_at = clock_timestamp()
  where user_id = auth.uid() and question_id = p_question;
  return my_interview();
end;
$$;

-- 회원이 확인한 소개를 프로필에 저장하고 인터뷰를 마칩니다. 비어 있으면 기존 자기소개를 건드리지 않습니다.
create or replace function public.save_intro(p_bio text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  next_bio text := nullif(btrim(coalesce(p_bio, '')), '');
begin
  if not is_active_user() then
    raise exception '이용할 수 없는 계정입니다.';
  end if;
  if char_length(next_bio) > 500 then
    raise exception '소개는 500자까지 쓸 수 있어요.';
  end if;
  if next_bio is not null then
    update profiles set bio = next_bio where id = me;
  end if;
  insert into interview_progress (user_id) values (me) on conflict (user_id) do nothing;
  delete from intro_drafts where user_id = me;
  return my_interview();
end;
$$;

-- ---------------------------------------------------------------------
-- 4. 서버 함수(service_role)만 부르는 함수
-- ---------------------------------------------------------------------

-- 소개 글 재료. 공개를 허락한 답변만 담고, 닉네임·나이·동네·연락처는 담지 않습니다.
create or replace function public.intro_material(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'consent', coalesce(ai_consent_state(p.id), false),
    'purpose', p.purpose,
    -- 답변이 마지막으로 바뀐 때. 초안을 저장할 때 그대로면 최신 답변으로 쓴 것입니다.
    'version', coalesce((select max(a.updated_at)::text from interview_answers a where a.user_id = p.id), ''),
    'hobbies', p.hobbies,
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id,
        'question', q.question,
        'choices', a.choices,
        'custom_text', a.custom_text,
        'lines', (select coalesce(jsonb_agg(o.value -> 'line' order by o.ordinality), '[]'::jsonb)
                  from jsonb_array_elements(q.options) with ordinality o
                  where o.value ->> 'label' = any (a.choices))
      ) order by q.position)
      from interview_answers a
      join interview_questions q on q.id = a.question_id
      where a.user_id = p.id and a.is_public and not a.skipped and q.kind = 'signup'
    ), '[]'::jsonb)
  )
  from profiles p
  where p.id = p_user and not p.is_banned;
$$;

-- AI 를 부르기 직전에 횟수를 1 올립니다. 반환: 'ok' / 'user_limit' / 'total_limit'
create or replace function public.take_ai_call(p_user uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
  taken int;
begin
  if (select coalesce(sum(calls), 0) from ai_usage where day = today)
     >= matchmaker_setting('daily_total_limit', '300')::int then
    return 'total_limit';
  end if;
  -- 한 문장으로 올리므로 버튼을 동시에 여러 번 눌러도 한도를 넘지 않습니다.
  insert into ai_usage as u (user_id, day, calls) values (p_user, today, 1)
  on conflict (user_id, day) do update set calls = u.calls + 1
    where u.calls < matchmaker_setting('daily_user_limit', '5')::int
  returning calls into taken;
  return case when taken is null then 'user_limit' else 'ok' end;
end;
$$;

-- 초안 저장. AI 를 부르는 사이에 동의를 철회했거나 답변·공개 설정이 바뀌었으면 저장하지 않고 false 를 돌려줍니다.
create or replace function public.save_intro_draft(p_user uuid, p_version text, p_sentences jsonb, p_source text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if ai_consent_state(p_user) is not true then
    return false;
  end if;
  if p_version is distinct from
     coalesce((select max(a.updated_at)::text from interview_answers a where a.user_id = p_user), '') then
    return false;
  end if;
  insert into intro_drafts (user_id, sentences, source) values (p_user, p_sentences, p_source)
  on conflict (user_id) do update
    set sentences = excluded.sentences, source = excluded.source, created_at = now();
  return true;
end;
$$;

-- 성향 분석(OpenAI)을 해도 되는 회원인지.
--   AI 사용을 거부·철회한 회원은 제외, 아직 묻지 않은 회원은 가입을 마친 기존 회원만 허용합니다.
create or replace function public.embedding_allowed(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select c.agreed from user_consents c
     where c.user_id = p_user and c.kind = 'ai_matchmaker'
     order by c.created_at desc limit 1),
    (select p.onboarding_completed_at is not null from profiles p where p.id = p_user),
    false);
$$;

-- 관리자의 "성향 분석 채우기" 대상
create or replace function public.embedding_targets(p_limit int default 100)
returns table (id uuid, purpose text, hobbies text[], bio text, total bigint)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.purpose, p.hobbies, p.bio, count(*) over ()
  from profiles p
  where p.embedding is null and p.onboarding_completed_at is not null and embedding_allowed(p.id)
  order by p.created_at
  limit p_limit;
$$;

-- ---------------------------------------------------------------------
-- 실행 권한
-- ---------------------------------------------------------------------
revoke execute on function public.matchmaker_setting(text, text) from public, anon, authenticated;
revoke execute on function public.ai_consent_state(uuid) from public, anon, authenticated;
revoke execute on function public.intro_material(uuid) from public, anon, authenticated;
revoke execute on function public.take_ai_call(uuid) from public, anon, authenticated;
revoke execute on function public.save_intro_draft(uuid, text, jsonb, text) from public, anon, authenticated;
revoke execute on function public.embedding_allowed(uuid) from public, anon, authenticated;
revoke execute on function public.embedding_targets(int) from public, anon, authenticated;
grant execute on function public.intro_material(uuid) to service_role;
grant execute on function public.take_ai_call(uuid) to service_role;
grant execute on function public.save_intro_draft(uuid, text, jsonb, text) to service_role;
grant execute on function public.embedding_allowed(uuid) to service_role;
grant execute on function public.embedding_targets(int) to service_role;

revoke execute on function public.my_interview() from public, anon;
revoke execute on function public.set_ai_consent(text, boolean) from public, anon;
revoke execute on function public.save_interview_answer(text, text[], text, boolean) from public, anon;
revoke execute on function public.set_answer_visibility(text, boolean) from public, anon;
revoke execute on function public.save_intro(text) from public, anon;
grant execute on function public.my_interview() to authenticated;
grant execute on function public.set_ai_consent(text, boolean) to authenticated;
grant execute on function public.save_interview_answer(text, text[], text, boolean) to authenticated;
grant execute on function public.set_answer_visibility(text, boolean) to authenticated;
grant execute on function public.save_intro(text) to authenticated;

commit;
