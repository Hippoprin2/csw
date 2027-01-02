// 이름 끝 받침에 따라 조사 고르기 ('단단' → '단단이', '보리' → '보리가'). 한글이 아니면 받침 없음으로
export function hasBatchim(name: string) {
  const c = name.trim().charCodeAt(name.trim().length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
}
export const iGa = (name: string) => name + (hasBatchim(name) ? '이' : '가');
export const eulReul = (w: string) => w + (hasBatchim(w) ? '을' : '를');
export const eunNeun = (w: string) => w + (hasBatchim(w) ? '은' : '는');
export const iya = (w: string) => w + (hasBatchim(w) ? '이야' : '야');
// '로/으로': ㄹ 받침은 '로' (테니스로, 등산으로, 물로)
export const euro = (w: string) => w + (hasBatchim(w) && (w.trim().charCodeAt(w.trim().length - 1) - 0xac00) % 28 !== 8 ? '으로' : '로');
