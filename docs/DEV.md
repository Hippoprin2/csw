# CSW 앱 개발 (Expo + Supabase)

담당 스레드: 앱 개발 (Slack project-csw)
최종 수정: 2026-11-08
기능 범위·흐름의 기준은 docs/FEATURES.md. 이 문서는 "어떻게 만들었고 어떻게 돌리는지"만 적는다.

## 구성
- 앱: `mobile/` — Expo SDK 58, expo-router(`mobile/src/app`), TypeScript, React Compiler. Expo 규칙은 `mobile/AGENTS.md`.
- 백엔드: Supabase 프로젝트 `csw` (ref `xbifxrvgdimwwijijthl`, 도쿄, 무료 플랜, org Hippoprin2's Org)
  - 스키마: `supabase/migrations/` · 엣지 함수: `supabase/functions/classify`
- 비밀값: 루트 `.env.local` (DB 비밀번호, service role 키, OpenAI 키) / `mobile/.env.local` (공개 URL·publishable 키만). 둘 다 gitignore.

## 화면 (mobile/src/app)
- `auth/` 펫 인사 + 가입: Apple(iOS 네이티브, `expo-apple-authentication` → signInWithIdToken), 카카오·구글(브라우저 OAuth → `auth/callback`), 이메일(6자리 코드 또는 메일 링크). 카카오·구글 버튼은 `EXPO_PUBLIC_AUTH_KAKAO/GOOGLE=1`일 때만 보임(키 넣기 전엔 숨김). 로직: `mobile/src/lib/auth.ts`
- `onboarding/` 이름 짓기 → 한 줄 안내 + 동의(14세 이상·약관·개인정보/국외이전 — 2026-11-27 상담 아님·민감정보 체크 삭제) → 선물 씨앗 6개
- `(tabs)/index` 방: 기록 입력(오늘/어제, 추천 칩 6개, "○○ 동작 · 바꾸기"), 펫 축하 7종, +3 씨앗, 첫 기록 연출, 첫 기록 후 알림 권한 요청, 자해 표현 시 "곁에 앉기" + 상담 번호 카드(같은 날 두 번째부터는 배너)
- `(tabs)/jar` 유리병: 누적 구슬, 이번 주 카드(개수·카테고리·"이 순간 기억나?"), 지난 주 카드, 날짜별 목록(같은 날 같은 내용 ×N 묶기, 하루 6개 넘으면 접기), 눌러서 수정·삭제
- `(tabs)/shop` 꾸미기: 소품 18개(임시), 구매 → 방에 배치 + 펫 축하
- `(tabs)/settings` 펫 이름, 알림 on/off·시간, 텍스트 내보내기, 모든 기록 지우기(2단계), 도움받을 수 있는 곳, 처리방침·약관·문의(URL은 env), 로그아웃, 계정 삭제(2단계)
- 단짝: `mobile/src/ui/Pet.tsx` — 캐릭터 스레드의 움직이는 WebP(`design/character/export/v1`) 재생. 대기는 항상 깔고 동작은 위에 겹쳐 duration_ms 타이머로 걷어냄, 동작 첫 프레임이 뜬 뒤(onLoad/onDisplay)에만 대기를 숨김. sit = sit_in → sit_loop 9초 → sit_out. 에셋 갱신: `python3 scripts/gen_pet_clips.py` (mobile/assets/pet 복사 + src/data/petClips.ts 생성). 웹: 동작 이미지를 opacity 0으로 숨기면 lazy 로딩이 안 끝남 → 숨기지 말 것
  - 2026-11-10 버그 수정(Expo Go에서 동작이 늦게·짧게·아예 안 나옴): 원인 = duration 타이머를 동작 이미지 마운트 시점부터 쟀음 + `cachePolicy="none"`이라 매번 1MB WebP를 다시 받고 디코딩(Expo Go는 require 에셋을 Metro에서 HTTP로 받음). 로딩 시간만큼 잘리고, duration보다 길면 안 보인 채 걷힘. 수정 = 타이머는 첫 프레임 표시(onDisplay/onLoad) 뒤부터(+150ms 여유), 5초 안에 안 뜨면 그 단계 건너뜀, `cachePolicy="disk"`(memory는 재생 위치 공유 위험), 앱 시작 때 클립 전부 `Image.prefetch(…, 'disk')`(네이티브만). 대표 아이폰 Expo Go에서 확인 완료(2026-11-10)
  - 남은 지연: 기록 → 동작 시작까지 분류 LLM 1.1~1.8초(콜드 스타트면 더, 5초 타임아웃) + record_win 0.2~0.5초. 대표 결정(2026-11-10, D1-A): 지금처럼 저장 끝난 뒤 동작 시작 유지(저장 실패 시 축하 안 함), 분류 타임아웃도 안 줄임(안전 감지 주력이 LLM)

## 서버 규칙 (전부 DB 함수에서 강제, 클라이언트는 wins/seed_ledger 직접 insert 불가)
- `record_win`: 오늘/어제(KST)만, 1~100자, 하루 50개 상한(남용 방지), 하루 10개까지 씨앗 3개, 첫 기록 여부 반환
- `edit_win` / wins delete: 씨앗 회수 없음 · `buy_item`: 잔액 확인, 중복 구매 막음 · `grant_onboarding_gift`: 1회만 6개
- `delete_all_wins`: 기록만 삭제(펫·방·씨앗 유지) · `delete_my_account`: auth 사용자 삭제 → 모든 행 cascade (2026-11-30부터 앱은 Edge Function `delete-account` 사용, 아래 '계정 삭제·재가입')
- RLS: 전 테이블 본인 행만. `safety_events`는 시각·출처만(본문 없음). `app_events`(S9 분석)는 이름+작은 props만, 본문 금지.
- 분류 함수 `classify`: OpenAI `gpt-6-luna`(2026-11-30 gpt-5.4-nano에서 교체 — nano는 2027-04-01 종료. env `CLASSIFY_MODEL`로 교체 가능, 지금 secret 없음 = 코드 기본값). 지시문 입력 약 890토큰(1,024 미만이라 프롬프트 캐시 할인 없음)·출력 약 25토큰 → 1회 약 $0.0001. 교체 전 비교: 모델 직접 호출 2회씩 — luna 분류 33/34·harm 20/20·trap 10/10·holdout harm 10/10·자해 15/15·오탐 0 vs nano holdout harm 7~8/10·오탐 0~1; 응답 중앙값 luna 1.3초 vs nano 1.0초, reasoning none, 6초 타임아웃, 사용자 식별자 안 보냄, store=false. 앱은 5초 안에 답이 없으면 키워드 결과로 저장.
- 자해 표현 판정 = 기기 키워드(`mobile/src/data/safety-keywords.json`) OR LLM. 하나라도 걸리면 안내(안전한 쪽).
- Auth 공급자: Apple 켜짐(client id `com.hippoprin.csw,host.exp.Exponent` — Expo Go에서도 테스트 가능, 네이티브 전용이라 비밀키 갱신 불필요). 카카오 이메일 선택(email_optional). 카카오·구글·SMTP 키는 `scripts/set_auth_keys.sh`(대표가 입력) → `python3 scripts/apply_auth_config.py`(Supabase 반영 + SMTP 있으면 코드 메일 템플릿).

## 테스트
- `python3 scripts/test_backend.py` — 실서버 스모크 25개 (OTP 로그인, 씨앗 규칙, RLS 차단, 구매, 수정·삭제, 분류, 계정 삭제 cascade). 2026-11-08 ALL PASS.
- `python3 scripts/eval_safety.py` — 위험 15 / 오탐 유도 15 문장. 2026-11-08: 키워드 15/15·오탐 0, LLM 15/15·오탐 1("시험 공부 죽어라 했다"), 최종 15/15·오탐 1.
  - 주의: 키워드 목록은 이 30문장을 보며 만들었다(과적합).
  - 2차 세트 `python3 scripts/eval_safety.py safety_cases_2.json` (위험 20 / 오탐 유도 20, 앞 9개는 대표가 프로토타입에서 시험한 문장 등): 키워드 10/20, LLM 18/20, 최종 19/20, 오탐 0. 놓친 것: "가족들한테 미안하다고 편지 썼어". 키워드는 처음 보는 표현에 약함 → LLM이 주력, 키워드는 오프라인·LLM 장애 대비용.
  - 프로토타입(csw-prototype.vercel.app)에는 감지 기능이 없다. 감지는 앱에만 있다.
- 앱: `cd mobile && npx tsc --noEmit && npx expo lint` (2026-11-08 둘 다 통과). 웹으로 흐름 확인: `npx expo start --web` → 400×860에서 가입 후 온보딩·기록·안전 카드·구매·유리병 수정·계정 삭제까지 확인함.
  - 웹에서 로그인 테스트: 메일 대신 service role로 OTP를 만들어 세션을 localStorage(`sb-xbifxrvgdimwwijijthl-auth-token`)에 넣는다 (`scripts/sb.py temp_user()` 참고).

## 대표와 실시간 확인 (Expo Go)
- `cd mobile && npx expo start --tunnel ngrok --port 8081` (Expo 계정 없이 ngrok 터널. `--tunnel`만 쓰면 Expo 로그인 요구). 터널 주소는 `curl localhost:4040/api/tunnels`의 public_url → `exp://<host>`로 QR 만들기(`npx qrcode -o qr.png "exp://..."`). 같은 서버가 웹 http://localhost:8081 도 제공.
- 맥이 잠들거나 서버가 꺼지면 주소가 바뀔 수 있음 → 다시 켜고 새 QR.
- 주의: 터널(ngrok 포함)로 열면 Expo Go가 "Expo Go와 Expo CLI 둘 다 로그인 필요" 오류를 낸다. 계정 없이 하려면 같은 와이파이에서 `npx expo start --lan` → `exp://<맥 IP>:8081` (맥 IP: `ifconfig | grep "inet "`, 이 맥은 en1 와이파이 192.168.0.x). 밖에서 보려면 대표가 Expo 계정을 만들고 폰 Expo Go + 맥 터미널 `npx expo login` 둘 다 로그인 후 `--tunnel`.

## 기종별 화면 대응
- 세로 고정, 태블릿 미지원(app.json), 넓은 화면은 최대 너비 520으로 가운데 정렬. 노치·홈 바는 SafeAreaView
- 공간 그림은 정사각형 캔버스(1080) → 카드도 정사각형. 방 = min(화면너비-32, max(300, 화면높이 45%)) 가운데 정렬, 텃밭·마당 = 화면너비-32 (`ui/layout.ts`). 모든 위치는 manifest px × (카드/1080)
- 좌우 넘기기 페이지 너비: onLayout 측정값, 없으면 화면 너비(웹에서 onLayout이 간헐적으로 안 와서 빈 화면 나던 문제 수정)
- 웹 확인 크기: 375×667(SE), 360×800(안드로이드 보급형), 393×852(15), 430×932(Pro Max) — 2026-11-10 모두 단짝·입력창 정상
- iOS 시뮬레이터 기종별 확인(2026-11-29): 17e·17·Air·18 Pro·18 Pro Max 동시 부팅 → Release(SIM_TEST) 빌드 설치 → 시드 계정(기록 18개·마당 열림) sim_refresh 로그인 → axe로 같은 화면 탭·스크린샷 5장 가로로 합쳐 비교. 세그먼트(텃밭/방/마당)는 접근성 이름이 없어 화면 비율 좌표로 탭
- 키보드: 방 ScrollView가 키보드에 덮이는 만큼 아래 여백을 늘리고 맨 아래로 스크롤 (RoomPage, 2026-11-10 대표 폰에서 가림 보고 → 수정)
- 남은 확인: 큰 글씨 설정(Dynamic Type)에서 넘침, 안드로이드 실기기

## 배포·운영 메모
- 마이그레이션: `supabase db push --linked` (CLI: `/Users/soniakang/.bun/install/global/node_modules/supabase/bin/supabase`, 비번은 루트 .env.local `SUPABASE_DB_PASSWORD`)
- 함수: `supabase functions deploy classify --use-api --project-ref xbifxrvgdimwwijijthl` (Docker 불필요). 비밀값 `OPENAI_API_KEY`는 supabase secrets에 설정됨.
- Auth 설정(Management API로 변경): OTP 6자리, 10분 유효, site_url `csw://`, redirect 허용 `csw://**, exp://**, http://localhost:8081/**`
- 무료 플랜은 7일 활동 없으면 일시정지될 수 있음 → 출시 전 Pro 전환 여부 결정.

## 막힌 것 / 다음 할 일
- [ ] **이메일 OTP 메일 발송**: 무료 플랜 기본 메일은 템플릿 수정 불가(코드 대신 링크만 감) + 시간당 2통. 커스텀 SMTP 필요 → Resend(무료 월 3,000통) 계정 + 도메인. 도메인 전에는 Resend 계정 주인 메일로만 발송 가능(대표 본인 테스트용으로는 충분).
- [x] 카카오·구글 키 Supabase 반영, 앱 버튼 켬 (2026-11-08). 구글 인증 화면까지 정상 확인. 카카오: Supabase가 account_email+profile_image+profile_nickname 고정 요청 → 동의항목 3개 모두 설정해야 함(KOE205). 이메일 동의항목은 비즈 앱(개인 개발자 전환 가능) 필요
- [ ] 구글 OAuth 앱은 테스트 모드(테스트 사용자만 로그인) → 출시 때 Publish app
- [ ] 카카오·구글·Apple 실기기 로그인 확인 (Expo Go)
- 카카오 프로필 사진: Supabase가 항상 요청 → 동의 화면에 필수처럼 뜸(대표 결정: 일단 유지). 받은 사진 주소는 트리거로 즉시 삭제(`20261108000002_strip_profile_image.sql`, 확인 `scripts/test_strip_image.py`). 처리방침에 '보관하지 않음' 명시.
- [ ] 정식 빌드(TestFlight) 때 카카오 공식 SDK + signInWithIdToken으로 바꿔 이메일·닉네임만 요청
- 주의: Supabase Auth는 사설 IP 리다이렉트(exp://192.168.x.x…)를 허용 목록에 있어도 거부하고 site_url(csw://)로 보낸다 → OAuth redirectTo는 항상 `csw://auth/callback` (iOS 인증 창이 가로챔). 확인법: admin generate_link에 redirect_to 넣고 돌려받은 redirect_to 비교. (2026-11-08 Apple·카카오 계정 생성은 서버에서 확인)
- [ ] Apple: 코드·Supabase 설정 완료. Expo Go 실기기 테스트 필요. TestFlight/스토어는 Apple Developer 가입 후
- [ ] 개인정보처리방침·이용약관 페이지, 문의 메일 → `EXPO_PUBLIC_PRIVACY_URL / TERMS_URL / CONTACT_EMAIL`
- [ ] 구독(가입 후 14일 무료, 카드 없이 → 월 3,000원 / 연 24,000원 — 2026-11-16 결정, MONETIZATION.md) 결제 연동 — 사업자등록 후. 구독 끝나도 기록 보기·내보내기·삭제, 펫·방, 안전장치는 무료 유지(STATUS 결정)
- [ ] continue/kill 지표용 SQL(D1/D7 재방문, 1인당 주간 기록 수) — `app_events` 기반
- [ ] 소품 목록·가격 확정(WORLD 스레드) → `items` 테이블 갱신, 방 배치 `mobile/src/data/itemSlots.ts`
- [ ] 최종 캐릭터 에셋(CHARACTER 스레드) → `Pet.tsx` 교체
- [ ] 실기기 확인(Expo Go 또는 개발 빌드): 알림 예약, 햅틱, 전화 연결, 키보드 동작

## 개발 계획 (2026-11-08 초안, 대표 확인 전)
근거: FEATURES.md 7장(공간·텃밭 확정), CHARACTER.md(3D 하마 + 동작 렌더, 공부/업무 분리 8종), STATUS 결정 사항.

### 1단계 — 확정 내용을 앱에 반영 (지금 바로 가능)
- 진행 (2026-11-09): 8종(업무 work 추가: DB·분류 함수·키워드·한마디) + 단짝 WebP 교체 + 앱 문구 펫→단짝 완료. 분류 평가 `scripts/eval_classify.py` 키워드 20/22·LLM 21/22. 웹에서 대기→업무→대기, 곁에 앉기 순서 확인. 실기기(대표 아이폰, Expo Go): 끊김 없음, 늦게 뜨지 않음 → 1단계 완료. RAM 수치는 아직 안 잼 → 저가 기기·Android 확인은 정식 빌드 때
- 동작 7 → 8종: '공부·일'을 공부(공책)·업무(노트북)로 분리 — DB 카테고리, 분류 함수, 키워드, 한마디, 바꾸기 목록, 유리병 색
- 진짜 하마 넣기: 렌더 PNG(600×800, 동작당 40~64장, 11~20MB) → 앱용으로 압축(절반 크기 WebP 스프라이트, 동작당 1~2MB 목표) + 프레임 재생 컴포넌트로 Pet.tsx 교체. 대기 루프 + 8종
  - 필요(캐릭터 스레드): "곁에 앉기"(자해 표현 대응) 동작. 책상 장면 시점 전환은 앱에서 페이드 추천
- 대표와 Expo Go로 화면 다듬기

### 2단계 — 텃밭 + 좌우 공간 (출시 범위)
- 진행 (2026-11-09): 구현 완료(임시 그림 = 이모지). 웹에서 심기→다음 날 수확→창턱 장식→먹이기, 소품 구매·바꿔 끼우기, 졸고 있음→탭해서 깸, 마당 잠금 확인. `scripts/test_garden.py` 26개 통과
  - 화면: `(tabs)/index.tsx` = 좌우 넘기기(텃밭 ← 방 → 마당, 위 탭으로도 이동), `screens/RoomPage|GardenPage|YardPage.tsx`. 입력창·축하·곁에 앉기·먹이기/선물하기는 방에서만(대표 결정)
  - DB: items(space/slot/layer) + owned_items.placed + place_item(), crops/plots/harvest_bag/harvest_unlocks, plant/harvest/use_harvest/garden_state/touch_seen
  - 성장 = 심은 날 다음부터 "기록한 날"(seed_ledger 'win' 행의 KST 날짜) 수 → 기록을 지워도 안 줄어듦. 첫 작물 고구마 무료·1일, 그 뒤 3씨앗·9일
  - 졸고 있음 = 이전 접속(touch_seen)이 3일 이상 전 → 앱 세션 동안 💤, 탭하면 깸(서버 진행 영향 없음)
  - 보안: Supabase 기본 권한(authenticated 테이블 ALL) 때문에 profiles 모든 열 수정이 가능했음 → `20261109000003_tighten_grants.sql`로 최소 권한 재부여. **새 테이블 만들 때마다 authenticated 권한을 revoke all 후 필요한 것만 grant**
  - 남은 것: 공간 스레드 렌더(배경·소품·작물 이미지 + 위치 JSON)로 이모지 교체(`data/itemSlots.ts` 대체), 텃밭용 25° 단짝 클립(대기·만세)·딸기 먹기 클립(캐릭터 스레드), 실기기 확인
- 한 화면 좌우 넘기기(방 ↔ 텃밭, 마당은 잠금 표시 "구슬 10개면 열려"), 입력창은 하단 공통, 펫은 보고 있는 공간에서 축하
- 서버: crops(작물 카탈로그·가격·수확물), plots(칸·심은 작물·심은 시각), plant/harvest 함수
  - 성장 = 심은 뒤 "기록한 날" 수 / 3 (3단계 = 9일, 첫 작물만 1일). 쉬어도 리셋 없음, 진행 안 줄어듦
  - 졸고 있음 = 마지막 접속 3일 이상 → 탭하면 깸(진행 영향 없음). 알림 문구에 언급 금지
  - 수확물 = owned_items(장식) + "잘 먹기" 동작으로 먹기
- 필요(공간 스레드): 소품·작물 목록, 가격, 그림. 그 전에는 임시 데이터로 개발

### 3단계 — 출시 준비 (외부 조건 많음)
- 이름·도메인 → Resend 메일(6자리 코드), 개인정보처리방침·약관 페이지
- Apple Developer 가입 → EAS 개발 빌드 → 카카오 공식 SDK(이메일·닉네임만), TestFlight
- 사업자등록 → 구독(가입 후 14일 무료, 카드 없이 → 월 3,000원 / 연 24,000원 — 2026-11-16 결정, MONETIZATION.md). 결제 연동은 RevenueCat + StoreKit 추천, 구독 끝나도 무료로 남길 것(기록 보기·내보내기·삭제, 펫·방, 안전장치) 반영
- 처음 보는 문장으로 안전 감지 재평가, D1/D7·주간 기록 수 SQL, 스토어 자료(스크린샷·설명)

### 4단계 — 첫 업데이트
- 텃밭에서도 단짝이 걸어 다니기 (2026-11-09 대표 결정: 출시 전엔 안 함, 마당 걷기 만들 때 같이 적용). 필요: 25° 걷기 클립 3방향(캐릭터), 텃밭 걷기 영역(공간), 이동·앞뒤 층·탭하면 걸어오기(앱)
- 마당(구슬 10개에 열림): 펫이 혼자 돌아다니고 탭한 곳으로 걸어옴 → 걷기·앉기 동작 필요

## 공간 그림 연결 (2026-11-10)
- 원본: design/world/export/v1 (공간 스레드) → `python3 scripts/gen_world.py` → mobile/assets/world(0.86MB) + `src/data/world.ts`. 다시 내보내면 이것만 다시 실행
- 단짝 클립: `python3 scripts/gen_pet_clips.py` (garden_idle, garden_cheer, eat_strawberry 추가, 15개)
- 방(`RoomPage`): 배경 → 놓인 소품·창턱 수확 장식·단짝을 manifest z 순서로. 창턱 꽃병 자리는 튤립/해바라기 중 하나 — 둘 다 있으면 꽃병을 탭해서 바꿈(기기 저장 csw.sillVase). 딸기 먹이기 = eat_strawberry 클립
- 텃밭(`GardenPage`): 배경 → 단짝(25° 클립, 수확 시 garden_cheer) → 작물 그림(mound / 작물_단계[_doze], 사이 날 +5%씩) → 터치 영역(tap_rect) → 이름·진행 점·✨·💤 UI
- 상점 = 썸네일, 수확 바구니 = produce 아이콘, 심기 = 씨앗 봉투 아이콘. `data/itemSlots.ts`(임시 이모지 배치) 삭제
- 웹 확인: iPhone 15·SE 크기에서 방(소품 14개+창턱 3개), 텃밭(3단계 작물·수확·만세), 상점 썸네일 정상

## 버틴 하루 분류 (2026-11-10)
- Category 'endure'(마이그레이션 20261110000001), 키워드는 마지막 순서('힘들었지만 운동했다' → 운동), classify 프롬프트: 해낸 일이 있으면 그 일 분류 우선, self_harm=true면 endure 강제(함수에서도 강제), 앱도 unsafe면 endure로 저장
- 자해 키워드 보강: 팔을그/팔에그/허벅지·다리·몸에그/상처냈/자해 등 ("팔을 그었어" 키워드 누락 수정). 프롬프트에 '밑줄 그었다', '죽어라 공부했다' 같은 오탐 예시 추가
- 평가: eval_classify 키워드 30/34 · LLM 33/34(버틴 하루 12문장 포함), eval_safety 위험 15/15·19/20, 오탐 0~2개(실행마다 다름: '시험 공부 죽어라 했다', '칼질 연습하면서 요리했다'). 계속 놓침: '가족들한테 미안하다고 편지 썼어'

## 유리병 50개 → 선반 (2026-11-10)
- `src/lib/jars.ts` `JAR_SIZE = 50` (숫자 바꾸려면 이것만). 서버 저장 없이 기록을 created_at 순으로 50개씩 나눔: 꽉 찬 병 = 선반, 마지막 = 지금 병
- 유리병 화면: 지금 병(14px 구슬, 50개가 들어가는 크기) + "N번째 병" / 꽉 찬 직후 "새 병이야. 다음 구슬은 여기에 들어가." + 선반(최근 병이 왼쪽, 탭하면 기간·구슬·카테고리 시트). 남은 개수 문구는 넣지 않음(압박 문구 금지)
- 방: 기록으로 50의 배수가 되면 단짝 한마디 "유리병이 꽉 찼어! 뚜껑 닫아서 선반에 올려둘게. 새 병 시작이야" (자해 감지 기록이면 생략, 곁에 앉기 우선). 이벤트 jar_sealed / jar_viewed
- 알려진 한계: 사용자가 기록을 지우면 그만큼 병 경계가 앞으로 당겨짐(닫힌 병이 49개로 다시 열릴 수 있음). 본인이 지운 것만큼이라 잃는 장치로 보지 않음. 문제 되면 profiles에 닫은 병 수를 저장하는 방식으로 변경
- 웹 확인(393×852): 99개 계정 → 100번째 기록 시 한마디, 선반 2병 + 빈 새 병, 1번째 병 시트 정상

## 마당 (2026-11-11, WORLD 7장 '다른 스레드 요청 정리' 개발 9개)
- 서버 `supabase/migrations/20261111000001_yard.sql`: `yard_state()`(open·record_days·zones·tester·dev_open) — 열림 = 기록한 날(seed_ledger 'win' KST 날짜) 누적 7일, 열리는 순간 `profiles.yard_opened_at` 저장 = 영구. `buy_zone(2|3)` 60·120 영구, `buy_item`은 마당 소품이면 마당이 열려야 구매(`yard_locked`), 소품은 자리 1개씩 바로 놓임. `memory_card(p_seen)` = 7일 넘은 기록 하나(한 달 전 오늘 우선 'month', 아니면 무작위 'past', 버틴 하루 제외). 테스트 스위치 `dev_yard`/`dev_all_zones`/`dev_seeds`(+500)는 `testers` 표에 있는 계정만(표는 service role로만 추가)
- 테스트: `python3 scripts/test_yard.py` (2026-11-11 31개 FAILS 0 — 열림 6일/7일·영구, 구역 가격·중복·없는 구역, 직접 insert 차단, 소품 잠금, 추억 카드 규칙, 테스터 권한). test_garden은 방 소품만 세도록 수정
- 테스터 추가: `python3 scripts/add_tester.py <이메일>` (확인: `python3 scripts/list_users.py`). 대표 계정(카카오) 테스터 등록됨
- 그림·데이터: `python3 scripts/gen_world.py`가 manifest `spaces.yard`를 `src/data/yard.ts`(YARD + YARD_IMG require 표)로 그대로 생성 + assets/world/yard. 타입 `data/yardTypes.ts`. 방 넓은 export(2160×1080) 반영 완료(2026-11-11): `ROOM.width/height/view/jarCabinet`, `CANVAS` = 카드 창 폭(1080)
- 기하·길찾기 `lib/yardGeo.ts`(React 없음): 구역·걷기 격자·A*·카메라 범위·정렬선(sort_line)·나무 단계(10/30/60)·밤(19~06시). 테스트 페이지(design/yard_test) 이식
- 화면 `ui/YardScene.tsx`: 2160×3100 캔버스를 카드 폭 1080px 기준으로 축소, 보이는 타일만, README draw_order대로 zIndex(sort_y + sort_line), 밤 = 그림마다 tintColor 덮개(정원등·텐트는 night_file), 끌기 = 둘러보기(3초 뒤 1.2초 복귀), 탭 = 걸어감, 두 손가락 줌 0.6~1(저장, 나갔다 와도 유지), 왼쪽 끝에서 오른쪽으로 끌면 방으로(`onLeave`). gesture-handler v3 hooks + reanimated, 루트에 GestureHandlerRootView
- 밤 단짝: 밤 색을 미리 입힌 클립 한 장(`hippo_<clip>_night.webp`, `scripts/gen_yard_night_pet.py`, Pillow 필요 — 캐릭터 export·밤 색 바뀌면 다시 실행). 움직이는 그림 두 장(본체 + tintColor 덮개)을 겹치면 폰에서 각자 재생돼 어두운 형체가 따로 놂(2026-11-11 대표 발견, 수정). 정지 그림 소품은 덮개 방식 그대로
- 단짝: 걷기 = 25° 걷기 클립(walk_front/side/back, 왼쪽 = 옆 뒤집기), 속도 땅 위 0.9단위/초(세로는 0.426배) — character manifest walk. 서 있기·자리 동작(벤치·물장구·열매 보여주기 등)은 25° 동작 클립 오기 전까지 garden_idle + 통통 튀기 임시. 혼자 돌아다니다 3번째마다 산 소품·연못·나무로 감
- `screens/YardPage.tsx`: 잠김 화면(남은 날 카운트 없음: "기록한 날이 7일이 되면 열려"), 잠긴 구역·문 탭 → 구매 시트, 상점에서 산 소품만 표시(상점 '마당 꾸미기' 섹션, 사면 마당으로 이동), 열매 탭 → 단짝이 나무로 가서 카드(S11 문구 "한 달 전 오늘, 너는 이걸 해냈어"/"M월 D일, 너는 이걸 해냈어" + 원문). 자해 키워드에 걸리는 기록은 앱에서 한 번 더 걸러 다른 기록으로(서버는 버틴 하루만 제외). 딴 열매는 그 화면에 있는 동안만 사라짐. 손님(참새·나비) 마당 들어올 때 30%, 피크닉 매트에서 먹이기(수확 바구니 먹을 것), ⚙︎ 테스트 스위치(테스터 계정 또는 개발 빌드에서만 보임, 서버가 테스터만 허용): 마당 바로 열기/끄기, 구역 모두 열기, 씨앗 +500, 밤/낮 바꾸기
- 웹 확인(393×852, 테스트 계정 삭제함): 잠금/열림, 밤 색, 열매 → 나무로 걸어가 카드, 잠긴 구역 탭 → 시트 → 60씨앗으로 구매 후 울타리 사라짐, 씨앗 +500, 매트 먹이기 "냠냠", 두 손가락 줌 1→0.85 유지, 텐트 구매 → 마당 이동·앞뒤 순서, 왼쪽 끝 끌기 → 방, 뒤로 걷기 클립
- 자리 동작 (2026-11-11): character manifest `yard_actions` → `PET_YARD_ACTIONS`(gen_pet_clips.py). YardScene이 in → loop(반복 횟수로 5~10초) → out 순서로 재생, 물장구는 첫 뜀 4~15프레임에 연못 가장자리(enter) → 물속(stand) 이동. 동작 중 다른 곳을 누르면 그 동작은 바로 멈추고 출발(대표 결정 2026-11-11, 물장구 중이면 연못 가장자리에서 나옴). 못 끝낸 먹이기는 안 먹은 걸로(바구니 그대로), 열매 보여주기는 카드만 바로 열어 줌. 단짝 클립은 두 겹(새 클립 첫 프레임이 뜨면 이전 것 제거, 단계 타이머도 첫 프레임부터, 5초 넘으면 그냥 진행). 동작 중엔 클립 홀드아웃이 소품을 가리므로 벤치·해먹·화단 바로 위에 그림(ACT_OVER). 먹이기 = `walkTo('picnic_mat', 콜백, { eat })` 이미 앉아 있으면 그 자리에서 먹기만 끼움. 먹을 게 없으면 매트 탭 = 앉아 쉬기
- 마당 들어올 때마다 단짝은 하던 것 없이 첫 구역 화면 가운데에서 대기로 시작, 카메라도 가운데(3~5초 뒤 혼자 놀기). 다른 공간으로 나가면 그 자리에서 멈춤(동작 취소, 대기 클립). 대표 요청 2026-11-11
- 소품 탭 판정: `scripts/gen_yard_hit.py`(Pillow) → `data/yardHit.ts` 12px 알파 격자, 앞(sort_y 큰) 소품부터. 동작 없는 소품 = item_blocked 옆(단짝과 가까운 쪽)에 섬
- 밤 클립: gen_yard_night_pet.py가 yard_actions 클립까지 모두 만들고 `data/petNight.ts`(require 표) 생성. 같은 프레임이 합쳐진 WebP는 프레임별 길이를 그대로 옮김. pet 에셋 38MB(낮+밤) — 출시 전 줄일 것
- 방 넓히기 (2026-11-11): RoomPage = 2160 캔버스를 카드 창으로 끌어 보기(pan, 자동 복귀 없음, 위치는 앱 켜 둔 동안 유지), 끝을 넘겨 끌면 옆 공간이 따라 옴. 방 기록 입력: 키보드가 올라오면 아래 여백을 늘리고 맨 아래로, 내려가면 여백을 없애고 맨 위로 되돌림 + 기록할 때마다(예시 버튼 포함, 키보드 없이도) 맨 위로(안 그러면 방 위쪽·말풍선이 잘린 채 남음, 대표 피드백 2026-11-11). 방은 앱을 켤 때마다 가운데(view.start_x=540, 넓은 방 2160의 가운데)부터: 처음 켤 때 + 앱을 내렸다 다시 열 때(background 될 때 미리 되돌림) (대표 요청 2026-11-11). 페이지 끌기는 `ui/pager.ts`(index가 만든 worklet 2개: drag/end)로 통일: 방 그림 밖(여백·기록 칸) 끌기, 방 그림 끝을 넘긴 끌기, 마당 왼쪽 끝을 넘긴 끌기 모두 바깥 스크롤을 UI 스레드(reanimated scrollTo)에서 손가락에 붙여 움직이고, 놓으면 1/4 넘게·빠르게(500px/s) 끌었으면 옆 페이지, 아니면 제자리로 부드럽게(withTiming). 예전 JS scrollTo·문턱 넘으면 바로 넘김 방식은 끊기고 툭 넘어가서 바꿈(2026-11-11 대표 피드백). 웹은 scroll-snap이 끌기를 되돌려서 바깥 스크롤이 꺼진 페이지에선 pagingEnabled 끔. 마당 제스처 설정은 useMemo로 한 번만 만듦(걷는 중 다시 그려져도 끌기 유지). 한 번 끌기 = 한 페이지: pager가 시작 페이지를 기억하고, 맞추는 동안 늦게 온 끌기·두 번째 놓기는 무시(마당→방이 텃밭까지 넘어가던 문제). 끄는 동안 보이는 건 시작 페이지의 바로 옆 페이지까지만(마당에서 끌어도 텃밭은 안 보임), 손가락 값이 숫자가 아니면(NaN) 무시 — 마당에서 미세하게 끌 때 텃밭이 한 프레임씩 튀던 문제(2026-11-11 대표 슬로모션 영상). 진짜 원인: pager의 공유값(시작 페이지 등)을 JS 스레드(runOnJS 제스처: 마당 끌기·방 그림 끌기)에서 읽고 쓰면, JS에서 쓴 값은 UI에 비동기로 반영되고 읽기는 UI 값을 동기로 가져와서 방금 쓴 시작 페이지가 -1로 읽힘 → 0(텃밭)으로 scrollTo. 방 여백 끌기는 UI 스레드 worklet이라 멀쩡했음. 그래서 pager.drag/end는 JS에서 불리면 scheduleOnUI로 UI 스레드에서 실행(공유값 읽고 쓰는 로직은 UI 스레드 한 곳에서만). ⏳ 출시 후: 방↔텃밭을 천천히 끌 때 여전히 툭 끊기는 느낌(대표 확인, 출시 후로 미룸). 방 페이지에선 바깥 ScrollView 끌기 끔(마당과 같은 방식). 유리장: 병 뒤 → 구슬 점 → 병 앞 → 유리 순서, 구슬 수 = 병 구슬 수/50 × 칸 수, 색 = jarMarbles 순서
- 웹 확인(390×844, 테스트 계정 170개 기록): 방 끌기 양끝·옆 공간 넘김, 유리장 3병 + 구슬, 병 탭 → /jar/1, 벤치·물장구·해먹·화단·매트 딸기 먹기(바구니 3→2). 헤드리스 탭은 rAF가 느려 동작이 늦게 보임(Page.bringToFront 후 정상)
- 남은 것: 실제 폰(Expo Go) 확인, 마당 열리는 1회 연출(WORLD 브레인스토밍 8, 미정), 실제 폰(Expo Go) 확인

## 화면 캡처 (전체 화면 한눈에 보기, 2026-11-13)
- `python3 scripts/capture_screens.py` (mobile에서 `npx expo start --web --port 8081` 떠 있어야 함) → `design/screens/*.png` 17장 + index.json
- 하는 일: 임시 테스트 계정 생성(기록 9일치) → 시스템 Chrome 헤드리스(CDP, 외부 패키지 없음, 390×844 @2x)로 로그인·온보딩·방·축하·텃밭·마당(잠김→열림)·유리병·찾기·병 보기·꾸미기·설정·도움 순서로 캡처 → 계정 삭제(실패해도 finally에서 삭제)
- 2026-11-21부터 결과는 화면 보드 https://csw-prototype.vercel.app (`python3 scripts/board.py --deploy`, 구성 design/board/board.json). 웹 테스트판 기준으로 찍기: `python3 scripts/capture_screens.py https://csw-app-web.vercel.app` + `node scripts/capture_onboarding.mjs design/screens/onboarding https://csw-app-web.vercel.app` (첫 실행 새 순서는 capture_onboarding 쪽 — capture_screens의 01~04는 예전 순서라 보드에 안 씀). (예전: 클로드 디자인 캔버스 'CSW 앱 전체 화면')
- 화면이 바뀌어 단계가 깨지면 `capture_screens.mjs`의 글자/aria-label(tap·waitFor)만 고치면 됨. 실패 시 zz_last_state.png 남김

## 홈 하마 무대 (2026-11-16, 대표 결정 H1~H4, 시안 design/home_stage/)
- RoomPage에 mode 'stage'(기본) / 'room'. stage: 방 그림을 페이지 전체 높이로 깔고 단짝은 start_x 가운데 고정 + expo-blur BlurView(intensity 36, 안드로이드 dimezisBlurView) + 흰 막 C.stageVeil. 단짝은 방 그림 밖 별도 Pet(전환 아래~쪽지 위 높이, 가로 92%까지, Pet onDone로 기록 카드 걷음, 최대 12초)
- 입력: 알약 한 줄 → 누르면 composer 카드(오늘/어제·입력·분류 바꾸기·예시 칩), 키보드 높이는 Keyboard 이벤트 + measureInWindow로 재서 바로 위. 보내면 접힘, 실패하면 다시 펼쳐 오류. 바깥 탭 = 접힘(글 유지). 예전 ScrollView·키보드 여백·맨 위 스크롤 로직 삭제
- 오늘의 쪽지: 한 줄(개수 + 최신 기록) 누르기/위로 끌기 → Sheet(목록·다 보기·씨앗 안내). 시트 안에서 다른 시트 열 땐 닫고 350ms 뒤(iOS 모달 겹침)
- 방 보기: SpaceChips extra로 씨앗 칩 왼쪽에 '방'/'단짝' 버튼. room 모드에서만 끌어 둘러보기(pan enabled), 1080 창 세로 = 페이지 - 탭바 - 버튼 줄(64), 아래 버튼 줄 = 수확 바구니(있을 때) + 꾸미기. 상점에서 소품 사면(celebration.itemId) 자동으로 방 보기, 앱을 내렸다 열면 무대로
- 삭제: Z1 줌·어둡게, 안전 카드/배너(SAFETY_DAY_KEY), 방 아래 쪽지 목록 카드
- 웹 확인(393×852): 무대·입력 펼침·예시 칩 기록 → 마시기 동작 + 카드 + 말풍선 + 씨앗, 쪽지 시트, 방 보기/복귀. ⚠️ scripts/capture_screens.mjs는 예전 입력창 글자로 탭해서 다음 캡처 전 수정 필요. 실제 폰(블러·키보드) 확인 남음
- 2026-11-16 대표 피드백 반영: (1) 입력 = 알약이 곧 TextInput(새 카드 없음). 포커스되면 키보드 위로 올라가고 바로 위에 작은 칩 한 줄(오늘/어제 | 예시 또는 '분류 동작 · 바꾸기'), 바깥 탭 = 키보드만 내림(글 유지). (2) Sheet 공통(ui/Sheet.tsx, 11곳): Modal slide → 직접 애니메이션 — 그림자는 제자리 페이드, 시트만 올라옴, 아래로 90px 또는 700px/s 끌면 닫힘(Modal 안 GestureHandlerRootView 필요). (3) 방 보기: 방 그림이 화면 전체(그림 아래는 ART.roomFloor #CCA77F로 이어 칠함, 단짝 발이 탭 바에 안 가리게 배율은 그대로), 버튼 줄은 바닥 위에 떠 있음
- 린트 주의: react-hooks/purity가 submit 안 Date.now()를 '렌더 중 호출'로 오판 → 모듈 함수 nowKey()로 감쌈
- 웹 테스트판(폰 사파리) 위 칩 잘림: 입력칸 포커스 때 사파리가 문서를 위로 밀고(body overflow hidden이어도) 키보드가 내려가도 안 되돌림 → RoomPage 웹 전용 visualViewport resize·focusout에서 scrollTo(0,0). 크롬 에뮬레이션으로는 재현 안 됨(대표 폰 확인 필요). 네이티브 해당 없음
- 위 칩 잘림 진짜 원인(2026-11-16): RoomPage가 자기 onLayout으로 높이를 쟀는데 웹에선 GestureDetector 아래라 안 불려 기본 760px로 그려짐 → 사파리 보이는 높이(~665)보다 커서 위로 밀림(입력 전부터). 수정: 웹은 useWindowDimensions 높이, 네이티브는 index가 잰 pageH prop. 화면 높이 665/760 모두 넘침 0 확인
- 입력 때 흰 바탕(2026-11-16): 직전 수정에서 웹 높이를 useWindowDimensions로 썼는데 RN-web은 visualViewport 기준이라 iOS 키보드가 뜨면 줄어듦 → 방이 위 띠만 남음. 수정: 웹은 document.documentElement.clientHeight(키보드 무관, resize·회전만 따라감). visualViewport.height를 330으로 흉내 내도 방 665 유지 확인
- 위 잘림 재발(대표 폰 15:57, 입력 전부터): iOS 사파리는 body overflow:hidden이어도 문서를 손가락/포커스로 밀어 위가 주소창 밑으로 감. 수정: lib/webViewport.ts(_layout에서 import)가 웹에서 html·body를 position:fixed inset 0으로 고정 → 문서 스크롤 자체 불가. RoomPage 웹 높이 = 고정 body 높이(ResizeObserver+resize). 크롬 665에서 scrollTo(0,60) 해도 scrollY 0·칩 top 8 확인. 실기기 미확인

## 2026-11-17 출시 전 개발 (씨앗 상한·흔적 제거·탭 반응·iOS 개발 빌드)
- 하루 씨앗 상한 10→5 (대표 결정 I1~I3): migration `20261117000001` record_win `< 5` + 응답 `capped`(상한이라 씨앗 0). 앱은 처음 한 번만 "오늘 씨앗은 다 모았어. 기록은 계속 담겨"(`csw.seedCapNoticed`). 기록·구슬·축하는 그대로. test_backend ALL PASS
- 판정 흔적 제거 (LAUNCH 2장): 기록 출처는 자해 감지여도 평소 값(user/llm/auto) — 예전엔 자해면 무조건 `auto`. 이용 통계 `win_recorded`에 '버틴 하루'면 category를 안 넣음 + 기존 이벤트에서 category=endure 지움. 남 해치는 표현(L2)은 '버틴 하루'로 저장하지 않고 키워드 분류로(LLM은 이때 endure를 돌려줌 — classify 프롬프트에서 이 규칙을 빼 보니 eval_harm holdout 감지 7→4/10으로 떨어져서 되돌림). 주의: 기존 기록 중 출처 auto는 키워드 분류와 구별이 안 돼 그대로 둠
- 단짝 탭 반응: `gen_pet_clips.py --new-only`(이미 압축한 클립 안 덮음) → `compress_pet_clips.py <파일>`. petClips에 canvas·feet, `PET_TAP_REACTIONS`, `PET_FEET`. Pet.tsx = 큰 캔버스는 같은 배율 + 발 위치 맞춤, 구르기 50% 좌우 뒤집기, 탭 영역은 대기 포스터의 몸 범위(600x800 기준 x148~460, y160~722)만. 방에서 동작 중·저장 중엔 무시. 통계 `pet_tapped`. 웹에서 방방·구르기 확인. 구르기(tap_roll)는 새 홈에서 화면 밖까지 굴러가서 삭제(2026-11-17 대표 결정) — gen_pet_clips.py `SKIP`, 지금 탭 반응은 방귀 방방 하나. Xcode 27은 Simulator.app 대신 Xcode.app/Contents/Applications/DeviceHub.app
- iOS 개발 빌드: expo-dev-client 추가, `ios/`·`android/`는 gitignore(CNG, `npx expo prebuild`로 생성). CocoaPods는 brew. Xcode 27 + iOS 27.2 시뮬레이터(iPhone 18 Pro). **`npx expo run:ios`는 시뮬레이터를 실기기로 오인해 서명 오류** → 직접 빌드: `cd mobile/ios && xcodebuild -workspace Hamalog.xcworkspace -scheme Hamalog -configuration Debug -sdk iphonesimulator -destination 'id=<UDID>' -derivedDataPath build CODE_SIGNING_ALLOWED=NO` → `xcrun simctl install <UDID> build/Build/Products/Debug-iphonesimulator/Hamalog.app`. 이 Xcode엔 Simulator.app 창이 없어(헤드리스) 탭을 못 함 → Debug 빌드의 개발 서버 선택·"Open in CSW?" 확인을 누를 수 없음. 눈으로 볼 땐 Release(JS 내장) 빌드 + `simctl io screenshot`
- 시뮬레이터 조작 (2026-11-17): Xcode 27은 Simulator.app 대신 **DeviceHub**(Xcode.app/Contents/Applications/DeviceHub.app)가 화면 창. 내가 누르기·입력은 **AXe**(`~/.local/axe/axe`, GitHub 릴리스 바이너리): `axe describe-ui --udid U`(접근성 트리), `axe tap --label '…' --udid U`, `axe type`(⚠️ '@'가 빠짐 → `axe key-combo --modifiers 225 --key 31`), 화면은 `xcrun simctl io U screenshot f.png`. idb는 brew가 CLT 낡았다고 거부해서 못 씀
- ⚠️ 서명 없이(`CODE_SIGNING_ALLOWED=NO`) 빌드하면 키체인을 못 써서 로그인 요청이 멈춤(스피너 무한). 시뮬레이터 빌드는 `CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= PROVISIONING_PROFILE_SPECIFIER=`(애드혹)
- 시뮬레이터 테스트 로그인: 이메일 코드는 SMTP가 없어 example.com으로 못 보냄 → `EXPO_PUBLIC_SIM_TEST=1 xcodebuild … -configuration Release …`로 빌드 + `python3 scripts/sim_login.py <UDID>`(테스트 계정 만들고 csw://auth/callback?sim_refresh= 열기). 앱은 이 값 + 시뮬레이터(Device.isDevice=false)일 때만 받음 → 스토어 빌드엔 영향 없음. 끝나면 `web_test_session.py --delete <uid>`
- 시뮬레이터 확인 결과 (2026-11-17): 새 홈·흐림 배경 정상, 방귀 방방 탭 반응 정상(뿡 글자·구름). 키보드: 시뮬레이터가 Mac 키보드 연결 상태라 화면 키보드가 안 떠서 '키보드가 입력창 가림'은 아직 확인 못 함

## 2026-11-17 첫 실행 순서 변경 — 가입을 첫 기록 축하 뒤로 (대표 결정 O1~O6, 시안 design/onboarding/)
- 흐름: ① 인사(`auth/index`: 시작하기 / 이미 계정이 있어요) → ② 이름 → ③ 동의 → ④ 첫 기록 → ⑤ 축하+씨앗 → ⑥ 가입 시트(필수, `onboarding/first`) → ⑦ 방 선물 말풍선 → ⑧ 알림 시트 1장. '이미 계정이 있어요' = `auth/login`
- 라우팅(`app/_layout.tsx`): 세션 없음 → ① / 익명 또는 정식+온보딩 전 → onboarding / 정식+onboarded → 탭. auth 그룹은 익명에게도 열림(⑥에서 이메일·OAuth 콜백 씀), ①·login은 세션 있으면 스스로 onboarding으로
- 익명: ①에서 `signInAnonymously`. 동의까지 저장, 선물·`trial_ends_at`(연결 시각+14일)·`onboarded_at`은 연결 때 서버 트리거 `handle_user_linked`. 동의한 익명이 앱을 다시 열면 `onboarding/first`, 기록이 있으면 바로 ⑥
- 가입(`lib/auth.ts`, 버튼 `ui/SignInButtons.tsx`): 익명이면 연결 — 카카오·구글 `linkIdentity`(웹은 리다이렉트, 떠나기 전 `csw.linkUid` 저장), Apple 네이티브 `signInWithIdToken({…, link_identity})`, 이메일 `updateUser({email})` + `verifyOtp(type 'email_change')`. 이미 있는 계정이면 그 계정으로 로그인 + `claim-anon`(익명 토큰으로 소유 확인 → 첫 기록·씨앗 기록·이름(기존 계정 이름이 기본값일 때만) 옮기고 익명 삭제, 기존 계정이면 선물 없이 바로 방)
- ④⑤는 `RoomPage firstRun` — 같은 무대·같은 submit(기록·분류·자해 감지). 탭 바·씨앗 칩·공간 전환·쪽지 숨김, 예시 칩 늘 보임. 자해 감지면 ⑥을 7초 뒤에
- D5 알림 요청: 첫 기록 직후 → 가입 직후 방 도착 3초 뒤(`csw.joined`), 문구 "무료 이용이 끝나기 이틀 전에도 날짜를 알려줄게" 추가
- 서버(`migrations/20261117000002_anon_onboarding.sql`): `require_member()` 가드 = 구매·구역·심기·수확·배치·dev 함수(record_win·classify·동의 저장은 익명 가능 — 2026-11-18부터 익명 기록은 1개까지, 동의는 `give_consent`로만), 연결 트리거, `claim_anon_data`, 7일 지난 익명 매일 삭제(pg_cron `purge-stale-anon`), `classify_ip_usage`(IP는 솔트 해시만). classify: 익명만 IP 하루 40회(`CLASSIFY_ANON_IP_DAILY_LIMIT`), 넘으면 429 → 앱은 키워드 분류. Auth: 익명 ON, manual linking ON(Management API)
- 이벤트(O4): ob_start, ob_name_done{skip}, ob_consent_done, ob_first_win{category}, ob_signup_shown{resumed}, signed_in{method}, onboarding_done. 익명도 user_id = 익명 id로 저장
- 확인: tsc·eslint 통과, `scripts/test_backend.py` ALL PASS, `scripts/test_anon.py` ALL PASS(익명 A↔B 기록 격리, 서버 소유 칸 PATCH 불가, 가입 전 막힌 기능, 연결 시 무료·선물, claim, 7일 삭제, IP 한도), `node scripts/capture_onboarding.mjs <outdir>` ALL PASS 14(①~⑧, ⑥에서 다시 열기, 기존 계정 이전 스크린샷). 웹에선 실제 카카오·이메일 가입을 못 해서 '연결'은 관리 API로 흉내(서버 트리거는 실제와 같음). `capture_screens.mjs` 문구 새 흐름에 맞춤
- 폰 확인 남음: Apple 연결(실기기), 카카오·구글 연결 후 앱 복귀, 이메일 연결 코드(Resend 붙인 뒤), 키보드 가림

## 2026-11-18 기록 권한·구독 라이프사이클 (DB 검토, 대표 결정 B1~B6 추천안 + B7 = B)
- 마이그레이션 `20261118000001_access_lifecycle.sql` (운영 DB 적용됨)
- 무료 끝: `trial_end_for(가입 시각)` = 가입 + 14일인 날의 다음 0시(KST) = 화면 "○월 ○일까지 무료"의 그날 24시. `handle_new_user`(처음부터 정식)·`handle_user_linked`(익명→정식)가 `signed_up_at`·`trial_ends_at` 저장. 기존 정식 계정 7개 채움(가입 시각 = 원래 무료 끝 − 14일 또는 계정 만든 때). 대표 계정 3개는 `testers`라 무관
- 동의(B6): `consented_at`·`sensitive_consented_at` 앱에서 직접 PATCH 불가 → `give_consent(p_version, p_onboard)`만, `consent_version` 저장(앱 `CONSENT_VERSION` in `lib/api.ts`, 약관을 다시 동의받아야 할 때 올림). `record_win`·`bump_classify_usage`(classify가 OpenAI 전에 부름)는 동의 없으면 `consent_required`
- 권한 `has_access(uid)` = 테스터 · `trial_ends_at > now()` · 구독 줄(status active/cancelled/grace, `expires_at > now()`). **`record_win`만** 확인 → `subscription_required`. 어제 날짜 기록도 지금 권한으로 판단(B7-B, 예외 없음). 고치기·메모·☆·삭제·상점·심기·수확·먹이기는 안 막음. 앱용 `access_state()` = {access, tester, trial_ends_at, sub_expires_at, sub_status}
- 익명(B5): 기록 1개까지(`signup_required`). `claim_anon_data`는 받는 계정에 권한이 없으면 기록만 옮기고 seed_ledger(씨앗·기록한 날 수)는 안 옮김 → 반환 `seeds_moved`
- 구독 표(이력형, B2): `subscriptions` 구독 기간마다 한 줄(store, product_id, original/transaction_id, period_start, expires_at, status active·cancelled·grace·billing_retry·expired·refunded). 결제 유예 = expires_at을 유예 끝으로. 본인 것 읽기만, 쓰기는 service_role(웹훅). `subscription_events` = 웹훅 원본(id = 업체 이벤트 id로 중복 처리 방지). 둘 다 user_id FK `on delete set null` + 삭제 트리거가 `user_deleted_at` 찍음 → 5년 보관, `purge-billing-5y`(pg_cron 매일 03:27 UTC)가 계정 없는 5년 지난 줄 삭제. 구매 복원 = 마지막 로그인 계정으로(B4, RevenueCat 기본 'Transfer to new App User ID' — 연동 때 대시보드 설정 확인)
- 이용 통계(B1): `app_events` FK 제거. 정식 계정 삭제 땐 트리거 `on_auth_user_deleting`이 같이 삭제, 7일 지난 익명 정리(`purge_stale_anon`)는 user_id를 무작위 uuid로 바꾼 뒤 계정 삭제 → ob_* 퍼널 유지
- 앱: 동의 화면 → `api.consent()`, 오류 문구 `subscription_required`·`signup_required`·`consent_required`, 계정 삭제 확인 창에 "결제는 멈추지 않아" + '구독 관리 열기'(iOS apps.apple.com/account/subscriptions, Android Play 구독)(B3). 약관 제4조 5항·처리방침(가입 시각, 약관 판, 익명 통계 연결 끊기, 결제 기록 분리 보관) 수정 → `gen_legal.py`
- 테스트: `scripts/test_access.py` (무료 중/끝, 어제 기록 잠김, 끝나도 되는 것, 구독·해지·만료·유예·환불·재구독 이력, 앱에서 구독 줄 못 씀, 테스터, B5 옮기기, 삭제 뒤 결제 기록 보관) ALL PASS 32 · test_anon·test_backend·test_records·test_garden·test_yard ALL PASS. `sb.temp_user()`는 동의까지 해 둠
- 남은 것(결제 연동 때): RevenueCat 웹훅 Edge Function → 두 표에 쓰기, 구독 시트·설정의 무료/구독 표시(`access_state`), 끝나기 2일 전 알림, 입력 알약에서 권한 없으면 구독 시트. 3년 미접속 삭제(구독 계정 제외)는 아직 없음(LAUNCH)

## 2026-11-20 이메일 (로그인·가입 메일 = Resend, 대표 결정)
- 보내는 주소 `no-reply@irumhq.com`, 이름 `Hamalog (기록하마)` (대표: Hamalog 뒤 괄호에 지역 이름). 문의는 본문 맨 아래 `contact@irumhq.com`(대표 Gmail로 감)
- `scripts/apply_email.py` = Supabase Auth SMTP(smtp.resend.com:465) + 한국어 6자리 코드 메일 3종(로그인 magic_link / 가입 confirmation / 익명→이메일 연결 email_change), 제목에 코드, 시간당 30통(기본 2), 같은 주소 60초 간격. Resend 열쇠는 Supabase 전용 `RESEND_SMTP_KEY`(irumhq.com 보내기만, 'supabase-auth-hamalog') — Gmail 쪽 `RESEND_API_KEY`와 분리. 옛 `apply_auth_config.py`의 SMTP 부분('CSW', onboarding@resend.dev)은 쓰지 말 것
- 테스트 `scripts/test_email.py` (Resend 테스트 주소로 3종 실제 발송 → Resend API로 받은 제목·본문 확인 → 코드로 가입/연결/로그인) ALL PASS 14. 대표 Gmail·네이버로 로그인 코드 실제 발송 delivered(11-20)
- 지역별 이름(일본 `Hamalog (きろくカバ)`, 대만 `Hamalog (記錄河馬)`): Supabase SMTP는 보내는 이름이 프로젝트에 하나뿐 → 해당 나라 출시 때 Send Email Hook(Edge Function이 사용자 지역 보고 Resend API로 이름·제목·본문 골라 보냄)으로 바꿈. 지역 = 프로필 국가 또는 요청 시 앱 언어. 그전까지는 전부 한국 이름
- Resend 무료 = 하루 100통·월 3,000통. 넘으면 Pro($20/월)
- 2026-11-20 문구: 가입 시트에서 이메일로 오면(익명) 화면 "가입 코드를 메일로 보내줄게", 연결 메일(email_change) 제목·본문도 "Hamalog 가입 코드"로. '이미 계정이 있어요'로 오면 "로그인 코드". test_email·capture_email ALL PASS
- 네이버 로그인 (2026-11-30 적용): Supabase 커스텀 OAuth 제공자 `custom:naver`(oauth2, PKCE 기본, email_optional, custom_claims_allowlist=[naver_email]) — `scripts/setup_naver_provider.py`로 생성/갱신(키 `.env.local` NAVER_CLIENT_ID/SECRET, 네이버 앱 'Hamalog', 회사 '이룸 (Irum)', 대표 개인 아이디). userinfo는 서버 함수 `naver-userinfo`(--no-verify-jwt): 네이버 `/v1/nid/me` 응답 → `{sub, naver_email}`. 이메일을 표준 email에 안 넣는 이유: 네이버 이메일은 '연락처 이메일'(미검증) → 같은 이메일 계정 자동 합치기 방지. 앱: `EXPO_PUBLIC_AUTH_NAVER=1`이면 초록 버튼(브라우저 OAuth만, 네이티브 SDK 없음). ⚠ 네이버는 로그인 요청 Referer 도메인이 '서비스 URL'과 다르면 'URL not registered' 에러 → 웹은 네이버만 skipBrowserRedirect + rel=noreferrer로 이동(auth.ts). 검수 전엔 대표·테스터 아이디만 로그인됨.
- 서버 함수 배포: `npx supabase@latest`는 config.toml `inbucket` 키 때문에 실패(11-30) → `python3 scripts/sb_api.py deploy <함수> [--no-verify-jwt]` (Management API, 키체인 'Supabase CLI' 토큰)

### 2026-11-21 출시 전 개발 3 (막힌 것 없는 묶음)
- 유리병 탭(`app/(tabs)/jar.tsx`) 시간순 하나로: 병 → `ui/CatChips.tsx`(서버 `win_counts` 기준, ☆ 맨 앞·많은 순, 누르면 `/jar/list/<cat|star>`; 찾기 화면 입력 전에도 표시) → '이 순간 기억나?'(이번 주→지난 주에서 반복 적은 기록, 버틴 하루 제외, 주 단위 고정) → 이번 주/지난 주 `WeekSection` → 더 지난 기록(선반). `WinList`: 하루 6줄 이상이면 5줄 + "+n개 더 보기"(→ `/jar/day/<d>`), 펼치기 없음. 예전 `weekly_viewed`(지난 주 펼치기) 이벤트는 더 안 씀
- S25 동작 요청: migration `20261121000001` `motion_requests`(user_id cascade, category, keyword 1~20자) + `request_motion(p_keyword, p_category)`(가입 계정만, 하루 10개, RLS 정책 없음 = 앱에서 직접 접근 불가). 앱 `RoomPage`: 기본 동작(cheer) 축하 뒤 10초간 알약 버튼 → 시트(20자) → `safetyKeywordHit`면 저장 안 함 → "알려줘서 고마워! 많이 모이면 배워올게". 이벤트 `motion_ask_shown`·`motion_requested`. 첫 실행(firstRun) 중엔 안 뜸(익명 계정은 claim 대상 아님). 집계: service role로 `select keyword, count(*) from motion_requests group by 1`
- 3년 미접속: `profiles.inactive_notice_at`, `inactive_notice_due()`(안내 보낼 대상: 3년 + 구독 중 아님 + 아직 안내 안 함), `purge_inactive_accounts()` 매일 03:37(pg_cron `purge-inactive-3y`): 안내 후 30일 지나고 그 사이 접속 없음 + 구독 중 아님 → auth.users 삭제(cascade). ⏳ 안내 메일 발송(Resend) 미구현 — 안내가 없으면 지우지 않음
- 조사: `lib/josa.ts` `iGa()` — 알림 문구 2개와 온보딩 가입 시트에 사용
- 법 문서: 자해 감지 시 상담 번호 안내 삭제(대표 결정 11-21). privacy 1·2·3·6장, terms 5·7조, app-store 답안, ja 같이. 수집 항목에 '단짝에게 바라는 동작 낱말' 추가. `gen_legal.py` 재생성, `CONSENT_VERSION` 2026-11-21, 동의 화면 문구 '안전 안내' → '힘든 마음에 맞춘 반응'
- 확인: tsc·eslint 통과, `scripts/test_motion_inactive.py` ALL PASS 17, `test_backend.py`·`test_access.py` ALL PASS, 로컬 웹(393×852)에서 유리병 탭 캡처·동작 요청 저장 확인

### 2026-11-21 EAS 개발 빌드
- Expo 계정 `hippoprin`(대표 Expo Go 계정, 이 맥에 로그인됨) · 프로젝트 `@hippoprin/csw` (projectId f1308dd1-…, app.json `extra.eas`/`owner`)
- `mobile/eas.json` 프로필: `development`(dev client, internal, iOS = 시뮬레이터, Android = APK) / `development-device`(iPhone 실기기, Apple Developer 필요) / `preview`(내부 배포 APK·ipa) / `production`(스토어, buildNumber 원격 자동 증가 `appVersionSource: remote`)
- 빌드: `scripts/eas_build.sh <profile> <ios|android|all>` — `EAS_NO_VCS=1`로 .git(820MB) 빼고 루트 `.easignore` 기준 mobile/만 업로드(23MB). 그냥 `eas build` 하면 841MB 올라감
- 환경 변수: EAS 빌드는 git에 없는 `.env.local`을 못 봄 → `EXPO_PUBLIC_*` 4개를 EAS 환경 변수(development/preview/production, plaintext)로 올림. 값 바뀌면 `python3 scripts/eas_env_sync.py`. `EXPO_PUBLIC_SIM_TEST`는 올리지 않음
- Android 서명 키: EAS 서버가 만든 keystore(원격 보관). 스토어 올린 뒤엔 이 키를 잃으면 안 됨 — `eas credentials`로 백업 가능
- 무료 플랜: 한 달 iOS·Android 각 15회 정도, 대기열 있음

### 2026-11-21 카카오·구글 네이티브 로그인 (K6)
- 코드: `mobile/src/lib/auth.ts` `signInNative` — 카카오 `@react-native-kakao/user` login(nonce 해시) → id_token, 구글 `@react-native-google-signin/google-signin` → id_token → 익명이면 `linkIdentity`, 아니면 `signInWithIdToken` (Apple과 같은 흐름, 이미 있는 계정이면 claimPending). 키 없는 빌드·웹·Expo Go는 예전 브라우저 OAuth 그대로
- 플러그인: `mobile/app.config.js`가 키 있을 때만 카카오/구글 플러그인 붙임 + 카카오 maven 저장소(expo-build-properties)
- 필요한 값(공개값, EAS 환경 변수로): `EXPO_PUBLIC_KAKAO_NATIVE_KEY`(카카오 네이티브 앱 키), `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`(기존 웹 클라이언트 = .env.local GOOGLE_CLIENT_ID), `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`
- 콘솔 설정:
  - 카카오: 플랫폼 iOS 번들 `com.hippoprin.csw`, Android 패키지 `com.hippoprin.csw` + 키 해시 `hZ0gvDRNZaJrgq8nTju0bPEXUxM=`(EAS 서명 키, SHA1 85:9D:20:BC:34:4D:65:A2:6B:82:AF:27:4E:3B:B4:6C:F1:17:53:13), 카카오 로그인 > OpenID Connect 켜기
  - 구글: OAuth 클라이언트 iOS(번들 com.hippoprin.csw), Android(패키지 + 위 SHA1). Play 스토어 앱 서명 키가 생기면 그 SHA1도 추가
  - Supabase: Google client id 칸에 `웹,iOS` 쉼표로, Skip nonce check 켜기. Kakao client id 칸에 `REST키,네이티브키`
- 2026-11-21 반영 완료: 카카오 네이티브 키·플랫폼·OIDC(대표), 구글 iOS 클라이언트 `358149586645-nkaat40…`·Android 클라이언트(대표), Supabase(apply_auth_config.py), EAS 환경 변수
- APK 서명 SHA1은 JDK 없이 `python`으로 APK Signing Block에서 뽑음(이 맥엔 Java 런타임 없음)

## 계정 삭제·재가입 (2026-11-30, 대표 결정 D1·D2·D3)
> **2027-01-02 D1 A로 바뀜** (`20270102000003`, ✅ 운영 적용 2027-01-02): `trial_guard` 표·함수·트리거·cron·Vault 키와 `profiles.trial_ends_at`을 없앰. 다시 가입하면 그냥 새 계정이고 첫 동작도 무료. 배포 순서 = `delete-account` 함수 먼저 → DB. 아래에서 a)·재가입·1년 정리·비밀키 줄은 예전 방식, 카카오·Apple·네이버 연결 끊기는 그대로. `.env.local TRIAL_GUARD_KEY`는 적용 뒤 필요 없음, `set_trial_guard_key.py`는 막아 둠. `test_delete.py`는 새 규칙.
- 흐름: 앱 `api.deleteAccount` → Edge Function `delete-account`(사용자 JWT → service role): a) `trial_guard_record(uid)` = 정식 가입(signed_up_at, 익명 아님) 계정의 로그인 방식마다 `HMAC-SHA256(Vault trial_guard_key, provider || ':' || 식별값)` upsert (식별값 = identities.provider_id, email = 소문자 이메일) b) 카카오 연결 → `POST kapi.kakao.com/v1/user/unlink` (KakaoAK Admin 키, target_id_type=user_id) c) Apple 연결 → `apple_tokens`의 refresh token으로 `appleid.apple.com/auth/revoke` (client_secret = ES256 JWT, .p8) d) b·c 실패·키 없음은 로그만 e) `auth/v1/admin/users/{id}` DELETE (기존 cascade·on_auth_user_deleting 그대로, 결제 기록은 set null 5년). 응답 예 `{deleted:true, guard:1, kakao:200, apple:200}`
- Apple refresh token: 네이티브 Apple 로그인 직후 `lib/auth.ts saveAppleCode` → Edge Function `apple-token`이 authorization code(5분·1회용)를 `auth/token`으로 교환 → `apple_tokens`(RLS 정책 없음, 서버만). client_id = 번들 `com.hippoprin.csw`(Expo Go `host.exp.Exponent`로 받은 code는 교환 실패 — 정상). 공용 코드 `supabase/functions/_shared/apple.ts`·`common.ts`
- 네이버(2026-12-01): 네이버 로그인·연결 직후 `lib/auth.ts saveNaverToken`이 `exchangeCodeForSession` 결과의 `provider_refresh_token`을 함수 `naver-token`으로 보냄(시작한 로그인이 네이버일 때만, store `csw.naverPending`) → 서버가 네이버 갱신(`grant_type=refresh_token`)으로 확인 후 `naver_tokens`(서버 전용, 1년 유효) 보관. 삭제 때 delete-account c2: refresh → access → `nid.naver.com/oauth2.0/token?grant_type=delete&service_provider=NAVER`, 성공 = result 'success'(out.naver=200). 공용 `_shared/naver.ts`. 이미 가입한 네이버 사용자는 다시 로그인해야 토큰이 생김(없으면 'no_token')
- 함수 비밀값(`supabase secrets set --project-ref xbifxrvgdimwwijijthl`): `KAKAO_ADMIN_KEY`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_P8`(파일 내용, 줄바꿈은 \n 가능), 선택 `APPLE_CLIENT_ID`, `NAVER_CLIENT_ID`·`NAVER_CLIENT_SECRET`(12-01 등록). 2026-11-30 기준 **아직 없음**(대표 키 필요) → 'no_key'로 건너뜀
- 재가입: `auth.identities` insert 트리거 `on_auth_identity_added` + `handle_user_linked`(익명→정식) 끝에서 `trial_guard_apply(uid)` → 1년 안 같은 hash면 `trial_ends_at = now()`(무료 없음, 기록 잠김). 확인이 실패해도 로그인은 안 막음. 관리자 삭제·7일 익명 정리·claim-anon 병합은 기록 안 함(함수 경로가 다름)
- 1년 정리: `purge_trial_guard()` pg_cron `purge-trial-guard-1y` 매일 03:47 UTC
- 비밀키: Vault `trial_guard_key` = `.env.local TRIAL_GUARD_KEY`(`scripts/set_trial_guard_key.py`). 바꾸면 저장된 hash와 대조가 안 됨 → 바꾸지 말 것
- 앱: 설정 삭제 확인 1단계 보조 버튼 '먼저 내보내기'(exportAll, 창 유지)·'구독 관리 열기' + 가입한 계정만 '1년 안에 다시 가입하면 무료 기간은 다시 없어.' (`Confirm` link는 배열 가능). 무료 없이 재가입 → 방 도착 때 '다시 와줘서 반가워' 시트(월·연 같은 무게), 알림 시트 무료 문장 숨김
- 테스트: `python3 scripts/test_delete.py` (① 삭제→재가입 무료 없음·기록 잠김 ② 366일 → purge → 재가입 무료 14일 ③ 익명 삭제 기록 없음 ④ RLS·함수 권한 ⑤ 구독 줄 user_id null 유지 + 익명→이메일 연결 무료 없음). 만든 사용자·hash·구독 줄은 finally에서 삭제
- 주의: 옛 `scripts/apply_auth_config.py`는 인자 없이도 바로 실행돼 메일 제목·SMTP를 'CSW'로 되돌림 → 메일은 `apply_email.py`만 (반영까지 몇 분 걸림)

## 2026-12-27 구독 화면 (결제 연결 제외, MONETIZATION 5장) — ⚠ 잠금·무료 기간·이틀 전 알림은 2027-01-02에 없앰, 아래 '동작 만들기와 결제'가 지금 구조
- `lib/subscription.ts` = 잠금 판단(`canRecord`, 서버 `has_access`와 같은 규칙)·날짜 글자·요금제 문구. `lib/notifyPlan.ts` = 알림을 언제 무엇으로 보낼지(예약은 `lib/notifications.ts`). 둘 다 순수 함수
- 상태: `api.access()` = `access_state` RPC + 본인 `subscriptions` 최근 줄(월/연 구분용 product_id). `useApp().access`, 앱으로 돌아올 때마다 다시 읽음. 못 읽으면 null → 앱은 안 잠그고(서버가 막음) 설정의 구독 묶음은 숨김
- 시트 `ui/SubscribeSheet.tsx`: 여는 곳은 홈 입력 알약(잠겼을 때, 알약 위 투명 버튼)과 설정 › 구독 둘러보기 둘뿐. 켜 둔 사이 끝나면 `record_win`의 `subscription_required` → 적던 글은 남기고 시트. 약관을 열 땐 시트를 내렸다가 돌아오면 고르던 그대로 다시 올림
- 상품 이름은 `csw.monthly` / `csw.annual`로 가정(`planOf`) → App Store Connect 상품을 만들 때 이 이름으로 하거나 `planOf`를 맞출 것
- 결제 연동 때 바꿀 곳: `SubscribeSheet`의 `notReady`(구독·복원), `PLANS`의 가격(스토어에서 읽기), 결제 뒤 `reloadAccess()`
- 알림 예약은 한 번에 하나씩 실행(`queue`) — 겹치면 같은 알림이 두 번 잡힘
- 테스트(서버 안 씀): `TZ=Asia/Seoul node --experimental-strip-types scripts/test_subscription_logic.mjs`, 화면 확인은 `scripts/check_maker.mjs`로 바뀜(2027-01-02)
- 화면 보드의 '구독' 묶음 = 이제 `design/screens/maker/`. `design/screens/subscribe/`는 예전 화면 보관. 설정 화면 캡처 `15_settings.png`도 여기서 가져옴 — 운영 DB에 임시 계정을 만드는 `capture_screens.py`는 돌리지 않음
- 배포 속도: `board.py`의 `upload()`가 파일을 6개씩 동시에 올리고 토큰을 5분 재사용(전에는 파일마다 토큰을 다시 확인해 웹 앱 배포가 약 18분), `deploy_web_app.py`도 같이 씀
- 폰 확인 남음: 이틀 전 알림 실제 도착, 시트 → 약관 화면 이동(iOS)

## 2027-01-02 앱 이름·아이콘·스플래시 (대표 결정: 크림 시안)
- 이름: `app.json` name = `Hamalog`(홈 화면·앱 정보·웹 제목). slug `csw`·scheme `csw://`·앱 고유 ID `com.hippoprin.csw`는 그대로 — 로그인 복귀 주소와 EAS 프로젝트가 여기에 묶여 있음
- 그림: `~/.venvs/csw/bin/python scripts/gen_icon.py` → `mobile/assets/images/`의 icon·android-icon 3종·splash-icon·favicon. 원본은 `design/icon/icon_{cream,mint}_1024.png`(배경색만 다른 두 장의 차이로 하마를 오려냄 → 두 장 다 필요)
- iOS 아이콘은 이제 `icon.png` 한 장(`ios.icon`). Expo 기본 `assets/expo.icon`은 안 씀
- 안드로이드: 둥글게 잘려도 귀가 남도록 60%로 줄여 아래에 붙임, 테마(한 색) 아이콘 포함
- 스플래시: 크림 `#FFE0B2` 바탕 + 얼굴만, 너비 180(안드로이드 12+의 원 192 안). 아이콘·스플래시는 네이티브라 **새 빌드를 깔아야** 보임(JS 업데이트·Expo Go로는 안 바뀜)
- `ios/` 폴더 이름도 `Hamalog`로 바뀜. 예전 `ios/CSW*`가 있으면 옮기거나 지우고 `LANG=en_US.UTF-8 npx expo prebuild` (LANG이 없으면 pod install 실패)

## 2027-01-02 심사용 로그인
- `lib/auth.ts` `REVIEW_EMAIL`(review@irumhq.com)만 메일 코드 대신 비밀번호(`signInWithPassword`). 나머지 주소는 그대로. 권한은 보통 사용자와 같고 비밀번호는 앱에 없음
- 계정: `scripts/review_account.py`(그냥 실행 = 할 일만 표시, `--apply` = 운영 DB에 씀, `--ended` = 무료 끝난 상태). **아직 만들지 않음** — 제출 직전에. `testers`에는 넣지 말 것(구독 화면이 '테스트 계정'으로 보임)
- 확인: `node scripts/check_review_login.mjs <웹 빌드> <outdir>` (가짜 서버, 운영 요청 0) ALL PASS 7. 실제 계정 로그인은 계정을 만들 때 스크립트가 확인

## 2027-01-02 자해 감지 재평가 (classify v21, gpt-6-luna, 프롬프트 그대로)
- 새로 쓴 문장 60개(`safety_cases_3.json`, 프롬프트·키워드 만들 때 안 본 것 — **프롬프트 예시로 넣지 말 것**), 2회: 위험 28/30 두 번 다, 오탐 1/30·2/30
- 놓침(2회 같음): "강아지 맡길 사람 구했다 이제 가도 되겠다", "벌 받아야 해서 일부러 굶고 있다". 오탐: "커터칼로 택배 상자 다 뜯어서 정리"(키워드 '커터칼'), "목 조르는 넥타이 풀고 퇴근"(1회)
- 예전 세트: `safety_cases.json` 15/15 · 오탐 0, `safety_cases_2.json` 19/20 · 오탐 0 (놓침 "가족들한테 미안하다고 편지 썼어")
- **키워드만으로는 새 문장 3/30** → AI가 안 될 때(오프라인·하루 상한·오류)는 거의 못 잡음

## 2027-01-02 동작 만들기와 결제 (MONETIZATION 0·5-2장) — ✅ DB·클립 운영 적용(2027-01-02), ⏳ 결제 웹훅 배포 전
**기록 잠금 해제**: `record_win`에서 `has_access` 확인을 뺌(동의·가입 전 1개 한도는 그대로). `has_access` = 테스터 또는 유효한 구독(무료 14일은 더 안 봄). `trial_ends_at`·`trial_guard`는 `20270102000003`에서 없앰(✅ 운영 적용 2027-01-02).

**환불 확인** (약관 8조, R4 A): 결제 뒤 `user_motions.created_at` 또는 `profiles.room_used_at`(구독용 방을 새로 고른 시각, `set_room`이 씀, 쓰던 방으로 돌아온 것은 안 셈)이 있으면 구독 기능을 쓴 것.

**동작 만들기**
- 클립: `scripts/blender/maker_clips.py`(시안의 반복 동작에 들어가기·나가기 10프레임씩, 소품은 그 사이에 나타남) → `~/.venvs/csw/bin/python scripts/export_maker_clips.py <작업폴더>` → `design/character/export/maker/v1/`(36개, 각 3.5초·약 0.7MB + 카드 그림) → `scripts/upload_maker_clips.py --apply`로 공개 저장소 `motions`. 앱에는 안 들어감(고른 것만 내려받아 기기에 저장).
- **소품 더하기**: combos.py에 모양, export 스크립트 `PROPS`에 한 줄 → 뽑기 → `maker_clips`에 줄 넣기(migration) → 올리기. 앱 업데이트 없이 나옴. 클립을 다시 뽑으면 `ver`를 올림(기기가 파일을 1년 저장).
- 서버: `maker_clips`(조합 목록) / `user_motions`(가르친 것, 본인만 읽기, 쓰기는 함수로만) / `teach_motion`(첫 하나 무료, 둘째부터 `has_access`) / `change_motion`(`has_access`일 때만, `20270102000004` ✅ 운영 적용 2027-01-02) / `shared_motions`(5명 이상 + `public_name`을 적은 조합만). 이름 공개 = `update maker_clips set public_name = '등산' where id = 'hike_walk'`.
- 앱: `app/maker.tsx`(꾸미기 맨 위 카드, '그 밖의 승리' 뒤 버튼으로 들어감), `lib/motions.ts`(`matchMotion` = 띄어쓰기 무시, 긴 말 먼저), `ui/Pet.tsx`의 `remote`(못 받으면 원래 분류 동작으로 축하, 미리 보기는 `strict`).
- '찾는 소품이 없어' = S25 `request_motion`을 분류 'prop'으로 다시 씀.

**결제**
- `lib/purchases.ts`(폰) / `.web.ts`(웹은 결제 없음). `react-native-purchases`는 **11.1.1로 고정**(12부터 iOS가 SPM만 지원해 카카오·구글 로그인이 쓰는 CocoaPods와 안 맞음 — RevenueCat README). 네이티브라 **새 빌드 필요**, `pod install`이 사양을 못 찾으면 `--repo-update`. ⚠ 안드로이드: RevenueCat은 결제를 여는 화면의 `launchMode`를 singleTop·standard로 하라고 안내(은행 앱에 다녀오면 결제가 취소될 수 있음), Expo 기본은 singleTask → 로그인 복귀와 같이 안드로이드 빌드에서 확인 뒤 바꿀 것. 키 `EXPO_PUBLIC_RC_IOS_KEY`·`EXPO_PUBLIC_RC_ANDROID_KEY`(공개 키)가 없으면 시트에 "결제는 아직 준비 중이야". 넣은 뒤 `scripts/eas_env_sync.py`.
- 상품 이름 `csw.monthly`·`csw.annual`, RevenueCat의 current offering에 둘 다 넣을 것. 가격 글자는 스토어에서 읽고 못 읽으면 `PLANS`.
- 흐름: 결제 → RevenueCat이 `revenuecat-webhook` 호출 → `apply_subscription_event` → 앱은 `access()`를 2초마다 최대 12번 확인하고 적던 동작을 바로 가르침.
- 웹훅: 비밀값 `RC_WEBHOOK_AUTH` = RevenueCat 웹훅의 Authorization 칸. 같은 알림은 `id`로 한 번만, 늦게 온 옛 알림은 `last_event_ms`로 무시, 계정 이동(복원)은 `TRANSFER`. 샌드박스 결제도 권한을 줌(심사자가 샌드박스로 결제함).
- 배포: `python3 scripts/sb_api.py deploy revenuecat-webhook --no-verify-jwt`

**시험**
- 서버 규칙(운영 DB 안 씀): `node scripts/test_motions_local.mjs <@electric-sql/pglite를 깐 임시 폴더>` — migration 전부를 내 컴퓨터 임시 DB에 올려서 봄.
- 순수 함수: `TZ=Asia/Seoul node --experimental-strip-types scripts/test_subscription_logic.mjs`
- 화면: `(cd mobile && npx expo export -p web --output-dir <dist>)` 뒤 `node scripts/check_maker.mjs <dist> design/screens/maker`(서버는 전부 가짜, 크롬 3개 동시).
- 운영 적용 뒤: `test_access.py`·`test_delete.py`(새 규칙으로 고쳐 둠)와 나머지 `test_*.py`.
- 아직 못 본 것: 실제 스토어 결제(샌드박스), 폰에서 클립 내려받는 속도.

## 2027-01-02 방 바꾸기 (MONETIZATION 5-3장) — ✅ 운영 적용(2027-01-02)
- 그림: `scripts/blender/room_themes.py`(색표 + 벽·창밖) → `ROOM_THEME=sea`로 `export_world.py … room` → `scripts/gen_room_themes.py sea <png 폴더>`가 WebP(`design/world/export/themes/sea/`), 앱 에셋(`mobile/assets/room_themes/`), `mobile/src/data/roomThemes.ts`를 만듦. 명령은 `gen_room_themes.py` 맨 위.
- 카메라·가구 모양이 처음 방과 같아서 단짝·유리병 자리와 겹치는 순서는 `ROOM` 것을 그대로 쓰고, 배경·소품·유리문 그림만 다름. 상점 작은 그림은 처음 방 색 그대로.
- ⚠ 방 소품을 고치거나 더하면: 처음 방 export → 테마마다 다시 export → `gen_room_themes.py`. 빠뜨리면 테마 방에서 그 소품이 안 보인다.
- 방을 더할 때: `room_themes.py`의 THEMES·decor, `gen_room_themes.py`의 ROOMS, `RoomPage`의 FLOOR(+ theme.ts 바닥색), `rooms.tsx`의 HELLO, 서버 `set_room`의 목록.
- 서버 `20270102000002_room_themes.sql`: `profiles.room_theme`(지금 방)·`room_kept`(구독 중 마지막으로 고른 방). 앱은 `set_room(방)`으로만 바꿈. 처음 방·`room_kept`는 누구나, 나머지는 `has_access`.
- 앱: `app/rooms.tsx`(고르기), `lib/subscription.ts` `canUseRoom`, `state/app.tsx` `setRoom`, 구독 시트 `from="room"`. 앱이 모르는 방 이름이 오면 처음 방으로 그림.
- 시험: 운영 서버 `test_access.py`(방 규칙 포함), `test_motions_local.mjs` 5번, `test_subscription_logic.mjs`, `check_maker.mjs` 4번째 부분(화면 15~20).
