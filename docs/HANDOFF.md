# CSW / Hamalog — 담당자 인수인계서

작성: 2026-12-27 (Slack 하마대장 → Claude 앱으로 담당 전환)
마지막 작업일: 2026-12-07 (그 뒤 20일 동안 커밋 없음, 작업 트리 깨끗함, origin/main과 같음)

> 새 담당자는 **이 문서 → AGENTS.md → docs/STATUS.md '현재 상태' 맨 위 몇 줄 → 맡은 주제 문서** 순서로 읽으면 된다.
> 이 문서는 "지금 어디까지 왔고 무엇이 남았나"의 요약이다. 세부 근거와 결정 이력은 각 주제 문서에 있다(아래 6장 지도).

---

## 1. 한 줄 요약
일상의 아주 작은 성취를 한 줄로 적으면 하마 캐릭터 '하몽'이 그 일에 맞는 동작으로 축하해 주고, 씨앗을 모아 방·텃밭·마당을 꾸미는 한국어 iOS/Android 앱. **앱 기능은 출시 직전 수준까지 만들어졌고, 남은 것은 대부분 계정·결제·심사 같은 출시 절차다.**

- 앱 이름: **Hamalog (하마로그)**, 스토어 이름 `Hamalog: 기록하마` · 캐릭터 이름 **하몽 (HAMONG)**
- 운영자: 개인사업자 **Irum** (상호, 2026-11-16 사업자등록, 일반과세, 업종 722000) · 문의 contact@irumhq.com · 회사 사이트 https://irumhq.com
- 대표(의사결정자) = 사용자 Hippoprin. 모든 제품 결정은 대표가 내린다. 담당자는 선택지 + 추천을 내고 결정을 기다린다.

## 2. 제품의 원칙 (모든 제안을 이걸로 먼저 거른다)
1. **성취 크기 차등 없음** — "침대 정리"와 "승진"이 같은 보상(기록 1개 = 씨앗 3개).
2. **잃는 장치 없음** — 스트릭, 펫 아픔·떠남, 시듦, 미접속 벌칙, 놓치면 영영 못 얻는 한정품 금지. 식물은 시들지 않고 "졸고 있음"(탭하면 깸).
3. **경쟁 없음** — 순위·친구 비교·"지난주보다 적어요" 같은 과거의 나와 비교도 금지.
- 문구: 카운트다운("N개 남음"), 부재 언급("N일 만이야"), 죄책감, 명령형 금지.
- 하몽 말투: 반말·짧은 문장, **말줄임표 금지**, 물결·이모지 OK, 칭찬은 아끼지 않음 (docs/CHARACTER.md '하몽 성격·말투').
- 씨앗은 기록으로만 얻는다. 돈으로 팔지 않는다.
- 기록 원문은 절대 요약·압축으로 대체하지 않는다(요약은 덧붙이기만).

## 3. 지금 앱에 있는 기능 (구현 완료)
코드: `mobile/` (Expo SDK 58 + expo-router + TypeScript) · 서버: Supabase 프로젝트 `csw`

**첫 실행 (60초 안에 첫 축하가 목표)**
인사(시작하기 = 보이지 않는 익명 계정) → 단짝 이름 짓기(기본 '하몽') → 동의(14세 이상·약관·개인정보 + "기록은 OpenAI(미국)로 분류" 한 줄) → 첫 기록 → 축하 → **가입 시트(필수, "나중에" 없음)** — Apple·카카오·네이버·구글·이메일 코드 + 버튼 아래 무료 날짜·가격 → 방 도착 선물 말풍선(씨앗 6개) → 알림 권한 시트. 7일 안에 가입 안 한 익명 계정은 자동 삭제.

**핵심 루프**
- 홈 = '하마 무대': 흐린 방 위에 하몽을 크게, 입력은 알약 한 줄(누르면 키보드 위로), 오늘의 쪽지 한 줄 → 시트. '방' 버튼으로 흐림 걷힌 방 보기.
- 기록: 한 줄 100자, 오늘/어제, 추천 칩, 개수 무제한(서버 남용 방지 하루 50).
- 분류 9종: 정리·몸·공부·업무·잘 먹기(물 drink·요리 cook 세부)·나 돌보기·사람·그 밖의 승리 + **'버틴 하루'(endure)** = 힘든 마음을 털어놓은 기록. 키워드 즉시 → 서버 LLM(`classify`, OpenAI `gpt-6-luna`) 보정, 5초 안에 답 없으면 키워드 결과로 저장. "바꾸기"로 사용자가 수정.
- 축하: 분류별 3D 하마 동작(미리 렌더한 움직이는 WebP) + 한마디 + 씨앗 +3(하루 5개 기록까지 = 최대 15씨앗, 상한 첫 도달 때 1회 안내).
- 안전: 자해 표현(기기 키워드 OR LLM) → 축하 대신 곁에 조용히 앉기, '버틴 하루'로 저장, 씨앗 동일. 남을 해치는 표현(`harm_others`)도 조용히. **감지 시 상담 번호는 띄우지 않음(대표 결정)** — 번호는 설정 › 도움받을 수 있는 곳에만(109, 1577-0199, 1388, 112/119).
- 단짝 탭 반응: 방귀 뿡 → 방방(`tap_fart_hop`).
- 동작 요청 버튼(S25): '그 밖의 승리' 축하 뒤 "단짝이 이 동작을 했으면 좋겠어" → 짧은 낱말만 저장(`motion_requests`).

**공간 (좌우로 넘기기: 텃밭 ← 방 → 마당)**
- 방: 끌어서 둘러보기(2160폭), 소품 18개(9~30씨앗, 합계 264, 정해진 자리 + 같은 자리 바꿔 끼우기), 유리장(닫힌 병 최근 12개), 수확 바구니·창턱 장식(바구니에 있는 동안만 보임).
- 텃밭: 3칸, 작물 4종(튤립·해바라기 = 선물, 딸기·고구마 = 먹이기), 심기 3씨앗, 첫 고구마 무료. "작심삼일" = 기록한 날 3일마다 한 단계, 9일에 수확, 리셋 없음.
- 마당(첫 업데이트분이지만 이미 구현): 기록한 날 누적 7일에 열림, 하몽이 돌아다님·탭한 곳으로 걸어옴, 소품 10개(합계 162)와 자리 동작(벤치·해먹·연못·화단·매트 먹기·나무), 구역 2·3 = 60·120씨앗, 추억 나무 4단계(10/30/60일, 열매 = 지난 기록 카드), 손님 동물 30%, 낮·밤 = 기기 시간, 두 손가락 줌.

**돌아보기**
- 유리병 탭: 50구슬마다 뚜껑 닫아 선반으로(병 번호는 서버가 고정), 구슬 꾹 눌러 쓸어 보기(진동 + 말풍선), 분류 칩(☆ 맨 앞) → 목록 화면, '이 순간 기억나?', 이번 주/지난 주, 하루 한 장, 찾기, 크게 보기 시트(동작 자동 재생·메모 한 줄·☆·고치기/지우기).
- 설정: 이름, 알림(로컬 예약, 하루 1회, 그날 기록했으면 안 보냄), 내보내기(텍스트), 모든 기록 지우기, 계정 삭제(카카오·네이버 연결 끊기·Apple revoke 포함), 약관·처리방침 앱 안 보기, 도움받을 수 있는 곳.

**과금 (서버 쪽은 준비 완료, 결제 연동은 아직)**
- ⚠ **2027-01-02 바뀜: 기록은 계속 무료**, 구독에는 동작 만들기·방 바꾸기·한 달 책(MONETIZATION 0장). 출시 때는 동작 만들기(L1 = B)와 바닷가 방(5-3장, 코드 완성). ✅ 앱·운영 서버·웹 테스트판 모두 새 방식(2027-01-02 적용). 약관·처리방침도 고침(R4·R5·D1 = A). 남음: 서버 `20270102000003`·`20270102000004`·`delete-account` 적용, irumhq.com 재배포, 결제 웹훅 배포. 아래 잠금 설명은 예전 방식.
- 가입 후 **14일 무료(카드 없이)** → 월 3,000원 또는 연 24,000원(같은 무게로 보여줌, 처음 선택 = 월).
- 구독이 없으면 **새 기록 쓰기만 잠김**. 방·단짝·지난 기록·내보내기·삭제·가진 씨앗 쓰기는 계속 무료. 결제벽은 입력 알약을 누를 때만.
- 결제 연동 = RevenueCat (앱·웹훅 코드 완성, 계정·키·구독 상품 대기). 환불 = 결제 후 7일 안 + 구독 기능을 안 썼으면 전액, 그 뒤에는 기간 끝까지 쓰고 남은 기간 환불 없음(2027-01-02 R4·R5 = A, 약관 8조).

**아직 없는 것 (출시 후로 결정됨)**: M4 돌아보기 카드(한 달 전 오늘·○월의 나), 누적 축하 영상(10번 시안만), 이달의 새 동작(서버에서 동작 내려받기), 위젯, 공유 카드, 사진·음성, 다국어(i18n 도입은 '한국판 기능 동결' 선언 뒤 1일 작업으로 계획됨), Face ID 잠금, 3년 미접속 안내 메일 발송.

## 4. 지금 상황 — 출시까지 남은 일 (2026-12-27 기준)
큰 줄기: ① 통신판매업 신고 → ② Apple 계정 정리 → ③ 결제 연동·TestFlight·실기기 확인 → ④ 스토어 자료·심사. 전체 체크리스트 = `docs/LAUNCH.md`.

### 4-1. 대표가 해야 하는 것 (담당자가 대신 못 함)
- [ ] **통신판매업 신고 번호** 받으면 알려주기 → 약관 부칙·앱 사업자 정보·구독 화면·스토어 판매자 정보에 기재 (신고 자체는 12-01 완료)
- [ ] **Apple 개인 → 조직(Irum) 전환** 결과 확인 (12-01 요청, 결과 대기). 끝나면 유료 앱 계약·은행·세금 재입력 + Small Business Program(수수료 15%) 신청
- [ ] **Sign in with Apple .p8 키** 만들기(developer.apple.com › Keys, 파일은 한 번만 받음) → Key ID·Team ID와 함께 `.env.local`에 → 담당자가 함수 secret(`APPLE_P8`·`APPLE_KEY_ID`·`APPLE_TEAM_ID`) 반영. 조직 전환 끝난 뒤가 안전
- [ ] **OpenAI 월 사용 한도 $50 + 사용량 알림 $20** 설정 (OpenAI 대시보드 → csw 키 프로젝트 › Limits: Budget $50, Notification threshold $20 → 계정 메일로 옴). 서버 상한 메일과 별개로, 코드가 고장 나도 비용 알림이 오게 하는 이중 장치 (H3 (C), 2026-12-27 결정)
- [ ] 네이버 연결 끊기 실계정 확인: 웹 테스트판에서 네이버 로그인 → 계정 삭제 → 네이버 '외부 사이트 연결'에서 사라졌는지
- [ ] 네이버 로그인 검수 신청(캡처 필요, 영업일 2~4일)
- [ ] Google Play: 개인 개발자 계정 가입 → **개인** 유형 판매자 결제 프로필 + 사업자·통판 인증 → 그 뒤 D-U-N-S로 조직 전환 (대표 결정 12-01, 위험 메모 LAUNCH 1장)
- [ ] 사업자 계좌(외화 수령 가능하면 좋음), 공개될 주소·전화(자택 노출 피하려면 비상주 사무실·050)
- [ ] 2단계 인증: Supabase, Google Cloud, Kakao, OpenAI, Apple, Expo, GitHub, Cloudflare(우선), Vercel, Resend, Naver
- [ ] continue/kill 기준 날짜·지표 정하기 (아직 미정 — 지표 SQL은 `scripts/metrics.py`에 있음)
- [ ] 전문가(변호사) 검토 질문 목록: LAUNCH 2장 '전문가 검토'

### 4-2. 담당자가 할 개발·작업 (막힘 표시 ⛔)
1. **지금 바로 가능**
   - ✅ 앱 표시 이름 Hamalog · 크림 아이콘·스플래시 (2027-01-02, `scripts/gen_icon.py`). bundle id `com.hippoprin.csw`는 그대로(추천안, 대표 최종 확인 남음 — 스토어 등록 뒤에는 못 바꿈)
   - ✅ 심사용 로그인 (2027-01-02) — 계정 만들기는 제출 직전에 `scripts/review_account.py --apply`(대표 OK)
   - 스토어 자료: 스크린샷·설명·키워드 (`docs/legal/app-store.md`에 개인정보 라벨 답안 초안)
   - `npm audit fix`(개발 도구 의존성만 해당, 다음 개발 빌드 때)
   - ✅ 처음 보는 문장으로 자해 감지 재평가 (2027-01-02, 28/30)
2. **Apple 계정 쪽이 풀리면** ⛔
   - App Store Connect 구독 상품(월·연) 등록 — introductory offer(무료 체험) **붙이지 말 것**. 상품 이름 `csw.monthly`·`csw.annual`
   - ✅ RevenueCat 연동 코드(2027-01-02, DEV '동작 만들기와 결제'). 남은 것 = RevenueCat 가입·앱 등록, 공개 키 2개(`EXPO_PUBLIC_RC_IOS_KEY`·`EXPO_PUBLIC_RC_ANDROID_KEY`), 웹훅 비밀값 `RC_WEBHOOK_AUTH`, 지원 페이지 FAQ에 '구매 복원'
   - 샌드박스 확인, preview/TestFlight 빌드 → 실기기 확인(알림·햅틱·전화·키보드 가림·구슬 쓸어 보기·페이지 끌기·Apple 로그인·익명 계정 연결)
3. **출시 직전·출시일**
   - 구글 OAuth 앱 Publish(안 하면 테스트 사용자만 로그인)
   - 리다이렉트 허용 목록에서 `exp://**`, `http://localhost:8081/**` 제거
   - 열쇠 교체: service role, OpenAI, 카카오·구글 시크릿, DB 비밀번호 → `scripts/test_backend.py`
   - irumhq-site `scripts/build_legal.py`의 `PRELAUNCH = False`(초안 띠 끄기), 처리방침·약관 시행일 【출시일】, 제목 '(초안)' 빼기
   - 처리방침 7장 '계정 삭제 시 카카오·네이버·Apple 로그인 연결도 끊음' 한 줄(네이버·Apple 확인 뒤)
4. **대표 확인 대기로 남아 있는 것**: 폰에서 키보드 가림, 쓸어 보기 진동 세기, 마당 동작, 방 끌기 — 실기기 빌드가 나와야 확인 가능. 10번 누적 축하 영상 시안, `cook` 동작 모양, 글꼴(Gowun Dodum) 도입 여부.

### 4-3. 운영 중인 것 (돈이 나가거나 꺼지면 안 되는 것)
- **Supabase `csw` = Pro 플랜(유료, 대표 결제)**, org `Hippoprin2's Org` (멈춰 둔 Cloop 프로젝트도 같은 org라 되살리면 compute 추가 과금). 매일 백업 7개.
- Supabase Edge Functions: `classify`(v19), `delete-account`, `apple-token`, `naver-token`, `naver-userinfo`(verify_jwt 꺼짐 = 정상), `claim-anon`
- pg_cron: 익명 7일 삭제, `purge-trial-guard-1y`(매일 03:47, `20270102000003` 적용하면 없어짐), 3년 미접속 삭제(안내 메일 없으면 아무도 안 지움)
- AI 비용 안전장치(서버): 사용자당 하루 80회, 가입 전 IP당 100회, **전체 하루 10,000회**(넘으면 키워드 분류). 1회 약 $0.00011.
- 상한 알림 = **메일** (2026-12-27 H3 (A)): `classify` 함수(v21)가 그날 호출이 상한의 70%(7,000회)에 닿는 순간 1통, 상한을 넘는 순간 1통을 Resend로 `contact@irumhq.com`(→ 대표 Gmail)에 보냄. 상태 저장 없이 카운터 값이 정확히 그 숫자일 때만 보내므로 하루 최대 2통. 비밀값 `ALERT_RESEND_KEY`(보내기 전용 키 = `.env.local` RESEND_SMTP_KEY), 받는 곳 바꾸기 = secret `ALERT_EMAIL_TO`. 확인 스크립트 `scripts/test_cap_alert.py`(실제 메일 2통 보냄, 카운트 원복) — 2026-12-27 PASS, 두 통 모두 delivered. 예전 Slack 감시 cron `3a906cb90668`은 삭제함(10장).
- 메일: Resend → `Hamalog (기록하마) <no-reply@irumhq.com>` (로그인 코드 메일 3종)
- 도메인 irumhq.com: Cloudflare(DNS·Email Routing contact@/jiseung.kang@ → 대표 Gmail)
- Vercel(정적 사이트): `csw-app-web`(앱 웹 테스트판), `csw-prototype`(화면 보드), `csw-yard-test`(마당 테스트), `irumhq-site`(회사 사이트·법 문서)
- Expo/EAS 계정 `hippoprin` (이 맥에 로그인됨)

## 5. 개발 환경과 자주 쓰는 명령
- 위치: 이 맥 `~/projects/csw` · GitHub `Hippoprin2/csw`(비공개, **백업 전용**, 배포 연결 없음) → 커밋 뒤 `git push`
- 회사 사이트: `~/projects/irumhq-site` (**git 원격 없음 = 이 맥에만 있음**, 백업 필요)
- 비밀값: 루트 `.env.local`(DB 비번·service role·OpenAI·카카오/구글/네이버 시크릿·Resend·Cloudflare 토큰·TRIAL_GUARD_KEY 등), `mobile/.env.local`(공개 EXPO_PUBLIC_* 만). 둘 다 gitignore. **TRIAL_GUARD_KEY는 바꾸지 말 것**(재가입 판별 해시가 깨짐).
- 앱 실행(웹): `cd mobile && npx expo start --web` → http://localhost:8081
- 타입·린트: `cd mobile && npx tsc --noEmit && npx eslint src --quiet` (화면 코드에 색 hex 직접 쓰면 lint 오류 — `ui/theme.ts` 토큰만)
- DB 마이그레이션: `supabase db push --linked` (CLI 경로·비번은 DEV.md '배포·운영 메모'). CLI가 없으면 psycopg2로 세션 풀러(`aws-0-ap-northeast-1.pooler.supabase.com:5432`, user `postgres.xbifxrvgdimwwijijthl`) 연결
- 함수 배포: `python3 scripts/sb_api.py deploy <name>` (Docker 불필요)
- 서버 테스트(마이그레이션 뒤 전부): `scripts/test_backend.py`, `test_anon.py`, `test_access.py`, `test_records.py`, `test_garden.py`, `test_yard.py`, `test_delete.py`, `test_motion_inactive.py`, `test_global_cap.py`, `test_email.py` — 모두 ALL PASS여야 함
- 안전 평가: `scripts/eval_harm.py`, `eval_safety.py`, `eval_classify.py` (분류 프롬프트·모델 바꾸면 전후로 돌림, 감지율 떨어지면 되돌림)
- 웹 테스트판 배포: `python3 scripts/deploy_web_app.py` (출력 끝에 `READY [...]` 확인)
- 화면 보드: 캡처 `python3 scripts/capture_screens.py https://csw-app-web.vercel.app` + `node scripts/capture_onboarding.mjs design/screens/onboarding https://csw-app-web.vercel.app` → `python3 scripts/board.py --deploy`
- 법 문서 고친 뒤: `python3 scripts/gen_legal.py`(→ `mobile/src/data/legal.ts`) + irumhq-site `build_legal.py` → 커밋 → `vercel_deploy.py`
- EAS 빌드: 반드시 `scripts/eas_build.sh <profile> <platform>` (그냥 `eas build`는 .git까지 올려 800MB+)
- 단짝 클립 다시 넣기: `python3 scripts/gen_pet_clips.py` → `scripts/compress_pet_clips.py`
- 공간 그림 다시 넣기: `python3 scripts/gen_world.py` (export를 다른 작업이 바꿨는지 git log 먼저)
- ⚠ 레포 스크립트를 `--help`나 인자 없이 돌려서 사용법을 알아보지 말 것 — 여러 개가 인자를 무시하고 바로 운영 서버에 적용됨. 파일 머리부터 읽기.

## 6. 문서 지도 (어디에 무엇이 있나)
- `AGENTS.md` / `CLAUDE.md` — 작업 규칙(문서 소유, 커밋 규칙, 색 규칙, 토큰 절약). `CLAUDE.md`는 Claude가 자동으로 읽는 입구 파일
- `docs/STATUS.md` — 현재 상태(날짜순 로그, 위가 최신)·**결정 사항**(다른 주제에 영향 주는 결정 한 줄씩)·남은 일. 오래 쌓여서 길다 → 최신 상황은 이 인수인계서 4장이 더 정돈돼 있음
- `docs/GAME_DESIGN.md` — 서비스 소개·만든 이유·대상·핵심 루프·원칙
- `docs/FEATURES.md` — 기능 목록(MVP/이후/보류/제외), 사용 흐름, 리텐션, 안전장치, 결정 D1~D6
- `docs/WORLD.md` — 방·텃밭·마당 레이아웃, 소품·작물 목록과 가격, 씨앗 경제 시뮬레이션
- `docs/CHARACTER.md` — 하몽 성격·말투, 3D 제작 이력, 동작 목록 / `docs/CHARACTER_IP.md` — 상표·저작권 계획(AI 생성 출발이라 저작권 약함 → 상표 우선)
- `docs/ART_BIBLE.md` — 색·형태·조명·렌더 기준, 11장 앱 UI 기준('A 포근한 창', 바탕 순백)
- `docs/MONETIZATION.md` — 기록 무료·구독에 담는 것·월/연 가격·RevenueCat·구독 시트 문구·환불
- `docs/DEV.md` — 앱 구조·서버 규칙·테스트·배포·기능별 구현 메모(날짜별 절)
- `docs/SECURITY.md` — 보안 대책, 2026-12-07 점검 S1~S7, 유출 대응
- `docs/LAUNCH.md` — 출시 전 체크리스트 전체(0장 한눈에, 8장 일본 출시)
- `docs/legal/` — 처리방침·약관(한국), `app-store.md`(스토어 답안), `ja/`(일본판)
- `design/` — 시안과 원본: `character/`(3D 하마·동작 렌더·export), `world/`(방·텃밭·마당 렌더·export), `board/board.json`(화면 보드 내용), `screens/`(앱 실제 캡처), 기능별 시안 폴더(onboarding, home_stage, jar_page, monetization, features, launch, icon, i18n)
- `.claude/skills/csw/` — 지난 두 달 Slack 작업에서 쌓인 노하우(함정·절차·레시피) 사본(2026-12-27 복사). `SKILL.md` + `references/`(작업 종류별). 새 작업 전에 해당 부분을 읽으면 같은 실수를 피할 수 있음. 원래 Hermes(Slack 봇)용이라 'Slack 스레드'·`browser_exec`·`execute_code`·`MEDIA:` 같은 말은 Claude 앱에서는 '대화'·각자 도구로 바꿔 읽으면 됨
- `scripts/` — 테스트·배포·생성·평가 스크립트, `scripts/blender/` — 3D 렌더 스크립트

## 7. 일하는 방식 (대표와 맞춰 온 것)
- 한국어로, 쉬운 말로. 끝나면 **"완료했다"**.
- 결정이 필요하면 `(A) … ← 추천 / (B) …` + 한 줄 트레이드오프, ID(D1, K1…)를 붙여 '결정 필요'로 모아서. 대표가 "다 추천대로"라고 하면 그대로 반영.
- "아직 코드 바꾸지 말고 의견" = 의견만(문서·코드 수정 없음). "화면 예시 보여줘" = 시안 이미지만.
- 화면 관련은 말보다 이미지(시안·실제 캡처). 여러 장은 한 장으로 모아서.
- 대표는 사용자 입장에서 생각하고, 수익 쪽 기본값에 반대할 때가 많음 → 정직한 트레이드오프를 말할 것, 무조건 동의하지 말 것.
- 대표 결정이 나면 그 주제 문서 + STATUS '결정 사항' 한 줄 + (해당되면) LAUNCH 체크.
- 커밋은 내가 바꾼 파일만 `git add <경로>` (`git add -A` 금지 — 여러 세션이 동시에 작업할 수 있음), 커밋 뒤 `git push`.
- 대표 실계정은 테스트용으로 지우지 않는다. 테스트 계정은 스스로 지우는 스크립트로 만들고 남은 건 보고.
- 운영 DB·함수에 쓰는 작업(마이그레이션 적용·배포)은 대표가 보고 있을 때 OK 받고 한 번에.

## 8. 알려진 위험·메모
- Hamalog 이름: 일본에 'ハマログ'(개인 GPS 앱), 한국 GitHub 동명 개인 프로젝트, 영어권 'Humalog'(인슐린)와 한 글자 차이 → 대표가 감수하고 결정. 상표 출원은 앱이 잘 된 뒤.
- Google Play 조직 계정 + 개인사업자는 정산 보류 사례가 있음 → 개인 결제 프로필 순서(LAUNCH 1장).
- 분류 모델 `gpt-5.4-nano`는 2027-04-01 종료 → 이미 `gpt-6-luna`로 교체 완료.
- 자해 감지 키워드는 평가 문장에 과적합 → LLM이 주력, 키워드는 장애 대비.
- 웹 테스트판은 진동·알림·키보드·제스처 느낌이 실제 폰과 다름. 실기기 확인은 아직 거의 못 함(Expo Go로 일부만).
- 일본 출시는 한국 출시 뒤(16세 이상 + 생년, 일본어 자해 감지 보강 필요 — LAUNCH 8장).

## 9. Claude 앱에서 이어가는 법
- **Claude Code(터미널·데스크톱)**: `~/projects/csw`에서 열면 `CLAUDE.md`를 자동으로 읽고, 거기서 이 문서·AGENTS.md로 이어짐. `.claude/skills/csw/`는 프로젝트 스킬로 잡힘. 코드·스크립트·배포까지 그대로 가능(이 맥의 로그인·`.env.local`을 같이 씀).
- **Claude.ai 프로젝트(웹·앱 채팅)**: 파일 접근이 없으므로 '프로젝트 지식'에 이 문서 + GAME_DESIGN·FEATURES·STATUS(앞부분)·맡은 주제 문서를 올려서 기획·결정 대화용으로 씀. 코드 작업은 Claude Code에서.
- 주제(캐릭터·공간·기능·유료화·개발·법)별로 대화를 나눠 온 방식은 그대로 유지하면 좋음: 대화 하나가 길어지면 결과를 docs에 정리하고 새 대화로.
- 대화끼리는 기억을 공유하지 않는다 → **결정은 반드시 문서(주제 문서 + STATUS 결정 사항)에 남긴다.** 이게 유일한 공용 기억.
- Slack 하마대장 쪽 정리: CSW 전용 cron은 삭제함(10장). Hermes 스킬 원본(`~/.hermes/skills/productivity/csw-celebrate-small-wins`)은 그대로 둠.

## 10. 정리(삭제) 기록 — 2026-12-27, 대표 컨펌 후 실행
인수인계하면서 필요 없는 것을 지웠다. 모두 Git에 올라가지 않은(ignored) 파일이라 GitHub 백업·이력에는 영향 없음. 지운 것은 필요할 때 다시 만들어진다.

**지운 것 (H1에서 1·3·5·6번)**
1. `mobile/ios/build/` (7.6GB) — iOS 시뮬레이터용 xcodebuild 결과물. 다시 필요하면 시뮬레이터 빌드(`.claude/skills/csw/references/ios-simulator.md`)를 돌리면 생김. 출시·TestFlight 빌드는 EAS 클라우드라 상관없음
3. `mobile/dist/` (24MB) — 웹 테스트판 빌드 결과물. `python3 scripts/deploy_web_app.py`를 돌리면 다시 생김
5. `.DS_Store` 3개, `scripts/__pycache__/`, `scripts/blender/__pycache__/` — macOS·Python이 자동으로 만드는 찌꺼기
6. Hermes(Slack 봇) 예약 작업 `3a906cb90668` 'CSW AI 전체 상한 감시' — 오류로 계속 실패 중이었고 Slack을 안 쓰게 되어 삭제. 대신 서버 메일 알림(4-3)으로 바꿈. 스크립트 파일 `~/.hermes/scripts/csw_classify_cap_watch.py`는 남아 있음(안 돌아감)

**지우지 않은 것**
- 2번 `mobile/ios/Pods/` (674MB) — 대표 결정으로 유지(지우면 시뮬레이터 빌드 때 다시 설치 필요)
- 4번 `*.blend1` 4개 (22MB, Blender 자동 백업, `design/character/3d/v2~v4/`) — 대표 결정으로 유지
- `supabase/.temp/` — 처음엔 찌꺼기로 분류했는데 확인해 보니 **Supabase CLI가 이 폴더에 '연결된 프로젝트(csw)' 정보를 저장**함. 지우면 `supabase db push --linked`가 안 되므로 남김
- 하마 동작 프레임 이미지(`design/character/3d/rig/*_frames/`, 623MB)·예전 3D 모델 v2~v4 — Git에 이미 올라가 있어 지워도 저장소 크기(1.8GB)가 안 줄고 원본만 잃음
