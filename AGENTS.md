# CSW — 에이전트 작업 규칙

여러 세션(2026-12-27까지는 Slack 스레드, 이후 Claude 앱 대화)이 이 리포를 동시에 작업할 수 있다.

- 처음 맡았다면: docs/HANDOFF.md(인수인계서, 2026-12-27)를 먼저 읽는다. 작업 노하우·함정: .claude/skills/csw/SKILL.md
- 시작 전: docs/STATUS.md와 docs/GAME_DESIGN.md를 읽는다.
- 주제별 문서는 해당 스레드만 고친다:
  - 캐릭터 → docs/CHARACTER.md
  - 아이템/맵/공간 → docs/WORLD.md
  - 기능 → docs/FEATURES.md
  - 유료화 → docs/MONETIZATION.md
- 아트(캐릭터·공간·아이템 공통 기준) → docs/ART_BIBLE.md. 에셋 만드는 스레드는 시작 전에 읽는다. 기준 변경은 STATUS.md 결정 사항에도 남긴다.
  - 앱 개발(코드·스키마·배포) → docs/DEV.md, mobile/, supabase/
  - 데이터 보안 → docs/SECURITY.md
  - 출시 전 체크리스트(전 주제 공통) → docs/LAUNCH.md. 자기 주제 항목이 끝나면 체크한다
- 화면 보드(https://csw-prototype.vercel.app, `design/board/board.json`): 화면 시안을 만들거나 시안 상태가 바뀌거나(결정·개발 완료) 앱 화면을 바꾼 스레드는 끝날 때 보드를 갱신한다(`python3 scripts/board.py --deploy`, 앱 화면이면 다시 캡처 먼저 — STATUS '화면 보드' 줄).
- 다른 주제에 영향을 주는 결정은 docs/STATUS.md의 '결정 사항'에 한 줄로 남긴다.
- 커밋 전에 git pull/status로 다른 세션 변경을 확인한다.
- 사용자에게는 한국어로 답하고, 끝나면 "완료했다"를 붙인다.

## 앱 UI 색 규칙
- 앱 화면 색은 `mobile/src/ui/theme.ts`의 `C`(UI)·`ART`(그림 소품)만 쓴다. 새 기능에서도 `#…`·`rgba(` 값을 화면 코드에 직접 쓰지 말고, 없는 색은 theme.ts에 이름을 붙여 추가한다. 바탕은 순백(2026-11-13). 기준: docs/ART_BIBLE.md 11장. 커밋 전 `npx eslint src --quiet`가 통과해야 한다.

## 토큰 절약 규칙
매 도구 호출마다 그 세션의 대화 전체가 다시 읽힌다. 그래서 대화가 길어질수록 호출 1번의 비용이 커진다.
- 명령은 묶어서 실행한다. 작은 명령을 하나씩 호출하지 말고, 반복 작업(렌더→확인→수정, 빌드→테스트)은 스크립트 하나나 execute_code 한 번으로 돌리고 요약만 출력한다.
- 이미지는 한 장으로 모아서 본다. 여러 각도나 여러 에셋을 하나의 비교 이미지(contact sheet)로 합친 뒤 vision 1번으로 확인한다. 1장씩 반복 확인하지 않는다.
- 출력은 줄인다. 로그와 빌드 출력은 에러나 마지막 부분만 보고, 큰 파일은 필요한 범위만 읽는다.
- 마일스톤마다 스레드를 끝낸다. 한 단계가 끝나면 결과를 docs에 정리하고 사용자에게 "새 스레드로 이어가자"고 제안한다. 스레드 하나가 100메시지를 넘기지 않게 한다.
- 단순 반복 작업은 서브에이전트에 맡기고 결과 요약만 받는다.
