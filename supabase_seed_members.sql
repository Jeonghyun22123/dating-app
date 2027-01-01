-- =====================================================================
-- 소개 시험용 가짜 회원 25명 만들기 (개발 전용, 실제 회원을 받기 전에 지우세요)
--
-- 선행 조건: supabase_matchmaker_5.sql 까지 실행.
-- 사용법: Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 실행.
--         다시 실행하면 이 25명을 지우고 새로 만들므로, 처음 상태에서 몇 번이든 다시 시험할 수 있습니다.
--
-- 예상 결과 (AI 가 누구를 고르든 짝의 수는 같습니다)
--   소개 9건 = 18명, 조건에 맞는 사람이 없는 회원 7명
--     A 진지한 만남 20대 후반   남 2 여 2   → 2건
--     B 진지한 만남 30대 중반   남 2 여 3   → 2건, 여자 1명 남음 (짝수가 아님)
--     C 진지한 만남 40대 초반   남 1 여 1   → 0건, 2명 남음 (담배)
--     D 취미 20대 중반          남 3 여 3   → 3건
--     E 취미 30대 중반          남 1 여 1   → 0건, 2명 남음 (거리)
--     F 동네 친구 20대 후반     여 4        → 2건
--     G 동네 친구 40살 전후     남 1 여 1   → 0건, 2명 남음 (상대가 원하는 나이가 아님)
--
-- 다른 회원과 섞이지 않게 대전 시청 근처에 두고, 거리 조건을 30km 이하로 정했습니다.
-- 이메일은 pool-번호@seed.invalid 이고 비밀번호가 없어 로그인할 수 없습니다. 사진은 기본 이미지로 보입니다.
-- 지우기: 파일 맨 아래 "정리" 쿼리
-- =====================================================================
begin;

delete from auth.users where email like 'pool-%@seed.invalid';

create temporary table pool on commit drop as
select v.*, gen_random_uuid() as id
from (values
  -- 번호, 묶음, 별명, 성별, 나이, 목적, 원하는 성별, 나이 범위, 거리, 동쪽으로 몇 km, 취미, 자기소개,
  -- 나는 이런 사람이에요 (글, 기억한 내용), 이런 사람을 원해요 (글, 기억한 내용)
  (1, 'A', '민준', 'male', 29, 'serious', 'female', 26, 32, 30, 0.5, '{러닝,카페,여행}', '주말 아침엔 갑천을 달려요.',
   '키 178이고 대기업 다녀요. 4년제 나왔고 담배는 안 피워요. 술은 가끔 마셔요.',
   '{"height_cm":178,"job":"대기업","school":"그 외 4년제","smoking":"안 피움","drinking":"가볍게"}',
   '같이 달릴 수 있고 담배 안 피우는 사람이면 좋겠어요.',
   '{"smoking":"안 피움","points":["함께 달리기를 좋아하는 사람"]}'),
  (2, 'A', '시우', 'male', 30, 'serious', 'female', 26, 32, 30, 1.0, '{독서,카페,전시}', '조용한 카페에서 책 읽는 걸 좋아해요.',
   '키 171, 중소기업 다녀요. 담배도 술도 안 해요.',
   '{"height_cm":171,"job":"중소기업","smoking":"안 피움","drinking":"안 마심"}',
   '술 많이 안 마시고 대화가 잘 통하는 사람이요.',
   '{"drinking":"가볍게","points":["대화가 잘 통하는 사람"]}'),
  (3, 'A', '서윤', 'female', 28, 'serious', 'male', 26, 32, 30, 1.5, '{러닝,여행,요리}', '여행 계획 세우는 게 취미예요.',
   '키 165, 공공기관 다녀요. 담배 안 피우고 술은 가끔이요.',
   '{"height_cm":165,"job":"공무원·공공기관","smoking":"안 피움","drinking":"가볍게"}',
   '키 175 이상이면 좋겠고 담배는 싫어요.',
   '{"height_min":175,"smoking":"안 피움"}'),
  (4, 'A', '하윤', 'female', 29, 'serious', 'male', 26, 32, 30, 2.0, '{독서,전시,카페}', '전시 보고 천천히 걷는 하루가 좋아요.',
   '키 160, 전문직이에요. 담배도 술도 안 해요.',
   '{"height_cm":160,"job":"전문직","smoking":"안 피움","drinking":"안 마심"}',
   '다정하고 책 좋아하는 사람. 술 많이 마시는 사람은 싫어요.',
   '{"drinking":"가볍게","points":["다정하게 말하는 사람","책을 좋아하는 사람"]}'),

  (5, 'B', '도현', 'male', 35, 'serious', 'female', 33, 38, 30, 0.5, '{요리,와인,캠핑}', '퇴근하고 요리하면서 하루를 마무리해요.',
   '키 180, 외국계 회사 다녀요. 연봉은 7천 정도이고 담배는 안 피워요.',
   '{"height_cm":180,"job":"외국계","income":"7천만~1억 원","smoking":"안 피움"}',
   '같이 요리하고 캠핑 갈 수 있는 사람이요.',
   '{"points":["캠핑을 좋아하는 사람","함께 요리하기를 좋아하는 사람"]}'),
  (6, 'B', '주원', 'male', 36, 'serious', 'female', 33, 38, 30, 1.0, '{등산,사진,카페}', '산에 오르면 생각이 정리돼요.',
   '키 174, 공무원이에요. 담배 안 피우고 술은 가끔 마셔요.',
   '{"height_cm":174,"job":"공무원·공공기관","smoking":"안 피움","drinking":"가볍게"}',
   '안정적인 직업이면 좋겠고 담배는 안 피웠으면 해요.',
   '{"jobs":["대기업","공무원·공공기관","전문직"],"smoking":"안 피움"}'),
  (7, 'B', '지안', 'female', 34, 'serious', 'male', 33, 38, 30, 1.5, '{캠핑,요리,여행}', '계절마다 캠핑을 가요.',
   '키 163, 대기업 다녀요. 담배 안 피워요.',
   '{"height_cm":163,"job":"대기업","smoking":"안 피움"}',
   '연봉 5천 이상이고 캠핑 좋아하는 사람이면 좋겠어요.',
   '{"income_min":"5천만 원","points":["캠핑을 좋아하는 사람"]}'),
  (8, 'B', '수빈', 'female', 35, 'serious', 'male', 33, 38, 30, 2.0, '{등산,사진}', '사진기 들고 산에 가요.',
   '키 168, 초등학교 선생님이에요. 술은 가끔 마시고 담배는 안 피워요.',
   '{"height_cm":168,"job":"공무원·공공기관","smoking":"안 피움","drinking":"가볍게"}',
   '등산 같이 다닐 사람. 키는 170 이상이면 좋아요.',
   '{"height_min":170,"points":["등산을 좋아하는 사람"]}'),
  (9, 'B', '은서', 'female', 36, 'serious', 'male', 33, 38, 30, 2.5, '{와인,영화}', '좋은 영화 한 편이면 충분해요.',
   '키 158, 프리랜서예요. 담배는 안 피우고 술은 가볍게 즐겨요.',
   '{"height_cm":158,"job":"자영업·프리랜서","smoking":"안 피움","drinking":"가볍게"}',
   '영화 좋아하고 담배 안 피우는 사람이요.',
   '{"smoking":"안 피움","points":["영화를 좋아하는 사람"]}'),

  (10, 'C', '태윤', 'male', 41, 'serious', 'female', 39, 44, 30, 0.5, '{캠핑,맛집 탐방}', '맛있는 걸 나눠 먹는 게 좋아요.',
   '키 176, 자영업 해요. 담배를 피워요.',
   '{"height_cm":176,"job":"자영업·프리랜서","smoking":"피움"}',
   '편하게 웃을 수 있는 사람이면 돼요.',
   '{"points":["편하게 웃을 수 있는 사람"]}'),
  (11, 'C', '유진', 'female', 41, 'serious', 'male', 39, 44, 30, 1.0, '{맛집 탐방,독서}', '느긋한 저녁을 좋아해요.',
   '키 162, 중견기업 다녀요. 담배 안 피워요.',
   '{"height_cm":162,"job":"중견기업","smoking":"안 피움"}',
   '담배 피우는 사람은 정말 싫어요.',
   '{"smoking":"안 피움"}'),

  (12, 'D', '건우', 'male', 25, 'hobby', 'female', 23, 29, 20, 0.5, '{클라이밍,러닝}', '클라이밍 2년 차예요.',
   '키 176, 대학원생이에요. 담배 안 피워요.',
   '{"height_cm":176,"job":"학생","grad_school":true,"smoking":"안 피움"}',
   '같이 클라이밍 하실 분이요.',
   '{"points":["클라이밍을 좋아하는 사람"]}'),
  (13, 'D', '우진', 'male', 26, 'hobby', 'female', 23, 29, 20, 1.0, '{보드게임,영화}', '보드게임을 서른 개쯤 모았어요.',
   '키 173, 스타트업 다녀요. 술은 안 마셔요.',
   '{"height_cm":173,"job":"스타트업","drinking":"안 마심"}',
   '보드게임 좋아하는 사람이면 누구든 좋아요.',
   '{"points":["보드게임을 좋아하는 사람"]}'),
  (14, 'D', '선우', 'male', 27, 'hobby', 'female', 23, 29, 20, 1.5, '{사진,여행}', '필름 사진을 찍어요.',
   '키 181, 중견기업 다녀요.',
   '{"height_cm":181,"job":"중견기업"}',
   '사진 찍으러 같이 다닐 사람이요.',
   '{"points":["사진 찍기를 좋아하는 사람"]}'),
  (15, 'D', '채원', 'female', 24, 'hobby', 'male', 23, 29, 20, 2.0, '{클라이밍,카페}', '클라이밍 이제 막 시작했어요.',
   '키 167, 대학생이에요. 담배 안 피워요.',
   '{"height_cm":167,"job":"학생","smoking":"안 피움"}',
   '클라이밍 알려줄 수 있는 사람. 키 175 이상이면 더 좋아요.',
   '{"height_min":175,"points":["클라이밍을 좋아하는 사람"]}'),
  (16, 'D', '예린', 'female', 26, 'hobby', 'male', 23, 29, 20, 2.5, '{보드게임,게임}', '주말엔 친구들과 보드게임 해요.',
   '키 161, 스타트업 다녀요.',
   '{"height_cm":161,"job":"스타트업"}',
   '느긋하게 게임 즐기는 사람이요.',
   '{"points":["보드게임을 좋아하는 사람"]}'),
  (17, 'D', '다은', 'female', 27, 'hobby', 'male', 23, 29, 20, 3.0, '{사진,전시}', '골목 사진 찍는 걸 좋아해요.',
   '키 164, 프리랜서예요.',
   '{"height_cm":164,"job":"자영업·프리랜서"}',
   '사진 이야기 나눌 사람이요.',
   '{"points":["사진 찍기를 좋아하는 사람"]}'),

  (18, 'E', '승현', 'male', 34, 'hobby', 'female', 32, 37, 10, 0.5, '{와인,요리}', '와인 공부를 시작했어요.',
   '키 177, 대기업 다녀요. 담배 안 피워요.',
   '{"height_cm":177,"job":"대기업","smoking":"안 피움"}',
   '와인 좋아하는 사람이요.',
   '{"points":["와인을 좋아하는 사람"]}'),
  (19, 'E', '나연', 'female', 34, 'hobby', 'male', 32, 37, 30, 20.0, '{와인,요리}', '와인에 어울리는 안주를 만들어요.',
   '키 166, 전문직이에요. 담배 안 피워요.',
   '{"height_cm":166,"job":"전문직","smoking":"안 피움"}',
   '와인 같이 즐길 사람. 키 175 이상이면 좋아요.',
   '{"height_min":175,"points":["와인을 좋아하는 사람"]}'),

  (20, 'F', '소율', 'female', 26, 'friend', 'female', 24, 30, 20, 0.5, '{카페,독서}', '동네 카페를 하나씩 가 보는 중이에요.',
   '공공기관 다녀요. 담배 안 피워요.', '{"job":"공무원·공공기관","smoking":"안 피움"}',
   '카페에서 수다 떨 친구요.', '{"points":["카페를 좋아하는 사람"]}'),
  (21, 'F', '아린', 'female', 27, 'friend', 'female', 24, 30, 20, 1.0, '{산책,카페}', '저녁 산책 친구를 찾아요.',
   '중소기업 다녀요. 술은 가끔 마셔요.', '{"job":"중소기업","drinking":"가볍게"}',
   '저녁에 같이 걸을 친구요.', '{"points":["산책을 좋아하는 사람"]}'),
  (22, 'F', '윤아', 'female', 28, 'friend', 'female', 24, 30, 20, 1.5, '{산책,반려동물}', '강아지랑 매일 산책해요.',
   '프리랜서예요. 담배 안 피워요.', '{"job":"자영업·프리랜서","smoking":"안 피움"}',
   '강아지 좋아하는 친구요.', '{"points":["강아지를 좋아하는 사람"]}'),
  (23, 'F', '가은', 'female', 25, 'friend', 'female', 24, 30, 20, 2.0, '{독서,전시}', '요즘 단편 소설에 빠졌어요.',
   '대학원 다녀요.', '{"job":"학생","grad_school":true}',
   '책 이야기 나눌 친구요.', '{"points":["책을 좋아하는 사람"]}'),

  (24, 'G', '재훈', 'male', 40, 'friend', 'female', 38, 43, 30, 0.5, '{등산,캠핑}', '등산하고 막걸리 한 잔이 낙이에요.',
   '키 172, 공공기관 다녀요.', '{"height_cm":172,"job":"공무원·공공기관"}',
   '등산 친구면 좋겠어요.', '{"points":["등산을 좋아하는 사람"]}'),
  (25, 'G', '미소', 'female', 39, 'friend', 'male', 32, 36, 30, 1.0, '{등산,사진}', '가까운 산부터 천천히 다녀요.',
   '키 164, 전문직이에요.', '{"height_cm":164,"job":"전문직"}',
   '산에 같이 갈 친구요.', '{"points":["등산을 좋아하는 사람"]}')
) v(n, grp, nickname, gender, age, purpose, want_gender, age_min, age_max, km, east_km, hobbies, bio,
    about, about_facts, want, want_facts);

-- 예상이 어긋나지 않게, 대전 근처에 다른 회원이 있으면 만들지 않고 멈춥니다.
do $$
begin
  if exists (select 1 from profiles
             where location is not null
               and st_dwithin(location, st_setsrid(st_makepoint(127.3845, 36.3504), 4326)::geography, 60000)) then
    raise exception '대전 근처에 다른 회원이 있어 예상과 결과가 달라질 수 있어요. 만들지 않았습니다.';
  end if;
end;
$$;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated',
       format('pool-%s@seed.invalid', lpad(n::text, 2, '0')), '', now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from pool;

insert into profiles (
  id, nickname, gender, birth_date, purpose, hobbies, bio, location, neighborhood_name,
  verification_status, selfie_submitted_at, onboarding_completed_at,
  pref_genders, pref_age_min, pref_age_max, pref_distance_km
)
select id, nickname, gender, (current_date - make_interval(years => age, days => 100))::date, purpose,
       hobbies::text[], bio,
       st_project(st_setsrid(st_makepoint(127.3845, 36.3504), 4326)::geography, east_km * 1000, radians(90)),
       '둔산동', 'approved', now(), now(), array[want_gender], age_min, age_max, km
from pool;

insert into profile_photos (user_id, storage_path, position, moderation_status)
select id, format('seed/%s.jpg', id), 0, 'approved' from pool;

insert into user_consents (user_id, kind, version, agreed)
select id, 'ai_matchmaker', matchmaker_setting('notice_version', '1'), true from pool;

insert into matchmaker_notes (user_id, kind, body, facts)
select id, 'about', about, about_facts::jsonb from pool
union all
select id, 'want', want, want_facts::jsonb from pool;

commit;

-- 확인: 회원마다 지금 소개받을 수 있는 상대 (누구에게도 없으면 "없음")
select p.nickname as "회원", p.gender as "성별", p.purpose as "목적",
       extract(year from age(p.birth_date))::int as "나이",
       coalesce(string_agg(c.nickname, ', ' order by c.nickname), '없음') as "소개될 수 있는 상대"
from auth.users u
join profiles p on p.id = u.id
left join lateral (
  select q.nickname from profiles q where introduction_fits(p.id, q.id)
) c on true
where u.email like 'pool-%@seed.invalid'
group by u.email, p.nickname, p.gender, p.purpose, p.birth_date
order by u.email;

-- ---------------------------------------------------------------------
-- 결과 보기 (소개를 만든 뒤, 아래 select 만 실행)
-- ---------------------------------------------------------------------
-- select a.nickname as "회원 1", b.nickname as "회원 2", i.source as "고른 방법", i.content -> 'reasons' as "소개 이유"
-- from introductions i
-- join profiles a on a.id = i.user_a
-- join profiles b on b.id = i.user_b
-- where i.user_a in (select id from auth.users where email like 'pool-%@seed.invalid')
-- order by a.purpose, a.birth_date desc;

-- ---------------------------------------------------------------------
-- 정리: 이 가짜 회원 25명 지우기 (소개, 글, 대화도 함께 지워집니다)
-- ---------------------------------------------------------------------
-- delete from auth.users where email like 'pool-%@seed.invalid';
