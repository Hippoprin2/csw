// Apple 로그인 직후 앱이 authorization code를 보냄 → auth/token으로 refresh token 교환 → apple_tokens에 서버만 보관
// (계정 삭제 때 delete-account가 auth/revoke로 해제, 가이드라인 5.1.1(v) — 2026-11-30 D3)
// 실패해도 로그인에는 영향 없음 (앱은 응답을 기다리지 않음)
import { appleConfigured, exchangeCode } from "../_shared/apple.ts";
import { handler, svcHeaders, URL_, who } from "../_shared/common.ts";

Deno.serve(handler(async (req, json) => {
  const me = await who(req.headers.get("Authorization") ?? "");
  if (!me) return json({ error: "not_authenticated" }, 401);
  if (!(me.identities ?? []).some((i) => i.provider === "apple")) return json({ error: "no_apple_identity" }, 400);
  let code = "";
  try {
    code = String((await req.json()).code ?? "");
  } catch {
    return json({ error: "bad_json" }, 400);
  }
  if (!code || code.length > 2000) return json({ error: "bad_code" }, 400);
  if (!appleConfigured()) return json({ stored: false, reason: "no_key" });

  const t = await exchangeCode(code);
  if (!t.refresh_token) {
    console.error("apple token", t.status, t.error);
    return json({ stored: false, reason: t.error, status: t.status });
  }
  const r = await fetch(`${URL_}/rest/v1/apple_tokens?on_conflict=user_id`, {
    method: "POST",
    headers: { ...svcHeaders(), Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ user_id: me.id, refresh_token: t.refresh_token, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) {
    console.error("apple_tokens upsert", r.status, (await r.text()).slice(0, 200));
    return json({ stored: false, reason: "db" }, 500);
  }
  return json({ stored: true });
}));
