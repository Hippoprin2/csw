// 구독 잠금 판단·날짜 표시·알림 예약 계획 테스트 (서버·기기 안 씀, 순수 함수만)
// 사용: TZ=Asia/Seoul node --experimental-strip-types scripts/test_subscription_logic.mjs
import { canRecord, dayLabel, expiryDay, inTrial, planOf, trialEndDay } from '../mobile/src/lib/subscription.ts';
import { planNotifications } from '../mobile/src/lib/notifyPlan.ts';

let bad = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};
const T = (s) => new Date(s).getTime();
const END = '2026-12-01T15:00:00+00:00'; // = 12월 2일 0시(KST) → 화면은 "12월 1일까지"
const acc = (o = {}) => ({ tester: false, trial_ends_at: END, sub: null, ...o });
const sub = (expires_at, status = 'active') => ({ product_id: 'csw.monthly', status, expires_at });

// 잠금 판단 (서버 has_access와 같게)
eq('무료 마지막 날 23:59 기록 가능', canRecord(acc(), T('2026-12-01T23:59:00+09:00')), true);
eq('다음 날 0시 잠김', canRecord(acc(), T('2026-12-02T00:00:00+09:00')), false);
eq('구독 중이면 가능', canRecord(acc({ sub: sub('2027-01-02T00:00:00+09:00') }), T('2026-12-20T12:00:00+09:00')), true);
eq('해지해도 기간 끝까지 가능', canRecord(acc({ sub: sub('2027-01-02T00:00:00+09:00', 'cancelled') }), T('2026-12-20T12:00:00+09:00')), true);
eq('구독 기간 끝나면 잠김', canRecord(acc({ sub: sub('2027-01-02T00:00:00+09:00') }), T('2027-01-02T00:00:01+09:00')), false);
eq('테스터는 늘 가능', canRecord(acc({ tester: true, trial_ends_at: null }), T('2027-01-02T00:00:00+09:00')), true);
eq('상태를 못 읽었으면 앱은 안 막음(서버가 막음)', canRecord(null), true);
eq('무료 중', inTrial(acc(), T('2026-11-20T00:00:00+09:00')), true);
eq('무료 끝', inTrial(acc(), T('2026-12-02T00:00:00+09:00')), false);

// 날짜
eq('무료 끝 날짜', trialEndDay(END), '2026-12-01');
eq('구독 끝 날짜', expiryDay('2027-01-02T03:00:00+09:00'), '2027-01-02');
eq('날짜 글자', dayLabel('2026-12-01', '2026-11-17'), '12월 1일');
eq('해가 바뀐 가까운 날은 연도 없이', dayLabel('2027-01-02', '2026-12-27'), '1월 2일');
eq('1년 뒤는 연도까지', dayLabel('2027-12-27', '2026-12-27'), '2027년 12월 27일');
eq('상품 → 월간', planOf('csw.monthly'), 'monthly');
eq('상품 → 연간', planOf('csw.annual'), 'annual');
eq('모르는 상품', planOf('x'), null);

// 알림 계획
const base = { enabled: true, time: '21:00', recordedToday: false, lines: ['a', 'b', 'c'], trialEndDay: '2026-12-01' };
const at = (s) => new Date(s);
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const trial = (p) => p.filter((x) => x.kind === 'trial');
const perDay = (p) => Math.max(...Object.values(p.reduce((m, x) => ({ ...m, [day(x.date)]: (m[day(x.date)] ?? 0) + 1 }), {})));
const signup = planNotifications({ ...base, now: at('2026-11-17T12:00:00') });
eq('가입 날 예약: 이틀 전 한 번', trial(signup).map((x) => [day(x.date), x.date.getHours()]), [['2026-11-29', 21]]);
eq('문구', trial(signup)[0].body, '무료 이용은 12월 1일까지야. 방이랑 지난 기록은 그대로 있어.');
eq('하루 최대 1번', perDay(signup), 1);
const sameWeek = planNotifications({ ...base, now: at('2026-11-27T12:00:00') });
eq('그날 매일 알림 대신 나감', sameWeek.filter((x) => day(x.date) === '2026-11-29').map((x) => x.kind), ['trial']);
eq('다른 날은 매일 알림 그대로', sameWeek.filter((x) => day(x.date) === '2026-11-28').map((x) => x.kind), ['daily']);
eq('그날 이미 기록했어도 나감', trial(planNotifications({ ...base, recordedToday: true, now: at('2026-11-29T12:00:00') })).length, 1);
eq('시각이 지났으면 안 나감', trial(planNotifications({ ...base, now: at('2026-11-29T21:30:00') })).length, 0);
eq('구독 중·무료 없음이면 안 나감', trial(planNotifications({ ...base, trialEndDay: null, now: at('2026-11-17T12:00:00') })).length, 0);
eq('매일 알림을 꺼도 이틀 전 안내만 나감', planNotifications({ ...base, enabled: false, now: at('2026-11-17T12:00:00') }).map((x) => x.kind), ['trial']);
eq('예전 규칙: 오늘 기록했으면 오늘 것 없음', planNotifications({ ...base, trialEndDay: null, recordedToday: true, now: at('2026-11-17T12:00:00') }).some((x) => day(x.date) === '2026-11-17'), false);
eq('예전 규칙: 총 개수(7일 + 일요일 8주)', planNotifications({ ...base, trialEndDay: null, now: at('2026-11-17T12:00:00') }).length, 15);

console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
