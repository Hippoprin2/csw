# App naming & multi-country store names

## User's naming model
- One global coined name that sounds the same in every market and is searchable in English everywhere (Alarmy/알라미 style), written phonetically per script (Hamalog / 하마로그 / ハマログ). Local puns survive in the store name field after a colon: `Brand: 현지어 설명` (e.g. `Hamalog: 기록하마`, `Hamalog: きろくカバ`, `Hamalog: 記錄河馬`). Home-screen name = brand only.
- When proposing names: give each candidate's pronunciation in every target market (JP katakana reading, Mandarin pinyin + Korean hangul approximation) up front — the user asks for it next otherwise.

## Run conflict checks BEFORE recommending (not after the user picks)
A candidate recommended without these checks can collapse right after approval (a near-identical famous trademark one letter away was missed once). For every candidate:
1. App Store per country — iTunes Search API, no key:
   `https://itunes.apple.com/search?term=<name>&country=<kr|jp|tw|us>&entity=software&limit=10` (search Latin, hangul AND katakana spellings; katakana caught a JP-only app). Inspect hits: sellerName, releaseDate, userRatingCount, genre.
2. Google Play: fetch `https://play.google.com/store/search?q=<name>&c=apps&hl=ko&gl=KR` and regex app titles.
3. Famous-mark lookalikes: web_search the bare name — search engines' "did you mean" (e.g. a drug brand) shows one-letter-off giants. Note class difference but flag dilution/search-correction risk.
4. Same-name projects: web_search + GitHub API (`api.github.com/users/<u>/repos`, repo commits, README) — report owner, scope, last commit, any domain, whether a released app exists; RDAP the project domain for expiry (non-renewal = abandonment signal).
5. Domains via `https://rdap.org/domain/<d>` (404 = not found; ccTLDs like .kr/.jp may be unsupported there → say unknown). Caveat from SKILL.md applies: not-found ≠ buyable.
6. Official trademark DBs (KIPRIS, J-PlatPat, TIPO, USPTO) are separate — say plainly when not yet searched; recommend a 변리사 for filing.
   KIPRIS works without login in a named browser session: open `https://www.kipris.or.kr/khome/search/searchResult.do?tab=trademark`, set `#queryText` textarea value + dispatch input + keydown Enter via js(), sleep ~8s, read innerText ('has no search results' = 0건). Sanity-check with a known mark (휴마로그 → Eli Lilly 05류) so a broken query isn't mistaken for 'clean'. Screenshots time out on this site; read text only.
7. The user may defer trademark filing until traction (decided for Hamalog). Accept it, state the first-to-file risk once, and suggest concrete triggers (before paid marketing; before each country launch where a same-name app exists).

## Store search facts
- Apple indexes name (30), subtitle (30), hidden keyword field (100, comma-separated), per localization. Google Play has no keyword field: title (30), short (80), full description (4000) are indexed.
- Apple storefronts also index one extra localization (official table: developer.apple.com/help/app-store-connect/reference/app-store-localizations; parse `<tr>` rows with curl + regex — web_extract truncates the middle). Korea & Taiwan = English (U.K.), Japan = English (U.S.). Putting the brand at the front of every local name makes it searchable regardless.

## Recording
Decision + check results go in ONE STATUS '결정 사항' line `(앱이름→전체)`; tell 법 thread not to fill 【앱 이름】 until trademark check is done; update the '남은 일' name item.
