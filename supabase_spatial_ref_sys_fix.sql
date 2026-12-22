-- =====================================================================
-- 결이 · Supabase 보안 경고 "rls_disabled_in_public (public.spatial_ref_sys)" 정리
-- 사용법: Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 한 번 실행하세요. 여러 번 실행해도 안전합니다.
--
-- spatial_ref_sys 는 위치 기능(PostGIS)이 스스로 만드는 "좌표계 목록" 표입니다. 회원 정보는 없습니다.
-- 하지만 막혀 있지 않으면 누구나 이 표를 지울 수 있고, 그러면 거리 계산이 고장 날 수 있습니다.
-- 이 표의 주인은 Supabase 시스템 계정이라 일부 명령은 권한 오류가 날 수 있어서,
-- 되는 방법을 차례로 시도합니다. 하나만 성공해도 앱 사용자의 쓰기는 막힙니다.
-- 읽기는 위치 계산에 필요할 수 있어서 그대로 둡니다. 앱 화면에는 아무 변화가 없습니다.
-- =====================================================================

-- 1) 앱 사용자(anon, authenticated)의 쓰기 권한 빼기
do $$
begin
  execute 'revoke insert, update, delete, truncate on public.spatial_ref_sys from anon, authenticated';
exception
  when insufficient_privilege or undefined_table then null;
end;
$$;

-- 2) 읽기 전용 보안 규칙(RLS) 켜기 — 성공하면 Security Advisor 경고도 사라집니다
do $$
begin
  execute 'alter table public.spatial_ref_sys enable row level security';
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'spatial_ref_sys'
  ) then
    execute 'create policy "Anyone can read coordinate systems" on public.spatial_ref_sys for select using (true)';
  end if;
exception
  when insufficient_privilege or undefined_table then null;
end;
$$;

-- 3) 위 1)·2) 가 시스템 권한 때문에 안 됐을 때를 위한 대비: 앱 사용자의 쓰기를 막는 트리거
create or replace function public.block_spatial_ref_sys_writes()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception '좌표계 표는 수정할 수 없습니다.' using errcode = '42501';
  end if;
  return null;
end;
$$;
revoke all on function public.block_spatial_ref_sys_writes() from public, anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.spatial_ref_sys'::regclass and tgname = 'spatial_ref_sys_block_writes'
  ) then
    execute 'create trigger spatial_ref_sys_block_writes
      before insert or update or delete or truncate on public.spatial_ref_sys
      for each statement execute function public.block_spatial_ref_sys_writes()';
  end if;
exception
  when insufficient_privilege or undefined_table then null;
end;
$$;

-- 4) 결과 확인 (한 줄이 나옵니다)
--    rls_on 이 true            → 완전히 해결. 경고도 곧 사라집니다.
--    write_blocked 가 true     → 앱 사용자가 이 표를 고칠 수 없으니 안전. 경고는 남을 수 있지만 무시해도 됩니다.
--    둘 다 false              → 막지 못했습니다. 이 결과를 알려 주세요.
select
  c.relrowsecurity as rls_on,
  (
    c.relrowsecurity
    or exists (select 1 from pg_trigger t where t.tgrelid = c.oid and t.tgname = 'spatial_ref_sys_block_writes')
    or not (
      has_table_privilege('anon', c.oid, 'insert,update,delete,truncate')
      or has_table_privilege('authenticated', c.oid, 'insert,update,delete,truncate')
    )
  ) as write_blocked
from pg_class c
where c.oid = 'public.spatial_ref_sys'::regclass;
