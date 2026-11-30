-- 2026-12-01 계정 삭제 때 네이버 연결 끊기 (대표 결정: D3를 네이버에도 똑같이, 개발 스레드 '계정 삭제')
-- naver_tokens: 네이버 로그인 refresh token (1년 유효). 서버 전용 — 계정 삭제 때 delete-account가
-- refresh → access token → nid.naver.com/oauth2.0/token?grant_type=delete 로 연결 해제. apple_tokens와 같은 방식
create table if not exists public.naver_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null,
  updated_at timestamptz not null default now()
);
alter table public.naver_tokens enable row level security; -- 정책 없음 = 앱에서 못 읽고 못 씀
revoke all on public.naver_tokens from public, anon, authenticated;
