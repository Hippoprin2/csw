import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { iGa } from '@/lib/josa';
import { planNotifications } from '@/lib/notifyPlan';

// S3 하루 알림 + S4 일요일 주간 돌아보기 + P3 무료 끝나기 이틀 전 안내. 로컬 예약 알림만 (서버 푸시 없음).
// 언제 무엇을 보낼지는 lib/notifyPlan.ts. 앱을 7일 안 열면 자연스럽게 주 1회로 줄고, 다시 열면 매일로 복귀.
// 문구: 질문형·초대형만. 부재·숫자·죄책감·명령형 금지.

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true,
  }),
});

const daily = (pet: string) => [
  '오늘 해낸 거 하나만 알려줄래?',
  '물 한 잔 마신 것도 승리야. 오늘은 뭐 했어?',
  `${iGa(pet)} 오늘 이야기 듣고 싶대`,
  '아주 작은 일이어도 좋아. 오늘 해낸 거 있어?',
  '오늘 하루, 잘 넘긴 일 하나 같이 떠올려볼까?',
  '침대 정리도, 답장 하나도 다 승리야. 오늘은?',
  `${iGa(pet)} 유리병에 구슬 넣을 준비 됐대`,
  '오늘의 작은 승리, 들려줄래?',
  '오늘 너를 위해 한 일 하나만 적어볼까?',
  '하루 중에 "이건 했다" 싶은 거 있어?',
];

export async function askPermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

export async function hasPermission() {
  return (await Notifications.getPermissionsAsync()).granted;
}

type Opts = { enabled: boolean; time: string; petName: string; recordedToday: boolean; trialEndDay: string | null };

// 지우고 다시 잡는 일이 겹치면 같은 알림이 두 번 잡히므로 한 번에 하나씩
let queue: Promise<void> = Promise.resolve();
export function reschedule(opts: Opts): Promise<void> {
  queue = queue.catch(() => {}).then(() => run(opts));
  return queue;
}

async function run(opts: Opts) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!(await hasPermission())) return;
  const plan = planNotifications({ ...opts, lines: daily(opts.petName), now: new Date() });
  if (!plan.length) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('daily', { name: '하루 알림', importance: 3 /* DEFAULT */ });
  }
  for (const p of plan) {
    await Notifications.scheduleNotificationAsync({
      content: { title: opts.petName, body: p.body, data: { kind: p.kind } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.date, channelId: 'daily' },
    });
  }
}
