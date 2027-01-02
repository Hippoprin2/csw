// 구독 판단과 표시 (MONETIZATION 0·5-2장). 순수 함수만 — 테스트: scripts/test_subscription_logic.mjs
// 기록은 늘 무료(K0). 구독이 필요한 것은 '두 번째 동작부터'와 '처음 방이 아닌 방'뿐이고, 진짜 기준은 서버(teach_motion·set_room). 여기는 화면을 미리 맞게 보여주는 용도.
export type Plan = 'monthly' | 'annual';
export type Sub = { product_id: string; status: 'active' | 'cancelled' | 'grace'; expires_at: string };
export type Access = { tester: boolean; sub: Sub | null };

// 월·연 같은 무게 (Y3): 할인율·추천 배지 없음. 스토어에서 가격을 읽으면 그 가격을 보여 줌 (lib/purchases.ts)
export const PLANS: Record<Plan, { name: string; price: string; per: string; every: string }> = {
  monthly: { name: '월간', price: '3,000원', per: '매달', every: '매달' },
  annual: { name: '연간', price: '24,000원', per: '1년 · 월 2,000원꼴', every: '매년' },
};

const future = (iso: string | null | undefined, now: number) => !!iso && new Date(iso).getTime() > now;

export const activeSub = (a: Access | null, now = Date.now()) => (a?.sub && future(a.sub.expires_at, now) ? a.sub : null);
// 새 동작을 가르칠 수 있나: 첫 하나는 무료(K3), 그다음은 구독. 상태를 못 읽었으면(null) 막지 않음 → 서버가 subscription_required로 알려줌
export const canTeach = (a: Access | null, taught: number, now = Date.now()) => taught < 1 || !a || a.tester || !!activeSub(a, now);
// 이 방을 쓸 수 있나: 처음 방은 누구나, 다른 방은 구독. kept = 구독 중 마지막으로 고른 방은 구독이 끝나도 그대로
export const canUseRoom = (a: Access | null, room: string, kept?: string | null, now = Date.now()) =>
  room === 'basic' || room === kept || !a || a.tester || !!activeSub(a, now);

// 상품 이름 → 요금제 (csw.monthly / csw.annual). 모르는 상품이면 null
export const planOf = (productId: string): Plan | null =>
  /month/i.test(productId) ? 'monthly' : /annual|year/i.test(productId) ? 'annual' : null;

const kstDay = (ms: number) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
export const expiryDay = (iso: string) => kstDay(new Date(iso).getTime());

// '12월 1일'. 반년 넘게 떨어진 다른 해 날짜만 연도를 붙임 (연간 구독의 다음 결제일)
export function dayLabel(day: string, today = kstDay(Date.now())) {
  const [y, m, d] = day.split('-').map(Number);
  const far = day.slice(0, 4) !== today.slice(0, 4) && Math.abs(Date.parse(day) - Date.parse(today)) > 183 * 86400000;
  return `${far ? `${y}년 ` : ''}${m}월 ${d}일`;
}
