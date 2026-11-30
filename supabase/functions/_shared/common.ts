// 공용: 웹 CORS + Authorization 토큰 → 사용자 (claim-anon과 같은 방식)
export const WEB_ORIGINS = ["https://csw-app-web.vercel.app", "http://localhost:8081"];
export const URL_ = Deno.env.get("SUPABASE_URL")!;
export const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
export const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

export function handler(fn: (req: Request, json: (b: unknown, s?: number) => Response) => Promise<Response>) {
  return async (req: Request) => {
    const origin = req.headers.get("Origin") ?? "";
    const cors: Record<string, string> = WEB_ORIGINS.includes(origin)
      ? {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        Vary: "Origin",
      }
      : {};
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors } });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    return fn(req, json);
  };
}

export type Identity = { provider: string; id?: string; identity_id?: string; provider_id?: string };
export type AuthUser = { id: string; is_anonymous: boolean; identities?: Identity[] };

export async function who(authorization: string): Promise<AuthUser | null> {
  if (!authorization.startsWith("Bearer ")) return null;
  const r = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON || SERVICE, Authorization: authorization } });
  if (!r.ok) return null;
  const u = await r.json();
  return u?.id ? { id: u.id, is_anonymous: !!u.is_anonymous, identities: u.identities ?? [] } : null;
}

export const svcHeaders = () => ({ apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" });
