# Multi-device iOS simulator layout check (CSW)

Use when asked to verify screens per iPhone size.

1. Boot 17e / 17 / Air / 18 Pro / 18 Pro Max together (`xcrun simctl boot <udid>`).
2. If `mobile/ios` is missing: `cd mobile && set -a && . ./.env.local && set +a && CI=1 npx expo prebuild --platform ios --no-install </dev/null && cd ios && pod install`.
3. Release sim build with `EXPO_PUBLIC_SIM_TEST=1` (env sourced from .env.local), `-derivedDataPath build`, unsigned. First build ~10 min, incremental ~3-5 min; >600s foreground gets auto-backgrounded — poll the log for `** BUILD`.
4. Seed a test account (admin create user → give_consent → testers row → record_win ×N, backdate win_date via service role → dev_yard(true)); log each sim in with `xcrun simctl openurl <udid> csw://auth/callback?sim_refresh=<refresh_token>` (new session per device) and tap the iOS 'Open' prompt (`axe tap --label Open`). Delete the account afterwards (`scripts/sb.py delete_user`).
5. Drive all 5 with axe: tap by AXLabel (take the last on-screen match) or by screen-fraction coords; screenshot each, `ffmpeg hstack` into one image per screen and inspect.
   - Pitfalls: the 텃밭/방/마당 segment inside the garden sheet has no AXLabel → tap by fraction (~0.82,0.562 for 마당). Tab state persists, so go back to the 방 tab before switching spaces. The stage view (input bar) is reached via the top '단짝 보기' chip from room mode.
6. Screens to cover: first launch, stage + input, 오늘의 쪽지 sheet, room, garden, yard, jar, shop, settings scrolled to bottom (floating tab bar clearance).

Found 2026-11-29: garden edge-plot '+ 심기' pills clipped off-screen on all sizes (scene is a square canvas cropped horizontally) → clamped via Overlay lo/hi props.
