-- =====================================================================
-- Dating App · AI 주선자 3단계 · AI 사용 안내문 새 버전
-- ⚠️ 새 앱이 www.banhaljido.com 에 배포된 "뒤에" 실행하세요.
-- 이유: 이제 하루 한 명 소개를 고를 때도 공개를 켠 답변을 AI 로 보냅니다.
-- 효과: 전에 AI 사용에 동의한 회원도 새 안내를 보고 다시 동의합니다. 실행하기 전이나 다시 동의하기 전에는
--       소개를 AI 없이 조건과 기본 문구로만 만듭니다.
-- supabase_matchmaker_2_notice.sql 을 아직 실행하지 않았다면 이 파일만 실행하면 됩니다.
-- =====================================================================
update app_settings
set value = value || '{"notice_version": "3"}', updated_at = now()
where key = 'matchmaker' and (value ->> 'notice_version')::int < 3;
