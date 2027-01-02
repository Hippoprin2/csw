// '동작 만들기' (MONETIZATION 5-2장): 움직임 + 소품 조합을 골라 '이 말이 나오면 해 줘'라고 가르침.
// 조합 목록은 서버 maker_clips, 클립 파일은 공개 저장소 → 소품을 더해도 앱 업데이트가 필요 없음
export type MakerClip = {
  id: string; prop: string; prop_name: string; prop_sort: number; move: string; move_name: string; move_sort: number; duration_ms: number; ver: number;
};
export type Motion = { id: number; word: string; clip: MakerClip };

const BASE = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/motions`;
export const clipUrl = (c: Pick<MakerClip, 'id' | 'ver'>) => `${BASE}/${c.id}.v${c.ver}.webp`;
export const thumbUrl = (c: Pick<MakerClip, 'id' | 'ver'>) => `${BASE}/${c.id}.v${c.ver}.thumb.webp`;

const plain = (s: string) => s.replace(/\s+/g, '').toLowerCase();

// 기록에 나온 말로 동작 고르기 (띄어쓰기·대소문자 무시). 여러 개면 더 긴 말, 길이가 같으면 나중에 가르친 것
export function matchMotion(text: string, motions: Motion[]): Motion | null {
  const t = plain(text);
  return motions.filter((m) => t.includes(plain(m.word)))
    .sort((a, b) => plain(b.word).length - plain(a.word).length || b.id - a.id)[0] ?? null;
}
