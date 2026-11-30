// 계정 삭제 (2026-11-30 대표 결정 D1·D3). 앱 설정 › 계정 삭제가 부름 (Authorization = 지울 계정)
// 순서: a) 무료를 받은 정식 계정이면 로그인 식별값 HMAC 기록(trial_guard_record, 1년) b) 카카오 연결 끊기(Admin 키)
//       c) Apple 토큰 해제(apple_tokens의 refresh token) d) b·c 실패해도 계속(로그만) e) auth 사용자 삭제(cascade)
//       c2) 네이버 연결 해제(naver_tokens의 refresh token, 2026-12-01 대표 결정)
// 비밀값: KAKAO_ADMIN_KEY, APPLE_* (_shared/apple.ts), NAVER_CLIENT_ID·SECRET (_shared/naver.ts). 없으면 그 단계는 'no_key'로 건너뜀
import { appleConfigured, revoke } from "../_shared/apple.ts";
import { naverConfigured, naverUnlink } from "../_shared/naver.ts";
import { handler, svcHeaders, URL_, who } from "../_shared/common.ts";

const KAKAO_ADMIN = Deno.env.get("KAKAO_ADMIN_KEY") ?? "";

Deno.serve(handler(async (req, json) => {
  const me = await who(req.headers.get("Authorization") ?? "");
  if (!me) return json({ error: "not_authenticated" }, 401);
  const out: Record<string, unknown> = { deleted: false };
  const ids = me.identities ?? [];
  const pid = (p: string) => {
    const i = ids.find((x) => x.provider === p);
    return i ? String(i.provider_id ?? i.id ?? "") : "";
  };

  // a) trial_guard (가입 전 임시 계정은 함수 안에서 0줄)
  try {
    const r = await fetch(`${URL_}/rest/v1/rpc/trial_guard_record`, {
      method: "POST", headers: svcHeaders(), body: JSON.stringify({ p_uid: me.id }),
    });
    out.guard = r.ok ? await r.json() : `failed:${r.status}`;
    if (!r.ok) console.error("trial_guard_record", r.status, (await r.text()).slice(0, 200));
  } catch (e) {
    out.guard = "failed";
    console.error("trial_guard_record", String(e));
  }

  // b) 카카오 연결 끊기
  const kakaoId = pid("kakao");
  if (kakaoId) {
    if (!KAKAO_ADMIN) out.kakao = "no_key";
    else {
      try {
        const r = await fetch("https://kapi.kakao.com/v1/user/unlink", {
          method: "POST",
          headers: { Authorization: `KakaoAK ${KAKAO_ADMIN}`, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ target_id_type: "user_id", target_id: kakaoId }),
        });
        out.kakao = r.status;
        if (!r.ok) console.error("kakao unlink", r.status, (await r.text()).slice(0, 200));
      } catch (e) {
        out.kakao = "failed";
        console.error("kakao unlink", String(e));
      }
    }
  }

  // c) Apple 토큰 해제
  if (pid("apple")) {
    try {
      const r = await fetch(`${URL_}/rest/v1/apple_tokens?user_id=eq.${me.id}&select=refresh_token`, { headers: svcHeaders() });
      const rows = r.ok ? await r.json() : [];
      if (!rows[0]?.refresh_token) out.apple = "no_token";
      else if (!appleConfigured()) out.apple = "no_key";
      else {
        out.apple = await revoke(rows[0].refresh_token);
        if (out.apple !== 200) console.error("apple revoke", out.apple);
      }
    } catch (e) {
      out.apple = "failed";
      console.error("apple revoke", String(e));
    }
  }

  // c2) 네이버 연결 해제
  if (pid("custom:naver")) {
    try {
      const r = await fetch(`${URL_}/rest/v1/naver_tokens?user_id=eq.${me.id}&select=refresh_token`, { headers: svcHeaders() });
      const rows = r.ok ? await r.json() : [];
      if (!rows[0]?.refresh_token) out.naver = "no_token";
      else if (!naverConfigured()) out.naver = "no_key";
      else {
        const n = await naverUnlink(rows[0].refresh_token);
        out.naver = n.result === "success" ? 200 : `${n.status}:${n.error ?? n.result ?? ""}`;
        if (n.result !== "success") console.error("naver unlink", JSON.stringify(n));
      }
    } catch (e) {
      out.naver = "failed";
      console.error("naver unlink", String(e));
    }
  }

  // e) 삭제 (cascade + on_auth_user_deleting 트리거: 이용 통계 삭제, 결제 기록은 연결만 끊고 5년 보관)
  const d = await fetch(`${URL_}/auth/v1/admin/users/${me.id}`, { method: "DELETE", headers: svcHeaders() });
  if (!d.ok) {
    console.error("delete user", d.status, (await d.text()).slice(0, 200));
    return json({ ...out, error: "delete_failed" }, 500);
  }
  out.deleted = true;
  console.log("account deleted", JSON.stringify({ ...out, anon: me.is_anonymous }));
  return json(out);
}));
