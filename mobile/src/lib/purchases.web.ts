import type { BuyResult, StorePrices } from './purchases';
import type { Plan } from './subscription';

// 웹 테스트판은 스토어 결제가 없음. scripts/check_maker.mjs가 결제 뒤 화면을 보려고 가짜 결과를 넣을 때만 씀
type Fake = { buy?: BuyResult; restore?: BuyResult; prices?: StorePrices };
const fake = () => (globalThis as { __cswPurchases?: Fake }).__cswPurchases;

export async function storePrices(_uid: string): Promise<StorePrices | null> { return fake()?.prices ?? null; }
export async function buy(_uid: string, _plan: Plan): Promise<BuyResult> { return fake()?.buy ?? 'unavailable'; }
export async function restore(_uid: string): Promise<BuyResult> { return fake()?.restore ?? 'unavailable'; }
