-- =====================================================================
-- 피데라 · 사진 열람 범위 좁히기 (개인정보 보호)
-- 선행 조건: supabase_message_rate_limit.sql 까지 실행 완료
-- 사용법: Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 한 번 실행하세요. 여러 번 실행해도 안전합니다.
--         앱을 새로 배포하거나 서버 함수를 다시 배포할 필요는 없습니다.
--
-- 고치는 것 (화면에는 없지만, 앱을 거치지 않고 서버에 직접 요청하면 가능했던 일)
--   1. 채팅 사진: 관리자가 신고와 관계없는 사진까지 목록을 받아 열 수 있었음
--      → 관리자는 신고 증거(reports.chat_snapshot)에 들어 있는 사진만 열람
--   2. 프로필 사진: 로그인한 회원이 승인된 모든 회원의 사진을 한꺼번에 모을 수 있었음
--      → 지금 추천된 사람 · 매칭된 사람 · 나에게 시그널을 보낸 사람 · (프리미엄) 관심을 보낸 사람만 열람
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. 채팅 사진
-- ---------------------------------------------------------------------
create or replace function public.is_reported_chat_image(p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select is_admin() and exists (
    select 1 from reports r
    where r.chat_snapshot @> jsonb_build_array(jsonb_build_object('image_url', p_path))
  );
$$;

revoke all on function public.is_reported_chat_image(text) from public, anon;
grant execute on function public.is_reported_chat_image(text) to authenticated;

drop policy if exists "chat-images: view in own match" on storage.objects;
create policy "chat-images: view in own match"
on storage.objects for select to authenticated
using (
  bucket_id = 'chat-images'
  and (
    public.is_chat_member((storage.foldername(name))[1])
    or public.is_reported_chat_image(name)
  )
);

-- ---------------------------------------------------------------------
-- 2. 프로필 사진
-- ---------------------------------------------------------------------
-- 내가 지금 볼 수 있는 다른 회원의 사진 경로.
-- 앱이 쓰는 목록 함수와 조건이 같아야 합니다. 새 화면에서 다른 회원 사진을 보여주려면 여기에도 추가하세요.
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
    select b.liker
    from received_likes_base(auth.uid()) b
    where exists (select 1 from profiles me where me.id = auth.uid() and is_premium_active(me))
  ) visible
  join profiles p on p.id = visible.id and not p.is_banned
  join profile_photos pp on pp.user_id = p.id and pp.moderation_status = 'approved'
  where is_active_user() and not is_blocked_between(auth.uid(), p.id);
$$;

revoke all on function public.my_visible_photo_paths() from public, anon;
grant execute on function public.my_visible_photo_paths() to authenticated;

-- 사진 기록 표: 본인 것만 (관리자는 심사용으로 전체).
-- 다른 회원의 사진 경로는 추천·매칭 같은 서버 함수로만 받습니다.
drop policy if exists "Users can view own photos and approved photos of others" on profile_photos;
drop policy if exists "Users can view own photos" on profile_photos;
create policy "Users can view own photos"
on profile_photos for select to authenticated
using (user_id = auth.uid() or is_admin());

-- 사진 파일: 내 폴더, 관리자 심사, 위에서 정한 사람의 승인된 사진.
-- in (select ...) 로 써야 사진 여러 장을 한 번에 열어도 목록 계산을 한 번만 합니다.
drop policy if exists "profile-photos: view own or approved" on storage.objects;
drop policy if exists "profile-photos: view own or visible" on storage.objects;
create policy "profile-photos: view own or visible"
on storage.objects for select to authenticated
using (
  bucket_id = 'profile-photos'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or (select public.is_admin())
    or name in (select public.my_visible_photo_paths())
  )
);

commit;

-- 확인: 두 값이 모두 true 이면 적용된 것입니다.
select
  exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'chat-images: view in own match' and qual like '%is_reported_chat_image%'
  ) as chat_photos_fixed,
  exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'profile-photos: view own or visible'
  ) and not exists (
    select 1 from pg_policies
    where policyname in (
      'profile-photos: view own or approved',
      'Users can view own photos and approved photos of others'
    )
  ) as profile_photos_fixed;
