// 구독·무료 기간 판단과 표시 (MONETIZATION 1·4·5장). 순수 함수만 — 테스트: scripts/test_subscription_logic.mjs
// 잠금의 진짜 기준은 서버 has_access(record_win이 확인). 여기는 화면을 미리 맞게 보여주는 용도.
export type Plan = 'monthly' | 'annual';
export type Sub = { product_id: string; status: 'active' | 'cancelled' | 'grace'; expires_at: string };
export type Access = { tester: boolean; trial_ends_at: string | null; sub: Sub | null };

// 월·연 같은 무게 (Y3): 할인율·추천 배지 없음. 결제를 연결하면 가격은 스토어(RevenueCat offerings)에서 읽는다
export const PLANS: Record<Plan, { name: string; price: string; per: string; buy: string; every: string }> = {
  monthly: { name: '월간', price: '3,000원', per: '매달', buy: '월 3,000원으로 구독하기', every: '매달' },
  annual: { name: '연간', price: '24,000원', per: '1년 · 월 2,000원꼴', buy: '연 24,000원으로 구독하기', every: '매년' },
};

const future = (iso: string | null | undefined, now: number) => !!iso && new Date(iso).getTime() > now;

export const inTrial = (a: Access | null, now = Date.now()) => future(a?.trial_ends_at, now);
export const activeSub = (a: Access | null, now = Date.now()) => (a?.sub && future(a.sub.expires_at, now) ? a.sub : null);
// 상태를 아직 못 읽었으면(null) 막지 않음 → 정말 끝났으면 서버가 subscription_required로 알려줌
export const canRecord = (a: Access | null, now = Date.now()) => !a || a.tester || inTrial(a, now) || !!activeSub(a, now);

// 상품 이름 → 요금제 (csw.monthly / csw.annual). 모르는 상품이면 null
export const planOf = (productId: string): Plan | null =>
  /month/i.test(productId) ? 'monthly' : /annual|year/i.test(productId) ? 'annual' : null;

const kstDay = (ms: number) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
// 무료 끝은 그날 24시(= 다음 날 0시 KST)로 저장돼 있어 1ms 앞의 날짜가 "○월 ○일까지"
export const trialEndDay = (iso: string) => kstDay(new Date(iso).getTime() - 1);
export const expiryDay = (iso: string) => kstDay(new Date(iso).getTime());

// '12월 1일'. 반년 넘게 떨어진 다른 해 날짜만 연도를 붙임 (연간 구독의 다음 결제일)
export function dayLabel(day: string, today = kstDay(Date.now())) {
  const [y, m, d] = day.split('-').map(Number);
  const far = day.slice(0, 4) !== today.slice(0, 4) && Math.abs(Date.parse(day) - Date.parse(today)) > 183 * 86400000;
  return `${far ? `${y}년 ` : ''}${m}월 ${d}일`;
}
