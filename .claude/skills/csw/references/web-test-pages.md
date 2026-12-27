# Web test pages (feel a feature before the app has it)

Pattern used for the yard motion test (`design/yard_test/index.html` → https://csw-yard-test.vercel.app, deploy `python3 scripts/deploy_yard_test.py`). Reuse it for any space/feature the user wants to try on the phone before the dev thread builds it.

## Procedure
1. Single `index.html` (canvas + vanilla JS, no build step) under `design/<name>/`. It loads ONLY the committed export: a build script copies `manifest.json → <space>.json` (just that space) plus the referenced webp files and the character clip into a scratch dist dir. Same data as the app → the page doubles as a check of the export format.
2. Mimic the app chrome (header, space tabs, card from tabs to tab bar, bottom nav) so viewport size matches the real card; mark it "실제 앱 아님".
3. Implement the documented rules literally from the manifest (`camera`, `walk.zones`, `interact`, `draw_order`, night overlay). Walk = grid A* (30 px cells) over the `walkable()` test + string-pull smoothing; interact stand points get appended as a last step (they may sit inside blocked footprints).
4. ⚙︎ panel: toggles for every state the user can't reach yet (zones owned, items owned, tree stage, day/night, guests, walk overlay) and sliders for every tunable number (follow lerp, dead-zone, return delay, peek, walk speed) labelled in Korean. Ask the user to report the numbers they like → write them back into the manifest/docs.
5. Missing character clips: fake with the idle clip + bob + mirror, actions as a speech bubble; say so in the reply and name the thread that owes the clips. Once real clips exist, swap them in (sprite sheets via `scripts/make_walk_sheets.py`, copied by the deploy script) and set the default slider value to the clip's no-slide speed, labelled e.g. "걷는 속도 (0.42 = 발 안 미끄러짐)".
5a. Movement speed is measured on the GROUND, not on screen: with the 25° camera, step = hypot(dx, dy/0.426) and pick the clip by |dx| vs |dy/0.426| (side, mirrored when dx<0; else front/back). A uniform screen-px speed makes vertical walks slide even when horizontal matches.
6. Build `--local`, serve with `python3 -m http.server` via terminal(background=true), check in a NAMED browser session at 390×844 mobile emulation: load, tap-walk, drag, return delay, gate tap, panel. Kill the server after.
7. Commit page + script first, then deploy (deploy script reuses `token()`/`call()` from `scripts/deploy_prototype.py`: create project, PATCH `ssoProtection: None` for a public link, upload each file to `/v2/files`, `/v13/deployments` with the file list, poll). Open the prod URL once in the browser. Add the link line to STATUS.md top section.

## Pitfalls
- A browser_exec tab that isn't focused reports `visibilityState: hidden` and pauses requestAnimationFrame, so animation looks frozen and CDP input calls time out. Call `cdp('Page.bringToFront')` before testing motion.
- Drive drags with `Input.dispatchMouseEvent` (pressed/moved with buttons=1/released); pointer-event handlers accept it. Touch dispatch can hang the daemon.
- A foreground terminal command that starts a server is rejected — always background=true.
- `goto_url` drops the mobile emulation: re-run `Emulation.setDeviceMetricsOverride` (390×844) after each navigation, then `resize()`.
- Test the night state and occlusion cases explicitly (pet in front of / behind every wide item, lit items). Bugs the user found on the phone: lit night layers redrawn on top of everything (tent over pet/feeder), single sort_y wrong at diagonal items' near corners, fruits drawn after the pet.

## Moving one yard item
Edit `SPOT` in yard.py, check with a cropped preview (`RECT=x,y,w,h LOCKS=3 ... yard.py -- preview out.png all`, ~1 min), then run the full export into a SCRATCH dir (background+notify, ~9 min), `world_export_webp.py <scratch>`, and splice only that item (items entry x/y/w/h/sort_y/sort_line, `walk.item_blocked[id]`, its webp) into the committed manifest. Keeps the diff minimal while other threads touch the export. Actionless items: the pet stands beside them, not in front (it hides small items).

## Yard draw rules (proven)
- Night: tint each sprite source-atop with the overlay (cache per image); `night_file` sprites drawn untinted in their normal sort slot. Never a full-screen overlay + lit layers on top.
- Pet/guest vs item: in front iff feet y > item `sort_line` (front chain of the footprint quad) at feet x; key = max sort_y of items it is in front of + ε.
- Return after drag: one ease-in-out glide over `return_s` toward the live pet target, then normal follow — reusing the follow lerp makes it snap fast when follow is high.
