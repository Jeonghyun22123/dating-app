-- =====================================================================
-- Dating App · AI 주선자 4단계 · AI 사용 안내문 새 버전
-- ⚠️ 새 앱이 www.banhaljido.com 에 배포되고 supabase_matchmaker_4.sql 을 실행한 "뒤에" 실행하세요.
-- 이유: 이제 "나는 이런 사람이에요", "이런 사람을 원해요"에 쓴 글도 AI 로 보냅니다.
-- 효과: 내 주선자에 두 칸이 나타나고, 전에 AI 사용에 동의한 회원도 새 안내를 보고 다시 동의합니다.
--       다시 동의하기 전에는 그 회원의 소개를 AI 없이 조건과 기본 문구로만 만듭니다.
-- =====================================================================
update app_settings
set value = value || '{"notice_version": "4"}', updated_at = now()
where key = 'matchmaker' and (value ->> 'notice_version')::int < 4;
