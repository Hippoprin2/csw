// 기기 알림을 언제 무엇으로 보낼지 계획 (순수 함수, 예약은 lib/notifications.ts). 테스트: scripts/test_subscription_logic.mjs
// 규칙: 하루 최대 1회 / 오늘 이미 기록했으면 오늘 것은 안 보냄 / 앞으로 7일은 매일, 그 뒤로는 일요일만 8주
export type Planned = { date: Date; body: string; kind: 'daily' | 'weekly' };

export function planNotifications(o: {
  enabled: boolean; time: string; recordedToday: boolean; lines: string[];
  now: Date;
}): Planned[] {
  const { now } = o;
  const [h, m] = o.time.split(':').map(Number);
  const out: Planned[] = [];

  if (!o.enabled) return out;

  const seed = Math.floor(now.getTime() / 86400000);
  const at = (i: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
  const add = (date: Date, body: string, kind: Planned['kind']) => out.push({ date, body, kind });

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
