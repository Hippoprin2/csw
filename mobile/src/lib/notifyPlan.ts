// 기기 알림을 언제 무엇으로 보낼지 계획 (순수 함수, 예약은 lib/notifications.ts). 테스트: scripts/test_subscription_logic.mjs
// 규칙: 하루 최대 1회 / 오늘 이미 기록했으면 오늘 것은 안 보냄 / 앞으로 7일은 매일, 그 뒤로는 일요일만 8주
// 무료 끝나기 이틀 전(P3): 날짜로 한 번. 그날은 매일 알림 대신 이것만. 매일 알림을 꺼 뒀어도 보냄(기기 알림 권한이 있을 때)
export type Planned = { date: Date; body: string; kind: 'daily' | 'weekly' | 'trial' };

export function planNotifications(o: {
  enabled: boolean; time: string; recordedToday: boolean; lines: string[];
  trialEndDay: string | null; // 'YYYY-MM-DD' = "○월 ○일까지 무료"의 그날. 구독 중이거나 무료가 없으면 null
  now: Date;
}): Planned[] {
  const { now } = o;
  const [h, m] = o.time.split(':').map(Number);
  const out: Planned[] = [];

  let trialAt: Date | null = null;
  if (o.trialEndDay) {
    const [y, mo, d] = o.trialEndDay.split('-').map(Number);
    const date = new Date(y, mo - 1, d - 2, h, m);
    if (date > now) {
      trialAt = date;
      // 구독 권유 문장은 넣지 않음 (2026-11-16 법 검토), "N일 남음"도 없음
      out.push({ date, body: `무료 이용은 ${mo}월 ${d}일까지야. 방이랑 지난 기록은 그대로 있어.`, kind: 'trial' });
    }
  }
  if (!o.enabled) return out;

  const seed = Math.floor(now.getTime() / 86400000);
  const at = (i: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
  const add = (date: Date, body: string, kind: Planned['kind']) => {
    if (trialAt?.toDateString() !== date.toDateString()) out.push({ date, body, kind });
  };

  for (let i = 0; i < 7; i++) {
    const date = at(i);
    if (date <= now) continue;
    const sunday = date.getDay() === 0;
    if (i === 0 && o.recordedToday && !sunday) continue;
    if (sunday) add(date, '이번 주 유리병이 준비됐어. 같이 돌아볼래?', 'weekly');
    else add(date, o.lines[(seed + i) % o.lines.length], 'daily');
  }
  // 7일 뒤부터는 일요일만 8주
  for (let i = 7, sundays = 0; sundays < 8; i++) {
    const date = at(i);
    if (date.getDay() !== 0) continue;
    sundays++;
    add(date, '이번 주에 한 가장 작은 일 하나만 떠올려볼래?', 'weekly');
  }
  return out;
}
