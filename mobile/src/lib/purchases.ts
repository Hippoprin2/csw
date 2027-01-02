import { Platform } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';

import { planOf, type Plan } from './subscription';

// 스토어 결제 (RevenueCat). 구독 권한의 기준은 서버 subscriptions 표(웹훅이 채움) — 여기는 사고 복원하는 일만.
// 키는 앱에 들어가도 되는 공개 키. 없으면 '결제 준비 중'으로 보임 (RevenueCat 가입 전)
const KEY = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_RC_IOS_KEY : process.env.EXPO_PUBLIC_RC_ANDROID_KEY;

export type StorePrices = Partial<Record<Plan, { price: string; perMonth: string | null }>>;
export type BuyResult = 'ok' | 'cancelled' | 'none' | 'pending' | 'unavailable' | 'error'; // none = 복원할 구독 없음, pending = 보호자 승인 대기 등

let who: string | null = null;
let queue: Promise<unknown> = Promise.resolve();

// 우리 계정 id로 로그인해 둠 → 웹훅이 누구 구독인지 알 수 있음. 계정을 바꾸면 그 계정으로 다시 로그인
async function sdk(uid: string) {
  if (!KEY) return null;
  const { default: Purchases } = await import('react-native-purchases');
  const run = queue.catch(() => {}).then(async () => {
    if (who === uid) return;
    if (await Purchases.isConfigured()) await Purchases.logIn(uid);
    else Purchases.configure({ apiKey: KEY, appUserID: uid });
    who = uid;
  });
  queue = run;
  await run;
  return Purchases;
}

async function packages(uid: string): Promise<Partial<Record<Plan, PurchasesPackage>> | null> {
  const P = await sdk(uid);
  if (!P) return null;
  const out: Partial<Record<Plan, PurchasesPackage>> = {};
  for (const p of (await P.getOfferings()).current?.availablePackages ?? []) {
    const plan = planOf(p.product.identifier);
    if (plan) out[plan] = p;
  }
  return out;
}

// 스토어에 등록된 진짜 가격 (못 읽으면 null → 화면은 정해 둔 가격)
export async function storePrices(uid: string): Promise<StorePrices | null> {
  try {
    const ps = await packages(uid);
    if (!ps) return null;
    return Object.fromEntries(Object.entries(ps).map(([k, p]) => [k, { price: p.product.priceString, perMonth: p.product.pricePerMonthString }]));
  } catch {
    return null;
  }
}

export async function buy(uid: string, plan: Plan): Promise<BuyResult> {
  try {
    const pack = (await packages(uid))?.[plan];
    const P = await sdk(uid);
    if (!P || !pack) return 'unavailable';
    await P.purchasePackage(pack);
    return 'ok';
  } catch (e) {
    const { userCancelled, code } = e as { userCancelled?: boolean; code?: string };
    if (userCancelled) return 'cancelled';
    return code === '20' ? 'pending' : 'error'; // 20 = PAYMENT_PENDING_ERROR
  }
}

export async function restore(uid: string): Promise<BuyResult> {
  try {
    const P = await sdk(uid);
    if (!P) return 'unavailable';
    return (await P.restorePurchases()).activeSubscriptions.length ? 'ok' : 'none';
  } catch {
    return 'error';
  }
}
