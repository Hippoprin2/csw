# CSW 데이터 보안

담당: 앱 개발 스레드. 최종 수정: 2026-11-09
원칙: 기록은 일기에 가깝다 → 최소 수집, 본인만 접근, 운영자는 기록을 열람하지 않는다.

## 적용된 것
- 접근 제어: 전 테이블 RLS(본인 행만). 쓰기는 security definer 함수로만. authenticated 테이블 권한은 `revoke all` 후 필요한 것만 grant(20261109000003). 새 테이블도 같은 방식 필수
  - 검증: `scripts/test_backend.py`, `scripts/test_garden.py` (직접 insert/수정 차단, 보호 열 수정 차단 포함)
- 인증: 비밀번호 저장 없음(카카오·구글·Apple·이메일 코드). OAuth 리다이렉트는 csw:// 고정
  - PKCE(2026-11-12): 앱으로 돌아오는 링크는 `code`만 받고, 링크에 실린 토큰은 무시 → 남이 만든 `csw://auth/callback` 링크로 다른 계정에 로그인시키는 공격 차단 (`mobile/src/lib/auth.ts`). 기기 로그인 재확인 필요: 카카오·구글·이메일 링크
- 전송·저장: HTTPS, Supabase 디스크 암호화(AES-256)
- 기기 안 세션: AES-256 암호화 후 앱 저장공간, 열쇠는 iOS 키체인(AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY) — `mobile/src/lib/supabase.ts`. 예전 평문 세션은 처음 읽을 때 자동 암호화 (2026-11-09 대표 아이폰 Expo Go에서 리로드 후 로그인 유지 확인)
- AI 분류(OpenAI): 문장만 전송(사용자 식별자 없음), store=false. OpenAI는 악용 감시용으로 최대 30일 보관 가능, 학습 미사용(API 기본). 사용자당 하루 80회 한도(`classify_usage`, 넘으면 429 → 앱은 키워드 분류로 저장, 기기 키워드 자해 감지는 계속 동작)
- 자해 감지 기록: 사용자 ID 없이 날짜·출처별 횟수만(`safety_daily`, 앱에서 읽기 불가)
- 분석(`app_events`): 이벤트 이름 + 작은 메타만, 기록 본문 금지
- 최소 수집: 카카오 프로필 사진 주소는 저장 직전 삭제(트리거)
- 삭제: 기록 1개 / 전체 기록 / 계정 삭제(auth 사용자 삭제 → 모든 행 cascade). 테스트로 확인
- 비밀값: DB 비밀번호·service role 키·OpenAI 키·OAuth 시크릿은 루트 `.env.local`(600, gitignore)과 Supabase secrets에만. 앱에는 공개 키(publishable)만

## 보안 점검 2026-12-07 (12월 첫째주 Status 스레드, S1~S7)
- S1 AI 전체 하루 상한: 마이그레이션 `20261207000001_classify_global_cap.sql`(classify_global_usage + service-role 전용 `bump_classify_global`) + classify 코드(`CLASSIFY_GLOBAL_DAILY_LIMIT` 기본 10,000, 넘으면 429 → 키워드 분류, DB 확인 실패는 통과). **✅ 2026-12-07 적용(대표 OK)** — classify v19, 실측: 호출 +1 세짐, 상한 넘으면 429 scope=global, 사용자 토큰으로 RPC 403 (`scripts/test_global_cap.py`). 알림: ~~Hermes cron `3a906cb90668`(Slack)~~ 2026-12-27 삭제 → classify v21이 70%·초과 순간에 메일 1통씩(Resend → contact@irumhq.com, `ALERT_RESEND_KEY` 보내기 전용, `scripts/test_cap_alert.py` PASS). 이중 장치 OpenAI 월 한도 $50 + 알림 $20은 대표 설정 대기
- 비용 실측: gpt-6-luna 입력 $0.10/1M·출력 $0.50/1M, 1회 입력 887~983·출력 24~25토큰 → 최대 $0.00011/회
- S2 서버 함수: 로그인 사용자가 부를 수 있는 security definer 28개 전부 읽음 — 남의 id를 받는 함수 없음, win id 받는 함수(edit_win·set_win_note·set_win_star)는 `user_id = auth.uid()` 조건, dev_* 3개는 require_member + is_tester, 익명 키(anon)로 부를 수 있는 definer 함수 0개, wins 길이·분류 CHECK 제약 있음 → 구멍 없음. search_path 경고 2개(kst_today·zone_price, definer 아님)는 같은 마이그레이션에서 고정. 남은 작은 것: `log_safety`에 사용자별 한도 없음(익명 집계라 uid를 안 둠 → 통계 부풀리기만 가능, 데이터 노출 없음) — 그대로 둠
- S3 `naver-userinfo`(verify_jwt 꺼짐): Supabase가 네이버 토큰을 Bearer로 보내는 구조라 꺼야 정상. 비밀값 안 씀, 보낸 토큰 주인의 네이버 id·이메일만 돌려줌 → 남의 정보 노출 없음. 최악 = 네이버 API 대리 호출(비용 0)
- S4 익명 가입 한도: IP당 30/시간 그대로(통신사 공유 IP 때문에 안 낮춤, 대표 확인)
- K1 가입 전 AI 분류 IP당 하루 40 → **100**(2026-12-07 대표 OK, 전체 상한이 비용을 막으므로 공유 IP 사용자 여유). `test_anon.py`도 100으로
- S7 서버 테스트 2026-12-07 적용 후: test_backend·anon·access·records·garden·yard·delete·motion_inactive 전부 PASS
- S5 비밀 키 노출: git 전체 이력·추적 파일·웹 빌드(dist)·라이브 웹 테스트판 번들에서 OpenAI/Supabase secret/service_role JWT/Resend/개인키 패턴 0건(번들의 `sb_secret_` 1건은 supabase-js 라이브러리 코드). 앱에 들어가는 값은 EXPO_PUBLIC_* 공개값만
- S6 npm audit(mobile, 운영 의존성): critical 1(cross-spawn, Windows 전용)·high 1(ws, 개발 서버) — 둘 다 Expo CLI·Metro 같은 이 맥 개발 도구 안에만 있고 앱 번들엔 안 들어감 → 사용자 영향 없음. `npm audit fix`(호환 범위)로 고쳐지지만 다른 스레드 빌드 중 lockfile 충돌 피하려고 다음 개발 빌드 때 같이
- Supabase 경고 '유출 비밀번호 보호': 비밀번호 로그인을 안 써서 해당 없음

## 출시 전 체크리스트
- [ ] (대표) 2단계 인증: Supabase, Google Cloud, Kakao Developers, OpenAI, Apple, Expo, GitHub
- [ ] Supabase Pro 전환(매일 백업 7일) — 2026-11-09 대표 결정: 앱이 커지면. 그 전 위험: 무료 프로젝트는 7일 동안 요청이 없으면 일시정지, 자동 백업 복원 없음 → 필요하면 이 맥에서 매일 DB 덤프로 대체. 전환 시 처리방침에 백업 보관 기간 명시
- [ ] 열쇠 교체: service role/secret 키, OpenAI 키(새 키 → supabase secrets set), 카카오·구글 시크릿, DB 비밀번호. 교체 후 test_backend 재실행
- [x] 이 맥 FileVault 켜짐 (2026-11-09 확인)
- [ ] 처리방침: 수집 항목(이메일, 카카오 닉네임, 기록, 이용 이벤트), 보관 기간, 국외 이전(Supabase 일본 도쿄 / OpenAI 미국), 운영자 기록 열람 금지, 자해 감지는 익명 집계만, 14세 이상
- [ ] 이후 검토: 앱 잠금(Face ID), OpenAI 무보관(ZDR) 신청 가능 여부

## 유출 대응 (개인정보보호법)
1. 인지 즉시: 원인 차단(키 폐기·교체, 해당 계정 세션 만료, 필요하면 서비스 일시 중지), 시각·범위 기록
2. 72시간 안에 사용자 통지: 유출 항목, 시점·경위, 피해 최소화 방법, 대응 조치, 문의처
3. 신고: 1천 명 이상이거나 민감정보·해킹에 의한 유출이면 개인정보보호위원회 또는 KISA에 72시간 안에 신고 (최신 기준은 신고 시점에 다시 확인)
4. 사후: 원인 분석, 재발 방지, 이 문서 갱신
- 연락 담당: 대표(운영자). 기술 조치: 앱 개발 스레드
