// Apple 로그인 서버 호출 공용 (2026-11-30 D3): client_secret JWT(ES256, .p8 키) + auth/token 교환 + auth/revoke
// 비밀값(supabase secrets): APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_P8(.p8 파일 내용 그대로), APPLE_CLIENT_ID(기본 com.hippoprin.csw)
const TEAM = Deno.env.get("APPLE_TEAM_ID") ?? "";
const KID = Deno.env.get("APPLE_KEY_ID") ?? "";
const P8 = (Deno.env.get("APPLE_P8") ?? "").replace(/\\n/g, "\n");
export const APPLE_CLIENT_ID = Deno.env.get("APPLE_CLIENT_ID") || "com.hippoprin.csw";
export const appleConfigured = () => !!(TEAM && KID && P8);

const b64url = (b: Uint8Array | string) =>
  btoa(typeof b === "string" ? b : String.fromCharCode(...b)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

async function clientSecret(): Promise<string> {
  const pem = P8.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "ES256", kid: KID }));
  const body = b64url(JSON.stringify({ iss: TEAM, iat: now, exp: now + 300, aud: "https://appleid.apple.com", sub: APPLE_CLIENT_ID }));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}

async function post(path: string, form: Record<string, string>) {
  const r = await fetch(`https://appleid.apple.com/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
  });
  const text = await r.text();
  return { status: r.status, text };
}

// 로그인 때 받은 authorization code(5분, 1회용) → refresh token
export async function exchangeCode(code: string): Promise<{ refresh_token?: string; status: number; error?: string }> {
  const r = await post("token", { client_id: APPLE_CLIENT_ID, client_secret: await clientSecret(), code, grant_type: "authorization_code" });
  try {
    const j = JSON.parse(r.text);
    return j.refresh_token ? { refresh_token: j.refresh_token, status: r.status } : { status: r.status, error: j.error ?? "no_refresh_token" };
  } catch {
    return { status: r.status, error: r.text.slice(0, 120) };
  }
}

export async function revoke(refreshToken: string): Promise<number> {
  const r = await post("revoke", {
    client_id: APPLE_CLIENT_ID,
    client_secret: await clientSecret(),
    token: refreshToken,
    token_type_hint: "refresh_token",
  });
  return r.status; // 200 = 해제됨
}
