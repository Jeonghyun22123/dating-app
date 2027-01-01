# 반할지도

신뢰 기반 취미·동네 매칭 & 실시간 채팅 앱. 전체 기획은 [CLAUDE.md](./CLAUDE.md), 진행 상황과 다음 단계는 [ROADMAP.md](./ROADMAP.md) 참고.

- **앱**: Expo (Expo Router) + TypeScript + NativeWind — Web(PWA) / iOS / Android 단일 코드베이스
- **상태**: Zustand + TanStack Query
- **백엔드**: Supabase (Auth, Postgres + PostGIS + pgvector, Realtime, Storage)
- **분석**: PostHog
- **웹 주소**: https://banhaljido.com (`main` 자동 배포. Vercel 에서 `www.banhaljido.com` 이 기본이고 `banhaljido.com` 은 그쪽으로 이동. 예전 주소: `fideraapp.vercel.app`, `gyeoriapp.vercel.app`)

## 현재 상태 (2026-12-27)

- 완료: 가입·온보딩, 추천·매칭·실시간 채팅, 신고·차단, 관리자 페이지, 만남 조건·신뢰 점수, 시그널, 하트·스포트라이트, 구글 간편가입, 웹 배포, 디자인 점검 1~3순위
- 상표: "반할지도" 출원 완료 (2026-12-30, 심사 대기)
- 다음: 사업자 등록 → Phase 8 결제
- 아직 없음: 실제 결제, 휴대폰 본인인증, 푸시 알림, 앱스토어 출시

자세한 내용과 남은 일은 [ROADMAP.md](./ROADMAP.md) 에 있습니다.

## 시작하기

```bash
npm install
```

```bash
cp .env.example .env.local
```

`.env.local` 에 Supabase URL / anon 키(와 선택적으로 PostHog 키)를 채운 뒤:

```bash
npm run web
```

`npm run ios`, `npm run android` 로 네이티브 실행, `npm run build:web` 으로 웹 정적 빌드(`dist/`), `npm run typecheck` 로 타입 검사.

## 데이터베이스

**전체 SQL 실행 순서는 [ROADMAP.md 의 "Supabase SQL 실행 순서"](./ROADMAP.md#supabase-sql-실행-순서) 표를 따르세요.** 아래는 단계별 설명입니다.

Supabase 대시보드 > SQL Editor 에 [`supabase_migration.sql`](./supabase_migration.sql) 전체를 붙여넣고 한 번 실행합니다.
기획서 스키마에서 보완한 내용은 파일 상단 주석에 정리되어 있습니다.

### Phase 2 (온보딩 · 사진 · 셀카 인증)

1. SQL Editor 에 [`supabase_phase2.sql`](./supabase_phase2.sql) 전체를 붙여넣고 실행 (Storage 버킷 2개 포함)
2. Edge Function 2개 배포 (프로젝트 ref 는 대시보드 주소 `supabase.com/dashboard/project/<ref>` 에서 확인)

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <ref>
```

```bash
npx supabase functions deploy moderate-photo update-profile-embedding
```

3. (선택) API 키 등록 — 없으면 사진 검수는 테스트 모드로 통과, 임베딩은 건너뜁니다. 항목은 [`supabase/functions/.env.example`](./supabase/functions/.env.example) 참고.

```bash
npx supabase secrets set SIGHTENGINE_API_USER=... SIGHTENGINE_API_SECRET=... OPENAI_API_KEY=...
```

### Phase 3 (추천 · 매칭 · 채팅)

1. SQL Editor 에 [`supabase_phase3.sql`](./supabase_phase3.sql) 전체를 붙여넣고 실행
2. (개발용) 혼자 테스트하려면 [`supabase_seed_test_users.sql`](./supabase_seed_test_users.sql) 로 가짜 프로필 8명 생성.
   내 위치 근처에 만들어지며, 그중 4명은 나에게 이미 관심을 보낸 상태라 바로 매칭을 확인할 수 있습니다.
   지울 때는 파일 맨 아래 "정리" 쿼리를 실행하세요.
3. (선택) 가짜 프로필에 사진 넣기. service_role 키는 대시보드 Project Settings > API 에 있으며, 파일에 저장하지 말고 명령어 앞에만 붙여 쓰세요.

```bash
SUPABASE_SERVICE_ROLE_KEY=여기에_키 node scripts/seed-photos.mjs
```

   직접 고른 사진을 쓰려면 `seed-photos/1.jpg` ~ `8.jpg` (여러 장은 `1-1.jpg`, `1-2.jpg`) 로 넣고 실행합니다.
4. (선택) 가짜 프로필을 모두 넘겨서 둘러보기가 비었다면 [`supabase_seed_reset.sql`](./supabase_seed_reset.sql) 을 실행해 처음 상태로 되돌립니다 (사진은 유지).

### Phase 4 (관리자 페이지)

1. SQL Editor 에 [`supabase_phase4.sql`](./supabase_phase4.sql) 전체를 붙여넣고 실행
2. Edge Function 추가 배포

```bash
npx supabase functions deploy admin-review-selfie --use-api
```

3. 내 계정을 관리자로 지정 (SQL Editor 에서 이메일을 바꿔 실행)

```sql
update profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

4. 앱에서 새로고침 → 내 프로필 탭의 "관리자 페이지" 버튼 또는 주소 `/admin`

### Phase 5 (만남 조건 · 신뢰 점수 · 셀카 검증 방식)

SQL Editor 에 [`supabase_phase5.sql`](./supabase_phase5.sql) 전체를 붙여넣고 실행합니다. **필수**입니다 —
실행하지 않으면 앱이 "DB 업데이트가 필요해요" 화면을 보여줍니다. Edge Function 재배포는 필요 없습니다.

### Phase 6 (약관 동의 · 계정 관리 · 웹 배포 준비)

1. SQL Editor 에 [`supabase_phase6.sql`](./supabase_phase6.sql) 실행 (**필수**, 앞의 SQL 을 모두 실행한 뒤)
2. Edge Function 추가 배포

```bash
npx supabase functions deploy delete-account --use-api
```

3. 약관 초안(`src/features/consent/documents.ts`)의 `[상호명]` 등 대괄호 항목을 채우고, 게시 전 법률 검토를 받으세요.

## 아이폰에 앱으로 설치 (맥 + Xcode, 무료 Apple 계정)

1. `npx expo prebuild --platform ios` 로 `ios` 폴더 생성 (커밋하지 않음)
2. `open ios/app.xcworkspace` → **app** → **Signing & Capabilities** → Team 에 본인 Apple 계정 선택
3. 아이폰을 케이블로 연결하고 `npx expo run:ios --device --configuration Release`

무료 계정으로 설치한 앱은 7일 뒤 열리지 않으므로 3번을 다시 실행합니다. 코드를 바꿨을 때도 3번을 다시 실행하고,
`app.json` 이나 네이티브 패키지가 바뀌었다면 1번부터 다시 합니다. 앱 고유 이름은 `com.fidera.app` 입니다 (이름의 상표 확인이 끝나면 새 이름으로 바꿉니다).

## 웹 배포 (Vercel)

1. https://vercel.com 에 GitHub 계정으로 가입 → **Add New → Project** → 이 저장소 선택
2. 설정은 `vercel.json` 에 들어 있어 그대로 두고, **Environment Variables** 에 추가:
   - `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (`.env.local` 과 같은 값)
   - `EXPO_PUBLIC_SITE_URL` = 배포 주소 (첫 배포 후 받은 주소, 지금은 `https://banhaljido.com`) → 넣은 뒤 **Redeploy**
   - (선택) `EXPO_PUBLIC_POSTHOG_KEY`
3. Supabase > **Authentication > URL Configuration**
   - Site URL: 배포 주소
   - Redirect URLs: `배포주소/**` 와 개발용 `http://localhost:8081/**`
   - 아이폰 앱을 설치하는 맥의 `.env.local` 에도 같은 `EXPO_PUBLIC_SITE_URL` 을 넣습니다
4. 휴대폰에서 배포 주소를 열고 **홈 화면에 추가**하면 앱처럼 실행됩니다 (PWA).

`main` 에 올라간 코드는 Vercel 이 자동으로 다시 배포합니다.

## 인증 메일 디자인

가입 인증과 비밀번호 재설정 메일의 본문은 `supabase/templates/` 에 있습니다. 파일을 고쳐도 자동으로 반영되지 않으므로
Supabase > **Authentication > Emails** 에 붙여넣고 저장합니다.

| 템플릿 | 파일 | 제목 |
| --- | --- | --- |
| Confirm signup | `supabase/templates/confirmation.html` | `[반할지도] 이메일을 인증해 주세요` |
| Reset password | `supabase/templates/recovery.html` | `[반할지도] 새 비밀번호를 정해 주세요` |

- `{{ .Token }}` 은 Supabase 가 숫자 6자리로 바꾸는 자리이므로 지우지 마세요. 앱에 이 숫자를 입력해 인증합니다 (`src/features/account/email-code-screen.tsx`).
- Supabase > Authentication > Providers > **Email** 에서 **Email OTP Length 6**, **Email OTP Expiration 1800**(30분)으로 맞춥니다.
- `{{ .ConfirmationURL }}`(링크)은 넣지 않습니다. 앱에서 가입하던 사람이 웹으로 넘어가고, 메일 서비스가 링크를 미리 열면 숫자가 만료됩니다.
- 그림은 `public/email/` 에 있고 배포된 웹 주소에서 불러옵니다 (파일 이름을 바꾸거나 지우면 이미 보낸 메일의 그림도 깨집니다).
- 로고는 그림입니다. 네이버 메일 다크 모드가 배경색을 지워도 보이게 하기 위해서입니다.
- 메일은 Resend(무료: 하루 100통)로 `noreply@banhaljido.com` 에서 보냅니다. 무료 요금제의 새 Supabase 프로젝트는 SMTP 를 연결해야 템플릿을 고칠 수 있습니다.

### Phase 7 (하트 · 스포트라이트 · 하루 횟수 제한 · 받은 관심)

SQL Editor 에 [`supabase_phase7.sql`](./supabase_phase7.sql) 실행 (**필수**). 결제 전이라 하트와 프리미엄은
관리자 페이지 > 회원에서 테스트용으로 지급하고, 횟수·가격은 관리자 페이지 > 설정에서 바꿉니다.

### 사진 변경 심사 · 대표사진

SQL Editor 에 [`supabase_photo_review.sql`](./supabase_photo_review.sql) 실행 (**필수**) 후 Edge Function 두 개를 다시 배포합니다.

```bash
supabase functions deploy moderate-photo
supabase functions deploy admin-review-selfie
```

가입을 마친 회원이 새로 올린 사진은 "사진 변경 요청"(셀카 촬영 포함)을 거쳐 검토 후 공개됩니다.
심사 방식은 관리자 페이지의 "신규회원 심사" / "사진수정 심사" 탭 오른쪽 위 스위치에서 바꿉니다.

### 성향 기반 추천 · 행동 분석

- 성향 기반 추천: Supabase Edge Function 시크릿에 `OPENAI_API_KEY` 등록 → `update-profile-embedding` 함수 배포 →
  관리자 페이지 > 설정 > "분석 안 된 회원 채우기". 이후 새 회원·프로필 수정은 자동으로 분석됩니다.
- 행동 분석: `.env.local` 과 Vercel 환경변수에 `EXPO_PUBLIC_POSTHOG_KEY`(와 EU 리전이면 `EXPO_PUBLIC_POSTHOG_HOST`) 추가.
- 보안 점검: [`supabase_security_fix.sql`](./supabase_security_fix.sql) 실행 (Security Advisor 오류 2건 정리).

### 시그널 (메시지와 함께 보내는 대화 신청)

SQL Editor 에 [`supabase_signal.sql`](./supabase_signal.sql) 전체를 붙여넣고 실행합니다. **필수**입니다 (Phase 5 SQL 다음에 실행).
받는 쪽을 혼자 테스트하려면 `supabase_seed_test_users.sql` 안의 "시그널 받아보기" 쿼리를 주석 해제해 실행하세요.

### 설정 화면 (알림 · 화면 테마)

SQL Editor 에 [`supabase_settings.sql`](./supabase_settings.sql) 을 실행하면 알림 수신 설정이 저장됩니다.
실행하지 않아도 앱과 화면 테마는 동작하고, 설정 화면의 알림 영역에만 안내가 표시됩니다.

### 그 밖의 SQL

| 파일 | 내용 | 실행 후 할 일 |
|---|---|---|
| [`supabase_member_profile.sql`](./supabase_member_profile.sql) | 상대 프로필 보기 (**필수**) | — |
| [`supabase_regions.sql`](./supabase_regions.sql) | 동네 선택 + 현재 위치 인증 | 관리자 > 설정 > "동네 데이터 불러오기" |
| [`supabase_mbti.sql`](./supabase_mbti.sql) | MBTI (**필수**) | — |
| [`supabase_chat_images.sql`](./supabase_chat_images.sql) | 채팅 사진 보내기 | `send-chat-image`, `delete-account` 함수 배포 |
| [`supabase_spatial_ref_sys_fix.sql`](./supabase_spatial_ref_sys_fix.sql) | 좌표계 표 쓰기 차단 | — |
| [`supabase_message_rate_limit.sql`](./supabase_message_rate_limit.sql) | 메시지 도배 방지 (30초에 30개) | — |
| [`supabase_photo_privacy.sql`](./supabase_photo_privacy.sql) | 사진 열람 범위 좁히기 | — |

### AI 주선자 1단계 (가입 인터뷰)

아래 순서를 지켜 주세요. 1~3번은 새 앱을 배포하기 전에 해도 지금 앱에 영향이 없습니다.

1. SQL Editor 에 [`supabase_matchmaker_1.sql`](./supabase_matchmaker_1.sql) 전체를 붙여넣고 실행
2. 함수 배포

```bash
npx supabase functions deploy matchmaker-write update-profile-embedding --use-api
```

3. (선택) Anthropic API 키 등록. 없으면 AI 없이 고른 보기로 기본 문장을 만듭니다. 키는 채팅이나 코드에 남기지 마세요.
   Supabase 대시보드 **Edge Functions > Secrets** 에서 이름 `ANTHROPIC_API_KEY` 로 직접 넣으면 명령 기록에도 남지 않습니다.
4. 새 앱을 배포한 **뒤에** [`supabase_matchmaker_1_terms.sql`](./supabase_matchmaker_1_terms.sql) 실행 → 모든 회원이 바뀐 개인정보 안내에 다시 동의

- 하루 AI 사용 한도(회원 5번, 전체 300번)와 AI 안내문 버전은 `app_settings` 의 `matchmaker` 값에서 바꿉니다.
- 모델은 시크릿 `MATCHMAKER_MODEL` 로 바꿉니다 (비워두면 `claude-haiku-5-5`).

### AI 주선자 2단계 (오늘의 질문 · 내 주선자)

1. SQL Editor 에 [`supabase_matchmaker_2.sql`](./supabase_matchmaker_2.sql) 전체를 붙여넣고 실행 (1단계 SQL 이 먼저 실행되어 있어야 합니다)
2. 함수 다시 배포

```bash
npx supabase functions deploy matchmaker-write --use-api
```

3. 새 앱을 배포한 **뒤에** [`supabase_matchmaker_2_notice.sql`](./supabase_matchmaker_2_notice.sql) 실행 → 전에 AI 사용에 동의한 회원도 새 안내를 보고 다시 동의

- SQL 을 실행하기 전에는 홈의 질문과 프로필의 '내 주선자' 메뉴가 보이지 않습니다.
- 질문은 `interview_questions` 표에서 `kind = 'daily'` 인 줄입니다. 그만 묻고 싶은 질문은 `is_active` 를 `false` 로 바꿉니다 (지우면 회원의 답변도 지워집니다).

### AI 주선자 3단계 (하루 한 명 소개)

1. SQL Editor 에 [`supabase_matchmaker_3.sql`](./supabase_matchmaker_3.sql) 전체를 붙여넣고 실행 (2단계 SQL 이 먼저 실행되어 있어야 합니다)
2. 함수 배포

```bash
npx supabase functions deploy matchmaker-introduce --use-api
```

3. 새 앱을 배포한 **뒤에** [`supabase_matchmaker_3_notice.sql`](./supabase_matchmaker_3_notice.sql) 실행. 2단계 안내문 SQL 을 아직 실행하지 않았다면 이것만 실행하면 됩니다.

- 소개는 관리자 화면 **소개** 탭의 "오늘의 소개 만들기"를 누르면 만들어집니다 (자동 소개는 5단계). "내가 승인한 소개만 보내기"가 켜져 있으면 승인한 소개만 나갑니다.
- 수락·거절은 `introduction_decisions` 에 있고 앱에서는 읽을 수 없습니다. Supabase 대시보드에서 직접 열면 운영자는 볼 수 있으니 필요할 때만 보세요.
- `supabase_mbti.sql` 이나 `supabase_photo_privacy.sql` 을 다시 실행했다면 이 파일도 다시 실행하세요.

### AI 주선자 4단계 (주선자에게만 하는 말)

1. SQL Editor 에 [`supabase_matchmaker_4.sql`](./supabase_matchmaker_4.sql) 전체를 붙여넣고 실행
2. 함수 두 개 다시 배포

```bash
npx supabase functions deploy matchmaker-write matchmaker-introduce --use-api
```

3. 새 앱을 배포한 **뒤에** [`supabase_matchmaker_4_notice.sql`](./supabase_matchmaker_4_notice.sql) 실행. 이때부터 내 주선자에 두 칸이 보입니다.

- 글과 AI 가 뽑은 내용은 `matchmaker_notes` 에 있고 본인만 앱에서 읽습니다. 소개 카드를 쓰는 AI 에는 넘기지 않습니다.
- 담배와 술은 서로 걸리면 소개하지 않고, 나머지는 순서를 정할 때만 씁니다.
- `supabase_matchmaker_3.sql` 을 다시 실행했다면 이 파일도 다시 실행하세요.

### AI 주선자 5단계 (매일 저녁 8시 자동 소개)

1. SQL Editor 에 [`supabase_matchmaker_5.sql`](./supabase_matchmaker_5.sql) 전체를 붙여넣고 실행 (`pg_cron`, `pg_net` 확장도 함께 켜집니다)
2. 함수 다시 배포

```bash
npx supabase functions deploy matchmaker-introduce --use-api
```

3. 새 앱의 관리자 > **소개**에서 "매일 저녁 8시에 자동으로 소개하기"를 켭니다. 켜기 전에는 아무것도 자동으로 나가지 않습니다.

- 저녁 8시부터 1분마다 남은 회원을 이어서 소개하고, 다 끝나면 그날은 멈춥니다. 늦어도 9시에는 멈춥니다.
- 받은 소개에 아직 답하지 않은 회원은 답하거나 3일이 지날 때까지 새 소개를 받지 않습니다.
- 결과는 관리자 화면과 `introduction_runs` 표에 있습니다. 예약 자체의 오류는 Supabase 대시보드 > Integrations > Cron 에서 봅니다.
- `supabase_matchmaker_3.sql` 을 다시 실행했다면 4번과 이 파일도 다시 실행하세요.

### AI 주선자 6단계 (매칭 이유 기록, 상대가 찾던 점)

1. SQL Editor 에 [`supabase_matchmaker_6.sql`](./supabase_matchmaker_6.sql) 전체를 붙여넣고 실행
2. 함수 다시 배포 (SQL 을 먼저 실행하지 않으면 소개가 만들어지지 않습니다)

```bash
npx supabase functions deploy matchmaker-introduce --use-api
```

3. 새 앱을 배포한 **뒤에** [`supabase_matchmaker_6_notice.sql`](./supabase_matchmaker_6_notice.sql) 실행. 회원이 다시 동의한 뒤부터 비공개 글에서 나온 이유도 기록합니다.

- 이유는 `introductions.basis` 에 있습니다. 회원은 자기가 쓴 것 중 상대가 찾던 점(연봉 제외)만, 관리자는 관리자 > 소개에서 전부 봅니다. 30일이 지난 것은 새 소개를 만들 때 지웁니다.
- 점수는 이제 `note_fit_items` 에서 바꿉니다.
- `supabase_matchmaker_3.sql`, `4`, `5` 를 다시 실행했다면 이 파일도 다시 실행하세요.

## 구조

```
src/
  app/            sign-in, sign-up, onboarding, admin, (app)/(tabs)/{index,matches,profile}, (app)/chat/[matchId], (app)/user/[id],
                  (app)/{likes,signals,wallet,settings,edit-profile,edit-photos,selfie ...}
                  _layout.tsx 가 로그인·온보딩 상태로 접근 제어
  components/ui/  공통 부품: Screen(화면 틀), TopBar, Card, SelectCard, Dialog, Button, TextField, Chip, SectionTitle, Skeleton ...
                  글자는 react-native 대신 components/ui/text 의 Text 를 씁니다 (아이폰 한글 줄바꿈)
  features/
    identity/     성인 검증 로직(adult-verification.ts), 본인확인 수단 경계(identity-provider.ts)
    onboarding/   온보딩 화면 (기본 정보 질문 7개 → 동네 → AI 안내·인터뷰·소개 → 사진 → 셀카 → 완료, 위쪽은 지도 길)
    matchmaker/   AI 주선자: 인터뷰 상태·답변·소개 초안(api.ts), AI 사용 안내문(ai-notice.tsx),
                  오늘의 질문(today-bar.tsx), 소개에 문장 더하기(suggest-sentence.tsx), 하루 한 명 소개(introductions.ts)
    profile/      프로필 조회·저장·위치·임베딩 요청
    photos/       사진 선택·압축·업로드·검수 요청, 셀카 제출
    discover/     추천 목록, 관심 표현/넘기기
    chat/         매칭 목록, 메시지, 실시간 구독
    safety/       신고·차단·매칭 해제 시트
    admin/        관리자 페이지 (통계, 신규회원·사진수정 심사, 신고, 회원)
    settings/     알림 수신 설정 저장
    preferences/  만남 조건 (성별 · 나이 · 거리) 입력과 저장
    trust/        내 신뢰 점수 카드
    signals/      시그널 보내기 · 받은 시그널
    consent/      약관 동의 화면과 약관 초안
    account/      비밀번호 변경 화면
    sessions/     접속·체류 시간 기록
    wallet/       하트 지갑 · 하루 횟수 · 스포트라이트
    likes/        받은 관심
    location/     동네 선택 · 현재 위치 인증
    social/       간편가입 (구글, 카카오)
    splash/       시작 표지 · 탭 데이터 미리 받기
    brand/        로고 선 데이터
  theme/          화면 테마(낮의 카페/밤의 카페/블랙 & 코랄) 정의와 적용. 색은 고정 값 대신 테마 이름으로 씁니다
  lib/            env, supabase, auth, analytics(PostHog), query-client
  providers/      app-providers.tsx
  stores/         auth-store, onboarding-store (Zustand)
supabase/functions/
  moderate-photo/             Sightengine 사진·셀카 검수
  update-profile-embedding/   OpenAI 임베딩 → profiles.embedding
  admin-review-selfie/        셀카 승인·반려 + 셀카 파일 영구 삭제
  delete-account/             회원 탈퇴 (파일 + 계정 삭제)
  send-chat-image/            채팅 사진을 메시지로 등록
supabase_migration.sql        Phase 1 스키마
supabase_phase2.sql           Phase 2 스키마 + Storage
supabase_phase3.sql           Phase 3 추천·매칭·채팅 함수
supabase_phase4.sql           Phase 4 관리자 함수 + 작업 기록
supabase_phase5.sql           Phase 5 만남 조건 · 신뢰 점수 · 관리자 설정
supabase_signal.sql           시그널 (횟수, 보내기, 받은 시그널, 수락 · 거절)
supabase_phase6.sql           Phase 6 약관 동의 · 탈퇴 대비 · 접속 기록
supabase_phase7.sql           Phase 7 하트 · 하루 횟수 제한 · 스포트라이트 · 받은 관심
supabase_photo_review.sql     사진 변경 심사 · 대표사진 · 심사 방식
supabase_security_fix.sql     보안 점검 오류 정리 (쓰지 않는 뷰 삭제, 좌표계 표 읽기 전용)
supabase_member_profile.sql   상대 프로필 보기 (매칭 상대 · 시그널 보낸 사람)
supabase_regions.sql          동네 선택 + 현재 위치 인증 (행정동 경계)
supabase_mbti.sql             MBTI (프로필 · 둘러보기 카드)
supabase_chat_images.sql      채팅 사진 보내기 (비공개 저장소, 접근 규칙)
supabase_settings.sql         알림 수신 설정
supabase_spatial_ref_sys_fix.sql  좌표계 표 쓰기 차단
supabase_message_rate_limit.sql   메시지 도배 방지
supabase_photo_privacy.sql    사진 열람 범위 좁히기
supabase_matchmaker_1.sql     AI 주선자 1단계 (AI 동의 · 인터뷰 답변 · 소개 초안 · 횟수 제한)
supabase_matchmaker_2.sql     AI 주선자 2단계 (오늘의 질문 · 답변 모아 보기와 삭제)
supabase_matchmaker_3.sql     AI 주선자 3단계 (하루 한 명 소개 · 수락과 거절 · 관리자 검토)
supabase_matchmaker_4.sql     AI 주선자 4단계 (주선자에게만 하는 말 · 바라는 점을 반영한 소개)
supabase_matchmaker_5.sql     AI 주선자 5단계 (매일 저녁 8시 자동 소개)
supabase_matchmaker_6.sql     AI 주선자 6단계 (매칭 이유 기록 · 상대가 찾던 점)
supabase_matchmaker_1_terms.sql  개인정보 안내 새 버전 (앱 배포 뒤에 실행)
supabase_seed_test_users.sql  개발용 가짜 프로필
supabase_seed_reset.sql       개발용: 가짜 프로필 테스트 기록 초기화
supabase_seed_members.sql     개발용: 소개 시험용 가짜 회원 25명 (예상 결과는 파일 위쪽)
scripts/seed-photos.mjs       개발용: 가짜 프로필에 사진 넣기
```

## 새 패키지 추가 시

Expo 모듈은 SDK 버전에 맞춰 설치되도록 `npx expo install <패키지>` 를 사용하세요.
패키지를 추가하거나 업데이트한 뒤에는 설정 > "오픈소스 라이선스" 목록을 다시 만듭니다.

```bash
node scripts/build-licenses.mjs
```

글꼴을 새로 쓰면 라이선스 원문을 `scripts/extra-licenses/<이름>.txt` 로 넣고 위 명령을 실행하세요.
아이콘은 `import Ionicons from '@expo/vector-icons/Ionicons'` 로 불러옵니다
(`from '@expo/vector-icons'` 로 쓰면 안 쓰는 아이콘 글꼴 18종, 약 4MB가 앱에 들어갑니다).
