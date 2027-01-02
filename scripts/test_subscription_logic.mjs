// 구독이 필요한지 판단·날짜 표시·알림 예약 계획·배운 말 찾기 테스트 (서버·기기 안 씀, 순수 함수만)
// 사용: TZ=Asia/Seoul node --experimental-strip-types scripts/test_subscription_logic.mjs
import { canTeach, canUseRoom, dayLabel, expiryDay, planOf } from '../mobile/src/lib/subscription.ts';
import { planNotifications } from '../mobile/src/lib/notifyPlan.ts';
import { matchMotion } from '../mobile/src/lib/motions.ts';
import { eulReul, eunNeun, euro, iya } from '../mobile/src/lib/josa.ts';

let bad = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
};
const T = (s) => new Date(s).getTime();
const acc = (o = {}) => ({ tester: false, sub: null, ...o });
const sub = (expires_at, status = 'active') => ({ product_id: 'csw.monthly', status, expires_at });
const MID = T('2026-12-20T12:00:00+09:00');

// 새 동작을 가르칠 수 있나 (서버 teach_motion과 같게)
eq('첫 동작은 무료', canTeach(acc(), 0, MID), true);
eq('둘째부터 구독', canTeach(acc(), 1, MID), false);
eq('구독 중이면 더', canTeach(acc({ sub: sub('2027-01-02T00:00:00+09:00') }), 9, MID), true);
eq('해지해도 기간 끝까지', canTeach(acc({ sub: sub('2027-01-02T00:00:00+09:00', 'cancelled') }), 1, MID), true);
eq('구독 기간이 끝나면 다시 구독', canTeach(acc({ sub: sub('2027-01-02T00:00:00+09:00') }), 1, T('2027-01-02T00:00:01+09:00')), false);
eq('테스터는 늘 가능', canTeach(acc({ tester: true }), 5, MID), true);
eq('상태를 못 읽었으면 앱은 안 막음(서버가 판단)', canTeach(null, 3), true);

// 기록에서 배운 말 찾기
const mo = (id, word) => ({ id, word, clip: {} });
const word = (t, ...ms) => matchMotion(t, ms)?.id ?? null;
eq('말이 들어 있으면', word('오늘 등산 다녀왔다', mo(1, '등산')), 1);
eq('띄어쓰기 무시', word('기타연습 30분', mo(1, '기타 연습')), 1);
eq('대소문자 무시', word('yoga 했다', mo(1, 'YOGA')), 1);
eq('없으면 기본 동작', word('책 읽음', mo(1, '등산')), null);
eq('더 긴 말이 먼저', word('아침 산책 했다', mo(2, '산책'), mo(1, '아침 산책')), 1);
eq('길이가 같으면 나중에 가르친 것', word('산책하고 등산함', mo(1, '산책'), mo(2, '등산')), 2);

// 조사
eq('조사', [iya('등산'), iya('테니스'), eulReul('노래'), eunNeun('등산'), euro('등산'), euro('테니스'), euro('물'), euro('3,000원')], ['등산이야', '테니스야', '노래를', '등산은', '등산으로', '테니스로', '물로', '3,000원으로']);

// 날짜
eq('구독 끝 날짜', expiryDay('2027-01-02T03:00:00+09:00'), '2027-01-02');
eq('날짜 글자', dayLabel('2026-12-01', '2026-11-17'), '12월 1일');
eq('해가 바뀐 가까운 날은 연도 없이', dayLabel('2027-01-02', '2026-12-27'), '1월 2일');
eq('1년 뒤는 연도까지', dayLabel('2027-12-27', '2026-12-27'), '2027년 12월 27일');
eq('상품 → 월간', planOf('csw.monthly'), 'monthly');
eq('상품 → 연간', planOf('csw.annual'), 'annual');
eq('모르는 상품', planOf('x'), null);

// 방 바꾸기: 처음 방은 누구나, 다른 방은 구독 · 테스터 · 마지막에 쓰던 방
eq('구독 없이 바닷가 방', canUseRoom(acc(), 'sea', null, MID), false);
eq('처음 방은 누구나', canUseRoom(acc(), 'basic', null, MID), true);
eq('쓰던 방은 구독이 끝나도', canUseRoom(acc(), 'sea', 'sea', MID), true);
eq('구독 중', canUseRoom(acc({ sub: sub(new Date(MID + 86400000).toISOString()) }), 'sea', null, MID), true);
eq('끝난 구독', canUseRoom(acc({ sub: sub(new Date(MID - 1).toISOString()) }), 'sea', null, MID), false);
eq('테스터', canUseRoom(acc({ tester: true }), 'sea', null, MID), true);
eq('상태를 못 읽으면 막지 않음 (서버가 판단)', canUseRoom(null, 'sea', null, MID), true);

// 알림 계획
const base = { enabled: true, time: '21:00', recordedToday: false, lines: ['a', 'b', 'c'] };
const at = (x) => new Date(x);
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const perDay = (p) => Math.max(...Object.values(p.reduce((m, x) => ({ ...m, [day(x.date)]: (m[day(x.date)] ?? 0) + 1 }), {})));
const plan = planNotifications({ ...base, now: at('2026-11-17T12:00:00') });
eq('총 개수(7일 + 일요일 8주)', plan.length, 15);
eq('하루 최대 1번', perDay(plan), 1);
eq('오늘 기록했으면 오늘 것 없음', planNotifications({ ...base, recordedToday: true, now: at('2026-11-17T12:00:00') }).some((x) => day(x.date) === '2026-11-17'), false);
eq('꺼 뒀으면 없음', planNotifications({ ...base, enabled: false, now: at('2026-11-17T12:00:00') }).length, 0);

console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
