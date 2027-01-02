// 결제 알림 받기 (RevenueCat → 여기 → apply_subscription_event). 2027-01-02
// 배포: python3 scripts/sb_api.py deploy revenuecat-webhook --no-verify-jwt   (RevenueCat은 우리 로그인 토큰이 없음 → 아래 비밀값으로 확인)
// 비밀값(supabase secrets): RC_WEBHOOK_AUTH = RevenueCat 웹훅 설정의 Authorization 칸과 같은 값. 없으면 전부 거절
// 200이 아니면 RevenueCat이 다시 보냄(최대 5번) → 저장에 실패하면 500, 이미 받은 알림이면 200
import { svcHeaders, URL_ } from "../_shared/common.ts";

const SECRET = Deno.env.get("RC_WEBHOOK_AUTH") ?? "";
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// 길이·내용이 달라도 걸리는 시간이 같게 비교
async function same(a: string, b: string) {
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  if (!SECRET || !(await same(req.headers.get("Authorization") ?? "", SECRET))) return reply({ error: "unauthorized" }, 401);
  let event: { id?: string; type?: string } | undefined;
  try {
    event = (await req.json())?.event;
  } catch { /* 아래에서 거절 */ }
  if (!event?.id || !event?.type) return reply({ error: "bad_event" }, 400);
  const r = await fetch(`${URL_}/rest/v1/rpc/apply_subscription_event`, { method: "POST", headers: svcHeaders(), body: JSON.stringify({ p_event: event }) });
  const out = await r.text();
  if (!r.ok) {
    console.error("apply_subscription_event", event.type, event.id, r.status, out.slice(0, 200));
    return reply({ error: "not_saved" }, 500);
  }
  console.log("rc", event.type, event.id, out);
  return reply({ result: JSON.parse(out) });
});
