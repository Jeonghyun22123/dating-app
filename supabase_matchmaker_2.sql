-- =====================================================================
-- Dating App · AI 주선자 2단계 (오늘의 질문 · 내 주선자) 마이그레이션
-- 선행 조건: supabase_matchmaker_1.sql 실행 완료
-- 사용법: Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 실행하세요.
--         여러 번 실행해도 됩니다. 기존 데이터는 지우지 않습니다.
--
-- 포함 내용
--   1. 오늘의 질문 14개, 회원별로 어느 날 어떤 질문을 받았는지 기록하는 테이블
--   2. 앱이 부르는 함수: today_question / skip_today_question / my_answers / delete_interview_answer
--   3. 서버 함수(Edge Function)만 부르는 함수: answer_material
--
-- 답변은 1단계의 interview_answers 에 함께 저장하므로 본인만 볼 수 있고, 탈퇴하면 지워집니다.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. 질문과 기록
-- ---------------------------------------------------------------------
insert into interview_questions (id, kind, position, question, options, max_choices, placeholder) values
  ('d_weekend_time', 'daily', 101, '주말 약속은 언제가 좋아요?', '[
    {"label": "느긋한 오전", "line": "주말 약속은 느긋한 오전이 좋아요."},
    {"label": "햇살 좋은 오후", "line": "주말엔 햇살 좋은 오후에 만나는 걸 좋아해요."},
    {"label": "저녁부터 밤까지", "line": "주말 약속은 저녁부터가 좋아요."}
  ]', 1, '예: 일요일 아침은 꼭 쉬어요'),
  ('d_first_place', 'daily', 102, '처음 만나는 날, 어디가 편해요?', '[
    {"label": "조용한 카페", "line": "처음 만날 땐 조용한 카페가 편해요."},
    {"label": "맛있는 밥집", "line": "처음 만나면 맛있는 밥부터 먹고 싶어요."},
    {"label": "걷기 좋은 길", "line": "처음 만날 땐 나란히 걷는 게 편해요."},
    {"label": "전시나 영화", "line": "처음 만나면 전시나 영화를 같이 보고 싶어요."}
  ]', 1, '예: 사람 많은 곳보다 한적한 곳'),
  ('d_food', 'daily', 103, '언제 먹어도 좋은 음식은 뭐예요?', '[
    {"label": "뜨끈한 국물", "line": "뜨끈한 국물 요리는 언제 먹어도 좋아요."},
    {"label": "매콤한 음식", "line": "매콤한 음식을 좋아해요."},
    {"label": "고기", "line": "고기는 언제 먹어도 좋아요."},
    {"label": "회나 해산물", "line": "회나 해산물을 좋아해요."},
    {"label": "빵과 디저트", "line": "빵과 디저트를 좋아해요."}
  ]', 2, '예: 엄마가 끓여 준 된장찌개'),
  ('d_season', 'daily', 104, '어느 계절을 가장 좋아해요?', '[
    {"label": "봄", "line": "봄을 가장 좋아해요."},
    {"label": "여름", "line": "여름을 가장 좋아해요."},
    {"label": "가을", "line": "가을을 가장 좋아해요."},
    {"label": "겨울", "line": "겨울을 가장 좋아해요."}
  ]', 1, '예: 첫눈 오는 날이 제일 좋아요'),
  ('d_talk', 'daily', 105, '이야기할 때 어떤 편이에요?', '[
    {"label": "주로 들어요", "line": "이야기할 땐 주로 듣는 편이에요."},
    {"label": "주로 말해요", "line": "이야기할 땐 말이 많은 편이에요."},
    {"label": "친해지면 말이 많아져요", "line": "처음엔 조용하지만 친해지면 말이 많아져요."}
  ]', 1, '예: 좋아하는 주제가 나오면 멈추지 못해요'),
  ('d_plan', 'daily', 106, '약속을 잡으면 어떻게 준비해요?', '[
    {"label": "미리 다 정해 둬요", "line": "약속이 잡히면 갈 곳을 미리 정해 두는 편이에요."},
    {"label": "큰 것만 정해요", "line": "약속은 큰 것만 정하고 나머지는 그때그때 맞춰요."},
    {"label": "만나서 정해요", "line": "약속은 만나서 정하는 걸 좋아해요."}
  ]', 1, '예: 식당만 예약하고 나머지는 자유롭게'),
  ('d_music', 'daily', 107, '요즘 자주 듣는 음악은요?', '[
    {"label": "잔잔한 발라드", "line": "요즘 잔잔한 발라드를 자주 들어요."},
    {"label": "신나는 댄스", "line": "요즘 신나는 댄스 음악을 자주 들어요."},
    {"label": "힙합이나 알앤비", "line": "요즘 힙합이나 알앤비를 자주 들어요."},
    {"label": "인디나 밴드", "line": "요즘 인디나 밴드 음악을 자주 들어요."},
    {"label": "거의 안 들어요", "line": "음악은 거의 듣지 않는 편이에요."}
  ]', 2, '예: 비 오는 날엔 재즈'),
  ('d_recharge', 'daily', 108, '지친 날엔 어떻게 풀어요?', '[
    {"label": "일찍 자요", "line": "지친 날엔 일찍 자요."},
    {"label": "맛있는 걸 먹어요", "line": "지친 날엔 맛있는 걸 먹으며 풀어요."},
    {"label": "운동을 해요", "line": "지친 날엔 운동으로 풀어요."},
    {"label": "친한 사람과 이야기해요", "line": "지친 날엔 친한 사람과 이야기하며 풀어요."},
    {"label": "혼자 조용히 있어요", "line": "지친 날엔 혼자 조용히 쉬어요."}
  ]', 2, '예: 바다 보러 다녀와요'),
  ('d_together', 'daily', 109, '누군가와 같이 해 보고 싶은 건요?', '[
    {"label": "동네 산책", "line": "함께 동네를 산책하고 싶어요."},
    {"label": "새로운 식당 가 보기", "line": "새로운 식당을 함께 찾아다니고 싶어요."},
    {"label": "운동 같이 하기", "line": "운동을 함께할 사람이 있으면 좋겠어요."},
    {"label": "당일치기 여행", "line": "함께 당일치기 여행을 가 보고 싶어요."},
    {"label": "집에서 요리하기", "line": "함께 요리해서 먹어 보고 싶어요."}
  ]', 2, '예: 새벽에 해 뜨는 거 보기'),
  ('d_drink', 'daily', 110, '카페에 가면 뭘 주문해요?', '[
    {"label": "아메리카노", "line": "카페에선 늘 아메리카노를 마셔요."},
    {"label": "라떼", "line": "카페에선 라떼를 자주 마셔요."},
    {"label": "차나 에이드", "line": "커피보다 차나 에이드를 좋아해요."},
    {"label": "달콤한 음료", "line": "카페에선 달콤한 음료를 골라요."}
  ]', 1, '예: 겨울에도 무조건 아이스'),
  ('d_messages', 'daily', 111, '재미있는 걸 보면 어떻게 해요?', '[
    {"label": "바로 보내 줘요", "line": "재미있는 걸 보면 바로 보내 주는 편이에요."},
    {"label": "만나서 이야기해요", "line": "재미있는 건 아껴 뒀다가 만나서 이야기해요."},
    {"label": "혼자 웃고 말아요", "line": "재미있는 걸 보면 혼자 조용히 웃는 편이에요."}
  ]', 1, '예: 저장해 두고 한꺼번에 보내요'),
  ('d_learn', 'daily', 112, '요즘 배우거나 해 보고 싶은 게 있어요?', '[
    {"label": "새로운 운동", "line": "요즘 새로운 운동을 배워 보고 싶어요."},
    {"label": "악기", "line": "요즘 악기를 배워 보고 싶어요."},
    {"label": "외국어", "line": "요즘 외국어를 배워 보고 싶어요."},
    {"label": "요리나 베이킹", "line": "요즘 요리나 베이킹에 관심이 있어요."},
    {"label": "사진이나 그림", "line": "요즘 사진이나 그림에 관심이 있어요."}
  ]', 2, '예: 서핑을 배워 보고 싶어요'),
  ('d_animal', 'daily', 113, '동물을 좋아해요?', '[
    {"label": "강아지가 좋아요", "line": "강아지를 좋아해요."},
    {"label": "고양이가 좋아요", "line": "고양이를 좋아해요."},
    {"label": "둘 다 좋아요", "line": "강아지도 고양이도 좋아해요."},
    {"label": "보는 것만 좋아요", "line": "동물은 멀리서 보는 게 더 편해요."}
  ]', 1, '예: 열 살 된 강아지와 살아요'),
  ('d_small_joy', 'daily', 114, '최근에 기분 좋았던 일은요?', '[
    {"label": "맛있는 걸 먹은 날", "line": "맛있는 걸 먹으면 하루가 즐거워져요."},
    {"label": "날씨가 좋았던 날", "line": "날씨가 좋으면 그것만으로 기분이 좋아져요."},
    {"label": "반가운 연락을 받은 날", "line": "반가운 연락을 받으면 기분이 좋아져요."},
    {"label": "푹 쉰 날", "line": "푹 쉰 날에 기분이 가장 좋아요."}
  ]', 1, '예: 오래 기른 화분에 꽃이 폈어요')
on conflict (id) do nothing;

-- 회원이 어느 날(한국 시간) 어떤 질문을 받았는지. 답했는지는 interview_answers 로 압니다.
create table if not exists daily_question_log (
  user_id uuid references profiles(id) on delete cascade not null,
  day date not null,
  question_id text references interview_questions(id) on delete cascade not null,
  skipped boolean not null default false,
  primary key (user_id, day)
);
alter table daily_question_log enable row level security;
-- 앱은 아래 함수로만 씁니다 (정책과 권한 없음).
revoke all on daily_question_log from anon, authenticated;

create or replace function public.kst_today()
returns date
language sql
stable
set search_path = public
as $$ select (now() at time zone 'Asia/Seoul')::date; $$;

-- ---------------------------------------------------------------------
-- 2. 앱이 부르는 함수
-- ---------------------------------------------------------------------

-- 홈에 보여줄 오늘의 질문. 답했거나 건너뛰었거나 남은 질문이 없으면 null.
-- 가입 인터뷰를 마친 날에는 이미 질문에 답했으므로 다음 날부터 묻습니다.
create or replace function public.today_question()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  result jsonb;
begin
  if not is_active_user()
     or not exists (select 1 from profiles where id = me and onboarding_completed_at is not null)
     or exists (select 1 from interview_progress
                where user_id = me and (finished_at at time zone 'Asia/Seoul')::date = kst_today()) then
    return null;
  end if;

  -- 오늘 질문이 아직 없으면 고릅니다: 답하지 않은 것 중 받은 적 없는 것, 그다음은 받은 지 오래된 것
  insert into daily_question_log (user_id, day, question_id)
  select me, kst_today(), q.id
  from interview_questions q
  left join lateral (
    select max(l.day) as last_day from daily_question_log l where l.user_id = me and l.question_id = q.id
  ) seen on true
  where q.kind = 'daily' and q.is_active
    and not exists (select 1 from daily_question_log t where t.user_id = me and t.day = kst_today())
    and not exists (select 1 from interview_answers a where a.user_id = me and a.question_id = q.id)
  order by seen.last_day nulls first, q.position
  limit 1
  on conflict (user_id, day) do nothing;

  select jsonb_build_object('id', q.id, 'question', q.question) into result
  from daily_question_log l
  join interview_questions q on q.id = l.question_id and q.is_active
  where l.user_id = me and l.day = kst_today() and not l.skipped
    and not exists (select 1 from interview_answers a where a.user_id = me and a.question_id = q.id);
  return result;
end;
$$;

create or replace function public.skip_today_question()
returns void
language sql
security definer
set search_path = public
as $$
  update daily_question_log set skipped = true where user_id = auth.uid() and day = kst_today();
$$;

-- 내 주선자 화면: 가입 질문 전부 + 답한 오늘의 질문 + 오늘 받은 질문
create or replace function public.my_answers()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id,
    'kind', q.kind,
    'question', q.question,
    'options', (select coalesce(jsonb_agg(o.value -> 'label' order by o.ordinality), '[]'::jsonb)
                from jsonb_array_elements(q.options) with ordinality o),
    'max_choices', q.max_choices,
    'placeholder', q.placeholder,
    'default_public', q.default_public,
    'is_active', q.is_active,
    'answer', case when a.user_id is null or a.skipped then null else jsonb_build_object(
      'question_id', q.id,
      'choices', a.choices,
      'custom_text', a.custom_text,
      'is_public', a.is_public,
      'skipped', a.skipped
    ) end
  ) order by q.kind desc, case when q.kind = 'daily' then a.created_at end desc nulls last, q.position), '[]'::jsonb)
  from interview_questions q
  left join interview_answers a on a.question_id = q.id and a.user_id = auth.uid()
  where auth.uid() is not null
    and (
      a.user_id is not null
      or (q.kind = 'signup' and q.is_active)
      or exists (select 1 from daily_question_log l
                 where l.user_id = auth.uid() and l.day = kst_today() and l.question_id = q.id)
    );
$$;

create or replace function public.delete_interview_answer(p_question text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.';
  end if;
  delete from interview_answers where user_id = auth.uid() and question_id = p_question;
  delete from intro_drafts where user_id = auth.uid();
  -- 오늘의 질문이었다면 홈에 다시 띄우지 않습니다.
  update daily_question_log set skipped = true
  where user_id = auth.uid() and day = kst_today() and question_id = p_question;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. 서버 함수(service_role)만 부르는 함수
-- ---------------------------------------------------------------------

-- 소개에 더할 문장의 재료: 답변 하나. 비공개이거나 답하지 않았으면 answer 가 null 입니다.
create or replace function public.answer_material(p_user uuid, p_question text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'consent', coalesce(ai_consent_state(p.id), false),
    'answer', (
      select jsonb_build_object(
        'id', q.id,
        'question', q.question,
        'choices', a.choices,
        'custom_text', a.custom_text,
        'lines', (select coalesce(jsonb_agg(o.value -> 'line' order by o.ordinality), '[]'::jsonb)
                  from jsonb_array_elements(q.options) with ordinality o
                  where o.value ->> 'label' = any (a.choices))
      )
      from interview_answers a
      join interview_questions q on q.id = a.question_id
      where a.user_id = p.id and a.question_id = p_question and a.is_public and not a.skipped
    )
  )
  from profiles p
  where p.id = p_user and not p.is_banned;
$$;

-- ---------------------------------------------------------------------
-- 실행 권한
-- ---------------------------------------------------------------------
revoke execute on function public.answer_material(uuid, text) from public, anon, authenticated;
grant execute on function public.answer_material(uuid, text) to service_role;

revoke execute on function public.kst_today() from public, anon;
revoke execute on function public.today_question() from public, anon;
revoke execute on function public.skip_today_question() from public, anon;
revoke execute on function public.my_answers() from public, anon;
revoke execute on function public.delete_interview_answer(text) from public, anon;
grant execute on function public.today_question() to authenticated;
grant execute on function public.skip_today_question() to authenticated;
grant execute on function public.my_answers() to authenticated;
grant execute on function public.delete_interview_answer(text) to authenticated;

commit;
