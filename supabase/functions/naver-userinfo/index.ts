// 네이버 로그인용 userinfo 변환 (2026-11-30, 대표 요청). Supabase Auth의 커스텀 OAuth 제공자 `custom:naver`가
// 로그인 직후 네이버 access token을 Authorization: Bearer 로 이 함수에 보냄 → 네이버 회원 프로필 API를 대신 불러
// 표준 모양 { sub, naver_email } 으로 돌려줌. (네이버 응답은 { resultcode, message, response: { id, email } } 이라 Supabase가 못 읽음)
//
// 이메일을 표준 `email` 칸에 넣지 않는 이유: 네이버가 주는 이메일은 사용자가 고른 '연락처 이메일'이라
// 같은 이메일의 기존 카카오·이메일 계정에 자동으로 합쳐지면 남의 계정에 들어갈 수 있음. 그래서 사람 구분은 네이버 id(sub)만,
// 이메일은 custom_claims(naver_email)에만 보관 (제공자 설정 email_optional + custom_claims_allowlist).
// 배포: --no-verify-jwt 필수 (Bearer가 Supabase JWT가 아니라 네이버 토큰)

Deno.serve(async (req) => {
  const auth = req.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+\S+$/i.test(auth)) return Response.json({ error: "no_token" }, { status: 401 });
  let r: Response;
  try {
    r = await fetch("https://openapi.naver.com/v1/nid/me", { headers: { Authorization: auth } });
  } catch (e) {
    console.error("naver me fetch", String(e));
    return Response.json({ error: "upstream" }, { status: 502 });
  }
  const body = await r.json().catch(() => ({}));
  const p = body?.response;
  if (!r.ok || body?.resultcode !== "00" || !p?.id) {
    console.error("naver me", r.status, body?.resultcode, body?.message);
    return Response.json({ error: "invalid_token" }, { status: 401 });
  }
  const out: Record<string, unknown> = { sub: String(p.id) };
  if (typeof p.email === "string" && p.email.includes("@")) out.naver_email = p.email;
  return Response.json(out);
});
