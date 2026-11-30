// 네이버 로그인 토큰 (2026-12-01, 계정 삭제 때 연결 끊기). 비밀값: NAVER_CLIENT_ID, NAVER_CLIENT_SECRET
// 문서: https://developers.naver.com/docs/login/devguide/devguide.md (토큰 갱신 grant_type=refresh_token, 연동 해제 grant_type=delete)
const ID = Deno.env.get("NAVER_CLIENT_ID") ?? "";
const SECRET = Deno.env.get("NAVER_CLIENT_SECRET") ?? "";
const TOKEN = "https://nid.naver.com/oauth2.0/token";

export const naverConfigured = () => !!(ID && SECRET);

// refresh token → access token (네이버는 응답이 200이어도 error 필드로 실패를 알림)
export async function naverAccess(refresh: string): Promise<{ access_token?: string; status: number; error?: string }> {
  const q = new URLSearchParams({ grant_type: "refresh_token", client_id: ID, client_secret: SECRET, refresh_token: refresh });
  const r = await fetch(`${TOKEN}?${q}`, { method: "POST" });
  const d = await r.json().catch(() => ({}));
  return { access_token: d.access_token, status: r.status, error: d.error };
}

// 연동 해제. 성공 = 200 + result "success"
export async function naverUnlink(refresh: string): Promise<{ status: number | string; result?: string; error?: string }> {
  const a = await naverAccess(refresh);
  if (!a.access_token) return { status: a.status, error: `refresh:${a.error ?? "no_token"}` };
  const q = new URLSearchParams({
    grant_type: "delete", client_id: ID, client_secret: SECRET, access_token: a.access_token, service_provider: "NAVER",
  });
  const r = await fetch(`${TOKEN}?${q}`, { method: "POST" });
  const d = await r.json().catch(() => ({}));
  return { status: r.status, result: d.result, error: d.error };
}
