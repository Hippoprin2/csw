// 네이버 로그인 직후 앱이 Supabase 세션의 provider_refresh_token을 보냄 → 네이버로 갱신이 되는지 확인한 뒤
// naver_tokens에 서버만 보관 (계정 삭제 때 delete-account가 연결 해제, 2026-12-01 대표 결정)
// 실패해도 로그인에는 영향 없음 (앱은 응답을 기다리지 않음)
import { naverAccess, naverConfigured } from "../_shared/naver.ts";
import { handler, svcHeaders, URL_, who } from "../_shared/common.ts";

Deno.serve(handler(async (req, json) => {
  const me = await who(req.headers.get("Authorization") ?? "");
  if (!me) return json({ error: "not_authenticated" }, 401);
  if (!(me.identities ?? []).some((i) => i.provider === "custom:naver")) return json({ error: "no_naver_identity" }, 400);
  let token = "";
  try {
    token = String((await req.json()).refresh_token ?? "");
  } catch {
    return json({ error: "bad_json" }, 400);
  }
  if (!token || token.length > 2000) return json({ error: "bad_token" }, 400);
  if (!naverConfigured()) return json({ stored: false, reason: "no_key" });

  // 남의 토큰·다른 제공자 토큰이 저장되지 않게: 이 앱 키로 갱신되는 네이버 토큰만
  const a = await naverAccess(token);
  if (!a.access_token) {
    console.error("naver refresh check", a.status, a.error);
    return json({ stored: false, reason: a.error ?? "invalid", status: a.status });
  }
  const r = await fetch(`${URL_}/rest/v1/naver_tokens?on_conflict=user_id`, {
    method: "POST",
    headers: { ...svcHeaders(), Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ user_id: me.id, refresh_token: token, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) {
    console.error("naver_tokens upsert", r.status, (await r.text()).slice(0, 200));
    return json({ stored: false, reason: "db" }, 500);
  }
  return json({ stored: true });
}));
