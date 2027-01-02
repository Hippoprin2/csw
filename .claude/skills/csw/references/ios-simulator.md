# iOS simulator build + driving the app (no Apple Developer account)

Use for: checking the real native app (blur, pet clips, login flow, tap reactions) on this Mac without a phone. Verified working end to end.

## Build
1. `cd mobile && LANG=en_US.UTF-8 npx expo prebuild` (without a UTF-8 LANG, `pod install` dies with 'Unicode Normalization not appropriate for ASCII-8BIT'; the app name has been Hamalog since 2027-01-02, so an older `ios/CSW*` folder must be moved away first) (creates `ios/`; `/ios` and `/android` are gitignored — CNG, never commit). CocoaPods via `brew install cocoapods`.
2. Don't use `npx expo run:ios` — with no signing certificate it fails ("No code signing certificates"), even for a simulator. Build with xcodebuild directly, ad-hoc signed:
   ```
   cd mobile/ios && [EXPO_PUBLIC_SIM_TEST=1] xcodebuild -workspace Hamalog.xcworkspace -scheme Hamalog \
     -configuration Release -sdk iphonesimulator -destination 'id=<UDID>' -derivedDataPath build \
     CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= PROVISIONING_PROFILE_SPECIFIER= > log 2>&1
   ```
   Never `CODE_SIGNING_ALLOWED=NO`: an unsigned app has no keychain access, so expo-secure-store/Supabase auth hangs (endless spinner, then "로그인하지 못했어") — looks like an app bug but isn't.
   Release bundles JS into the app (no Metro needed). A Debug build + `simctl openurl csw://expo-development-client/?url=...` leaves an "Open in CSW?" dialog you then have to tap.
3. `xcrun simctl boot <UDID>`; `xcrun simctl install <UDID> build/Build/Products/Release-iphonesimulator/Hamalog.app`; `xcrun simctl launch <UDID> com.hippoprin.csw`.

## See and drive it
- Screenshot: `xcrun simctl io <UDID> screenshot f.png` → vision_analyze. Works with no simulator window.
- The window app in Xcode 27 is **DeviceHub** (`/Applications/Xcode.app/Contents/Applications/DeviceHub.app`), not Simulator.app — there is no "Open Developer Tool › Simulator" menu. Check the app bundle before telling the user a menu path.
- Taps/typing: AXe CLI (GitHub release binary of cameroncooke/AXe, unpacked to `~/.local/axe/axe`):
  - `axe describe-ui --udid U` → accessibility tree; grep `"AXLabel"` to see the screen as text (cheaper than screenshots).
  - `axe tap --label '이메일로 계속하기' --udid U` (RN accessibilityLabel / visible text).
  - `axe type "text" --udid U` drops '@' → type the parts and send `axe key-combo --modifiers 225 --key 31` (shift+2). Clear a field: `key-combo --modifiers 227 --key 4` (cmd+A) then `axe key 42`.
- The simulator uses the Mac hardware keyboard, so the on-screen keyboard doesn't appear → keyboard-overlap layout can't be judged until the software keyboard is toggled on. Say so instead of claiming it's fine.

## Logged-in test without email/Kakao
Email OTP can't be received in the simulator. Build with `EXPO_PUBLIC_SIM_TEST=1` and run `python3 scripts/sim_login.py <UDID>`: creates a test user (web_test_session.py) and opens `csw://auth/callback?sim_refresh=<token>`; `lib/auth.ts` accepts it only when that env flag is set AND `!Device.isDevice`, so store builds ignore it. Onboarding: '나중에 정할게' → '모두 동의' → '시작하기'. Delete the user afterwards with `web_test_session.py --delete <uid>`.

## Reporting
Background `expo run:ios` jobs that fail later re-notify the thread; reply in one or two lines that it was the superseded attempt and nothing is needed.
