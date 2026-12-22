-- =====================================================================
-- 결이 · 글자 메시지 도배 방지 (보내는 속도 제한)
-- 선행 조건: supabase_chat_images.sql 까지 실행 완료
-- 사용법: Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 한 번 실행하세요. 여러 번 실행해도 안전합니다.
--
-- 사진은 서버 함수가 1분에 10장으로 막고 있지만, 글자 메시지는 제한이 없어서
-- 앱을 거치지 않고 직접 요청하면 순식간에 수백 개를 보낼 수 있었습니다.
-- 한 사람이 30초 안에 보낼 수 있는 메시지를 30개로 제한합니다 (모든 대화를 합친 수).
-- 평범한 대화에서는 닿을 일이 없는 수치입니다. 넘으면 앱에 "너무 빨리 보내고 있어요" 안내가 나옵니다.
-- 서버 함수(사진 보내기)와 시그널 수락처럼 서버가 대신 넣는 메시지는 세지 않습니다.
-- =====================================================================

-- 보낸 사람별 최근 메시지를 빨리 세기 위한 색인
create index if not exists messages_sender_created_idx on messages (sender_id, created_at desc);

create or replace function public.limit_message_rate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent int;
begin
  -- 로그인한 회원이 직접 넣는 메시지만 셉니다 (서버 함수·관리자 작업은 auth.uid() 가 없거나 다릅니다).
  if auth.uid() is null or new.sender_id <> auth.uid() then
    return new;
  end if;

  select count(*) into recent
  from messages
  where sender_id = new.sender_id
    and created_at > now() - interval '30 seconds';

  if recent >= 30 then
    raise exception 'too_many_messages' using errcode = 'P0001', hint = '잠시 후 다시 보내 주세요.';
  end if;
  return new;
end;
$$;

revoke all on function public.limit_message_rate() from public, anon, authenticated;

drop trigger if exists messages_rate_limit on messages;
create trigger messages_rate_limit
  before insert on messages
  for each row execute function public.limit_message_rate();
