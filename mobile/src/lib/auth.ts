import * as AppleAuthentication from 'expo-apple-authentication';
import { makeRedirectUri } from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { track } from './analytics';
import { store } from './store';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession(); // 웹 팝업 마무리용

// 이메일 링크용: csw://auth/callback (개발 빌드·스토어) / exp://…/--/auth/callback (Expo Go)
export const redirectTo = makeRedirectUri({ scheme: 'csw', path: 'auth/callback' });
// OAuth용: 항상 csw:// 고정. Supabase는 사설 IP(exp://192.168.x.x) 리다이렉트를 거부하고 site_url로 보내 버린다.
// iOS 인증 창(ASWebAuthenticationSession)은 csw:// 이동을 가로채 앱에 돌려주므로 Expo Go에서도 동작.
const OAUTH_REDIRECT = 'csw://auth/callback';

// OAuth·이메일 링크에서 돌아온 URL → 세션
export async function sessionFromUrl(url: string) {
  const params: Record<string, string> = {};
  for (const part of [url.split('#')[1], url.split('#')[0].split('?')[1]]) {
    if (part) new URLSearchParams(part).forEach((v, k) => { params[k] = v; });
  }
  if (params.error) {
    // 웹: 가입(익명 → 정식 연결) 중 고른 카카오·구글이 이미 다른 계정 → 그 계정으로 로그인하고 첫 기록을 옮김 (claimPending)
    if (Platform.OS === 'web' && isAlreadyLinked(params.error_code, params.error_description) && store.get(LINK_PROVIDER_KEY)) {
      const provider = store.get(LINK_PROVIDER_KEY) as Provider;
      store.set(LINK_PROVIDER_KEY, '');
      await signInWithProvider(provider);
      return true;
    }
    throw new Error(params.error_description || params.error);
  }
  // 시뮬레이터 테스트 로그인 (개발 전용): EXPO_PUBLIC_SIM_TEST=1로 빌드한 앱 + 시뮬레이터(실기기 아님)에서만.
  // scripts/sim_login.py가 테스트 계정 refresh_token을 csw://auth/callback?sim_refresh=… 로 넘김. 스토어 빌드엔 이 값이 없어 꺼짐
  if (process.env.EXPO_PUBLIC_SIM_TEST === '1' && !Device.isDevice && params.sim_refresh) {
    const { error } = await supabase.auth.refreshSession({ refresh_token: params.sim_refresh });
    if (error) throw error;
    return true;
  }
  // code만 받는다(PKCE). 이 기기가 로그인을 시작할 때 만든 검증값이 있어야 교환되므로,
  // 남이 만든 링크로는 세션이 바뀌지 않는다. 링크에 실린 access_token은 일부러 무시한다.
  if (!params.code) return false;
  const { data, error } = await supabase.auth.exchangeCodeForSession(params.code);
  if (error) throw error;
  saveNaverToken(data.session);
  return true;
}

// 계정 삭제 때 네이버 연결을 끊으려면 네이버 refresh token이 필요 → 네이버 로그인·연결 직후 세션에 실려 온 값을
// 서버(naver-token)가 확인해 서버에만 보관 (2026-12-01). 기다리지 않음, 실패해도 로그인은 그대로.
// 네이버로 시작한 로그인일 때만 보냄(store 표시) — 다른 제공자 토큰은 보내지 않음
const NAVER_PENDING_KEY = 'csw.naverPending';
function saveNaverToken(session: { provider_refresh_token?: string | null } | null) {
  if (!store.get(NAVER_PENDING_KEY)) return;
  store.set(NAVER_PENDING_KEY, '');
  const t = session?.provider_refresh_token;
  if (!t) return;
  supabase.functions.invoke('naver-token', { body: { refresh_token: t } }).catch(() => {});
}

type Provider = 'kakao' | 'google' | 'custom:naver'; // 네이버 = Supabase 커스텀 OAuth (브라우저 로그인만, 네이티브 SDK 없음)
export type SignInMethod = 'apple' | Provider | 'email';

// ── 가입 = 익명 계정 → 정식 연결 (2026-11-17 첫 실행 순서 변경, O5-A)
// ⑥ 가입 시트에서 고른 방법을 지금 익명 계정에 '연결'(linkIdentity / updateUser email). 기록·이름·동의가 같은 계정에 그대로 남음.
// 그 방법이 이미 다른 계정이면(예전에 가입한 사람) 연결 대신 그 계정으로 로그인 → AppProvider가 claimPending()으로
// 익명 계정의 첫 기록을 그 계정으로 옮김(서버 함수 claim-anon, 익명 토큰으로 소유 확인) → 익명 계정 삭제.
const PENDING_CLAIM_KEY = 'csw.pendingClaim'; // 옮길 익명 계정의 access token (로그인 직전에 저장)
const LINK_PROVIDER_KEY = 'csw.linkProvider'; // 웹: 연결하러 떠난 OAuth (돌아와서 '이미 있는 계정'이면 로그인으로)
const LINK_UID_KEY = 'csw.linkUid'; // 웹: 연결하러 떠난 익명 계정 id (돌아오면 페이지가 새로 떠서 '방금 연결됨'을 이걸로 앎)
export const wasLinkingOnWeb = (uid: string) => store.get(LINK_UID_KEY) === uid;
export const JOINED_KEY = 'csw.joined'; // 방금 가입 → 방에서 선물 말풍선 + 알림 시트 1장 (⑦·⑧)

export async function currentAnonSession() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.is_anonymous ? data.session : null;
}

function isAlreadyLinked(code?: string, msg?: string) {
  return code === 'identity_already_exists' || code === 'email_exists' || code === 'user_already_exists'
    || /already (been )?(linked|registered)|already exists/i.test(msg ?? '');
}
const errCode = (e: unknown) => (e as { code?: string })?.code;
const errMsg = (e: unknown) => (e as { message?: string })?.message;
export const alreadyLinked = (e: unknown) => isAlreadyLinked(errCode(e), errMsg(e));

async function savePendingClaim() {
  const anon = await currentAnonSession();
  if (anon) store.set(PENDING_CLAIM_KEY, anon.access_token);
}
export const hasPendingClaim = () => !!store.get(PENDING_CLAIM_KEY);

// 정식 계정으로 로그인한 직후 AppProvider가 부름. 옮겼으면 { moved, target_new } (target_new = 막 만든 계정 → 가입과 같게 선물·무료)
export async function claimPending(): Promise<{ moved: number; target_new: boolean } | null> {
  const anonToken = store.get(PENDING_CLAIM_KEY);
  if (!anonToken) return null;
  store.set(PENDING_CLAIM_KEY, '');
  const { data, error } = await supabase.functions.invoke('claim-anon', { body: { anon_token: anonToken } });
  if (error) return null; // 못 옮긴 익명 계정은 7일 뒤 자동 삭제
  return data as { moved: number; target_new: boolean };
}

// ── 카카오·구글 네이티브 로그인 (2026-11-21 K6): 개발 빌드·스토어 앱에서 SDK로 id_token을 받아 Supabase에 넘김.
// 로그인 창에 ….supabase.co 주소가 안 보이고, 카카오톡 앱 로그인·구글 계정 시트가 뜸. Apple과 같은 linkIdentity/signInWithIdToken 흐름.
// 키가 없는 빌드(Expo Go 등)·웹은 아래 브라우저 OAuth로.
const KAKAO_NATIVE_KEY = process.env.EXPO_PUBLIC_KAKAO_NATIVE_KEY ?? '';
const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';

function nativeReady(provider: Provider) {
  if (Platform.OS === 'web') return false;
  if (provider === 'custom:naver') return false;
  if (provider === 'kakao') return !!KAKAO_NATIVE_KEY;
  return !!GOOGLE_WEB_CLIENT_ID && (Platform.OS !== 'ios' || !!GOOGLE_IOS_CLIENT_ID);
}

// 네이티브 모듈은 키가 있을 때만 불러옴 (Expo Go엔 모듈이 없어서 import만 해도 죽음)
let kakaoInit: Promise<void> | null = null;
async function nativeIdToken(provider: Provider): Promise<{ token: string; nonce?: string } | null> {
  if (provider === 'kakao') {
    const core = await import('@react-native-kakao/core');
    const user = await import('@react-native-kakao/user');
    kakaoInit ??= core.initializeKakaoSDK(KAKAO_NATIVE_KEY);
    await kakaoInit;
    // 카카오는 nonce를 그대로 id_token에 넣음 → Supabase에는 원문, 카카오에는 해시 (Apple과 같은 방식)
    const rawNonce = Crypto.randomUUID();
    const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
    try {
      const t = await user.login({ nonce: hashed }); // 카카오톡 있으면 앱으로, 없으면 카카오계정 화면
      if (!t.idToken) throw new Error('kakao_no_id_token'); // 카카오 콘솔에서 OpenID Connect 꺼져 있으면
      return { token: t.idToken, nonce: rawNonce };
    } catch (e) {
      if (/cancel/i.test(String((e as { code?: string })?.code ?? '') + errMsg(e))) return null;
      throw e;
    }
  }
  const { GoogleSignin, isSuccessResponse } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID || undefined });
  if (Platform.OS === 'android') await GoogleSignin.hasPlayServices();
  await GoogleSignin.signOut().catch(() => {}); // 매번 계정 고르게 (예전 prompt: select_account와 같게)
  const res = await GoogleSignin.signIn();
  if (!isSuccessResponse(res)) return null; // 취소
  if (!res.data.idToken) throw new Error('google_no_id_token');
  return { token: res.data.idToken }; // iOS 구글 SDK nonce는 Supabase 'Skip nonce check'로 처리
}

async function signInNative(provider: Provider) {
  const got = await nativeIdToken(provider);
  if (!got) return false;
  const cred = { provider, token: got.token, ...(got.nonce ? { nonce: got.nonce } : {}) };
  if (await currentAnonSession()) {
    const { error } = await supabase.auth.linkIdentity(cred);
    if (!error) { track('signed_in', { method: provider, linked: true }); return true; }
    if (!alreadyLinked(error)) throw error;
    await savePendingClaim(); // 이미 있는 계정 → 그 계정으로 로그인, 첫 기록은 옮김
  }
  const { error } = await supabase.auth.signInWithIdToken(cred);
  if (error) throw error;
  track('signed_in', { method: provider });
  return true;
}

// 카카오·구글: 네이티브 SDK 우선, 없으면 브라우저 OAuth (Expo Go·웹). 익명 세션이면 연결, 아니면 로그인
export async function signInWithProvider(provider: Provider) {
  if (nativeReady(provider)) return signInNative(provider);
  store.set(NAVER_PENDING_KEY, provider === 'custom:naver' ? '1' : '');
  const anon = await currentAnonSession();
  if (Platform.OS === 'web') {
    // 웹 테스트판(Vercel): 같은 창에서 카카오로 갔다가 <origin>/auth/callback?code= 로 돌아옴 → callback.tsx가 세션 교환.
    // Supabase uri_allow_list에 그 origin이 있어야 함 (scripts/deploy_web_app.py가 등록).
    // 네이버는 로그인 요청의 Referer 도메인이 개발자센터 '서비스 URL'(irumhq.com)과 다르면 막음 → 네이버만 Referer 없이 이동
    const naver = provider === 'custom:naver';
    const options = {
      redirectTo: `${window.location.origin}/auth/callback`,
      queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined,
      skipBrowserRedirect: naver,
    };
    const go = (url?: string) => {
      if (!naver || !url) return;
      const el = document.createElement('a');
      el.href = url; el.rel = 'noreferrer';
      document.body.appendChild(el); el.click();
    };
    if (anon) {
      store.set(LINK_PROVIDER_KEY, provider);
      store.set(LINK_UID_KEY, anon.user.id);
      store.set(PENDING_CLAIM_KEY, anon.access_token); // 이미 있는 계정이면 돌아와서 로그인 → 옮김. 연결되면 AppProvider가 지움
      const { data, error } = await supabase.auth.linkIdentity({ provider, options });
      if (error) throw error;
      go(data?.url);
      return false;
    }
    const { data, error } = await supabase.auth.signInWithOAuth({ provider, options });
    if (error) throw error;
    go(data?.url);
    return false; // 페이지가 이동하므로 여기서 끝
  }
  const options = {
    redirectTo: OAUTH_REDIRECT,
    skipBrowserRedirect: true,
    // 카카오: Supabase가 account_email·profile_image·profile_nickname을 항상 요청 → 카카오 동의항목 3개 모두 설정 필요(안 하면 KOE205)
    queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined,
  };
  if (anon) {
    const { data, error } = await supabase.auth.linkIdentity({ provider, options });
    if (error) throw error;
    const res = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT);
    if (res.type !== 'success') return false;
    try {
      const ok = await sessionFromUrl(res.url);
      if (ok) track('signed_in', { method: provider, linked: true });
      return ok;
    } catch (e) {
      if (!alreadyLinked(e) && !/already/i.test(String(res.url))) throw e;
      await savePendingClaim(); // 이미 있는 계정 → 그 계정으로 로그인 (아래), 첫 기록은 옮김
    }
  }
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options });
  if (error) throw error;
  const res = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT);
  if (res.type !== 'success') return false;
  const ok = await sessionFromUrl(res.url);
  if (ok) track('signed_in', { method: provider });
  return ok;
}

// Apple: iOS 네이티브 (App Store 규정상 iOS에서는 네이티브 사용). Expo Go에서도 테스트 가능.
export async function appleAvailable() {
  return Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync());
}

// 계정 삭제 때 Apple 연결을 끊으려면(auth/revoke) refresh token이 필요 → 로그인 때 받은 authorization code(5분·1회용)를
// 서버(apple-token)가 바로 교환해 서버에만 보관 (2026-11-30 D3). 기다리지 않음, 실패해도 로그인은 그대로
function saveAppleCode(code: string | null) {
  if (!code) return;
  supabase.functions.invoke('apple-token', { body: { code } }).catch(() => {});
}

export async function signInWithApple() {
  const rawNonce = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  try {
    const cred = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
    if (!cred.identityToken) throw new Error('no_identity_token');
    const token = { provider: 'apple' as const, token: cred.identityToken, nonce: rawNonce };
    if (await currentAnonSession()) {
      // 익명 계정에 Apple 연결 (signInWithIdToken 대신 linkIdentity + id_token). 이미 있는 Apple 계정이면 그 계정으로 로그인 → 옮김
      const { error } = await supabase.auth.linkIdentity(token);
      if (!error) { track('signed_in', { method: 'apple', linked: true }); saveAppleCode(cred.authorizationCode); return true; }
      if (!alreadyLinked(error)) throw error;
      await savePendingClaim();
    }
    const { error } = await supabase.auth.signInWithIdToken(token);
    if (error) throw error;
    track('signed_in', { method: 'apple' });
    saveAppleCode(cred.authorizationCode);
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false;
    throw e;
  }
}

// 스토어 심사용 계정 (2027-01-02): 심사자는 메일 코드를 받을 수 없어서, 이 주소만 메일 대신 비밀번호로 로그인.
// 권한은 보통 사용자와 같음. 비밀번호는 앱에 없고 .env.local + 스토어 심사 메모에만. 계정은 scripts/review_account.py가 만듦
export const REVIEW_EMAIL = 'review@irumhq.com';
export type EmailMode = 'link' | 'login' | 'review';

// 이메일: 익명이면 updateUser(email) → 새 주소로 온 6자리(email_change)로 연결. 이미 가입한 주소면 일반 로그인 코드(email)로
export async function sendEmailCode(email: string): Promise<EmailMode> {
  if (email.toLowerCase() === REVIEW_EMAIL) return 'review'; // 메일 안 보냄
  if (await currentAnonSession()) {
    const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: redirectTo });
    if (!error) return 'link';
    if (!alreadyLinked(error)) throw error;
    await savePendingClaim();
  }
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: redirectTo } });
  if (error) throw error;
  return 'login';
}

export async function verifyEmailCode(email: string, token: string, mode: EmailMode) {
  if (mode === 'review') {
    await savePendingClaim(); // 가입 전 첫 기록이 있으면 다른 로그인과 같게 옮김
    const { error } = await supabase.auth.signInWithPassword({ email: REVIEW_EMAIL, password: token });
    if (error) throw error;
    return; // 심사자는 지표에 안 셈
  }
  const { error } = await supabase.auth.verifyOtp({ email, token, type: mode === 'link' ? 'email_change' : 'email' });
  if (error) throw error;
  track('signed_in', { method: 'email', ...(mode === 'link' ? { linked: true } : {}) });
}

// ① '시작하기': 익명 계정으로 바로 시작 (가입은 첫 기록 축하 뒤 ⑥)
export async function startAnonymous() {
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  track('ob_start');
}

export function clearLinkState() {
  store.set(LINK_PROVIDER_KEY, '');
  store.set(LINK_UID_KEY, '');
  store.set(PENDING_CLAIM_KEY, '');
}
