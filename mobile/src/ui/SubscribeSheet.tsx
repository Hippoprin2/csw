import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ROOMS } from '@/data/roomThemes';
import { track } from '@/lib/analytics';
import { legalInApp, openLegal } from '@/lib/legal';
import { eulReul, eunNeun, euro } from '@/lib/josa';
import type { Motion } from '@/lib/motions';
import { buy, restore, storePrices, type BuyResult, type StorePrices } from '@/lib/purchases';
import { PLANS, activeSub, type Plan } from '@/lib/subscription';
import { useApp } from '@/state/app';

import { Btn } from './kit';
import { Sheet, st as sheetSt } from './Sheet';
import { C, R } from './theme';

const CANCEL_PATH = Platform.OS === 'android'
  ? 'Google Play 프로필 › 결제 및 정기 결제 › 정기 결제'
  : 'iPhone 설정 › Apple 계정 › 구독';

// 구독 시트 (MONETIZATION 5-2·5-3장, 시안 design/monetization/maker/sheet3). 기록은 늘 무료, 구독 = 동작을 더 가르치기 + 방 바꾸기
// 여는 곳은 셋뿐: 동작 만들기에서 둘째 동작을 '알려주기' 할 때, 방 바꾸기에서 처음 방이 아닌 방을 누를 때, 설정 › 구독 둘러보기
// 구독 권한은 서버가 결제 알림(웹훅)을 받아야 생김 → 산 뒤 잠깐 기다리며 확인
const WAIT_TRIES = 12, WAIT_MS = 2000;
const NOTES: Partial<Record<BuyResult, string>> = {
  unavailable: '결제는 아직 준비 중이야.\n지금은 구독도 복원도 되지 않고, 돈도 나가지 않아.',
  none: '복원할 구독을 찾지 못했어.\n구독한 Apple·Google 계정으로 로그인돼 있는지 봐 줘.',
  pending: '결제 승인을 기다리는 중이야.\n승인되면 바로 쓸 수 있어.',
  error: '결제가 끝나지 않았어. 잠시 뒤에 다시 해볼래?',
};
const LATE = '결제는 됐는데 확인이 조금 늦어지고 있어.\n잠시 뒤에 다시 열어 봐 줘.';

// 지금 실제로 고를 수 있는 방만 이름으로 적음 (없는 것을 약속하지 않음)
const ROOM_NAMES = ROOMS.filter((r) => r.id !== 'basic').map((r) => r.name).join('·');
const TITLE = { maker: () => '더 가르치려면 구독이 필요해', room: (n?: string) => `${eunNeun(n ?? '')} 구독하면 쓸 수 있어`, settings: () => '이런 걸 더 할 수 있어' };

export function SubscribeSheet({ visible, onClose, from, taught = [], next, room, onSubscribed, onReplace }: {
  visible: boolean; onClose: () => void; from: 'maker' | 'room' | 'settings'; room?: string; // room: 고르려던 방 이름
  taught?: Motion[]; next?: string; // maker: 이미 가르친 동작 / 지금 가르치려는 말
  onSubscribed?: () => void; onReplace?: () => void;
}) {
  const { session, reloadAccess } = useApp();
  const uid = session?.user.id;
  const [plan, setPlan] = useState<Plan>('monthly'); // 처음 선택은 월 (Y3)
  const [prices, setPrices] = useState<StorePrices | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<null | 'buy' | 'restore'>(null);
  const [away, setAway] = useState(false); // 약관을 보러 간 동안 시트(Modal)를 내림. 안 내리면 약관 화면 위에 남음
  const [was, setWas] = useState(visible);
  if (visible !== was) { // 열 때마다 처음 상태로 (렌더 중 파생: 이펙트 안 setState 금지 규칙)
    setWas(visible);
    if (visible) { setPlan('monthly'); setNote(''); setAway(false); }
  }
  const open = useRef(visible); // 확인을 기다리는 사이 닫았으면 이어서 하지 않음
  useEffect(() => { open.current = visible; }, [visible]);
  useEffect(() => { if (visible) track('paywall_viewed', { from }); }, [visible, from]);
  useEffect(() => { if (visible && uid) storePrices(uid).then(setPrices); }, [visible, uid]);
  useFocusEffect(useCallback(() => { setAway(false); }, [])); // 약관에서 돌아오면 고르던 그대로 다시 보임

  const legal = (doc: 'terms' | 'privacy') => {
    if (!legalInApp(doc)) { openLegal(doc); return; }
    setAway(true);
    setTimeout(() => openLegal(doc), 350);
  };

  async function run(what: 'buy' | 'restore') {
    if (!uid || busy) return;
    setBusy(what); setNote('');
    try {
      const r = what === 'buy' ? await buy(uid, plan) : await restore(uid);
      track('purchase_result', { what, result: r, ...(what === 'buy' ? { plan } : {}) });
      if (r !== 'ok') { setNote(NOTES[r] ?? ''); return; } // 취소는 조용히
      for (let i = 0; i < WAIT_TRIES; i++) {
        if (activeSub(await reloadAccess())) {
          if (!open.current) return;
          if (onSubscribed) onSubscribed(); else onClose();
          return;
        }
        await new Promise((done) => setTimeout(done, WAIT_MS));
      }
      setNote(LATE);
    } finally {
      setBusy(null);
    }
  }

  const P = { ...PLANS[plan], price: prices?.[plan]?.price ?? PLANS[plan].price };
  const one = from === 'maker' && taught.length === 1 ? taught[0] : null;
  const priceOf = (k: Plan) => prices?.[k]?.price ?? PLANS[k].price;
  const perOf = (k: Plan) => (k === 'annual' && prices?.annual?.perMonth ? `1년 · 월 ${prices.annual.perMonth}꼴` : PLANS[k].per);
  return (
    <Sheet visible={visible && !away} onClose={onClose}>
      <Text style={sheetSt.title}>{TITLE[from](room)}</Text>
      <Text style={[sheetSt.body, { marginBottom: 12 }]}>{from === 'settings' ? '첫 동작은 무료야. ' : ''}구독하면 동작을 계속 더 만들고, {ROOM_NAMES}도 쓸 수 있어.</Text>
      <View style={st.box}>
        {one ? <Text style={st.boxOne}>{eunNeun(one.word)} 구독하지 않아도 그대로 네 거야</Text> : from === 'room' ? (
          <Text style={st.boxOne}>구독이 끝나도 쓰던 방은 그대로야</Text>
        ) : (
          <Text style={st.boxText}>
            구독하지 않아도 그대로야 · <Text style={st.keep}>기록하기·지난 기록</Text> · <Text style={st.keep}>방·텃밭·마당</Text> · <Text style={st.keep}>가르친 동작</Text>
          </Text>
        )}
      </View>

      <View style={st.plans} accessibilityRole="radiogroup">
        {(['monthly', 'annual'] as const).map((k) => {
          const on = plan === k;
          return (
            <Pressable key={k} onPress={() => setPlan(k)} style={[st.plan, on && st.planOn]} accessibilityRole="radio"
              accessibilityState={{ checked: on }} accessibilityLabel={`${PLANS[k].name} ${priceOf(k)}, ${perOf(k)}`}>
              <Text style={st.planName}>{PLANS[k].name}</Text>
              <Text style={st.planPrice}>{priceOf(k)}</Text>
              <Text style={st.planPer}>{perOf(k)}</Text>
              <View style={[st.radio, on && st.radioOn]} />
            </Pressable>
          );
        })}
      </View>

      <Btn title={`${plan === 'monthly' ? '월' : '연'} ${euro(P.price)} 구독하기`} onPress={() => run('buy')} loading={busy === 'buy'} disabled={busy === 'restore'} />
      {note ? <Text style={st.note} accessibilityLiveRegion="polite">{note}</Text> : null}
      <Text style={st.fine}>
        {P.every} 같은 날 자동 갱신 · 해지는 {CANCEL_PATH}{'\n'}
        결제 후 7일 안에 새 동작이나 방을 쓰지 않았다면 환불받을 수 있어요{'\n'}
        쓴 뒤에는 남은 기간이 환불되지 않아요 (법령에 따른 경우는 제외)
      </Text>
      <View style={st.links}>
        <Pressable onPress={() => run('restore')} disabled={!!busy} hitSlop={8} accessibilityRole="button"><Text style={st.link}>{busy === 'restore' ? '찾는 중…' : '구매 복원'}</Text></Pressable>
        <Text style={st.sep}>·</Text>
        <Pressable onPress={() => legal('terms')} hitSlop={8} accessibilityRole="link"><Text style={st.link}>이용약관</Text></Pressable>
        <Text style={st.sep}>·</Text>
        <Pressable onPress={() => legal('privacy')} hitSlop={8} accessibilityRole="link"><Text style={st.link}>개인정보처리방침</Text></Pressable>
      </View>
      {one && next && onReplace ? (
        <Pressable onPress={onReplace} disabled={!!busy} hitSlop={6} style={st.replace} accessibilityRole="button">
          <Text style={st.replaceText}>구독 없이 {eulReul(one.word)} {euro(next)} 바꾸기</Text>
        </Pressable>
      ) : null}
      <Btn title="나중에" kind="ghost" onPress={onClose} />
    </Sheet>
  );
}

const st = StyleSheet.create({
  box: { backgroundColor: C.card, borderRadius: R.card, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 14 },
  boxText: { fontSize: 13.5, lineHeight: 22, color: C.ink },
  boxOne: { fontSize: 14, fontWeight: '800', color: C.accentInk, textAlign: 'center' },
  keep: { fontWeight: '700', color: C.accentInk },
  plans: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  plan: { flex: 1, backgroundColor: C.card, borderRadius: R.card, padding: 12, borderWidth: 2, borderColor: C.card },
  planOn: { backgroundColor: C.accentBg, borderColor: C.accent }, // 고른 쪽 표시 (확정 시안의 민트 테두리)
  planName: { fontSize: 13, fontWeight: '700', color: C.muted },
  planPrice: { fontSize: 21, fontWeight: '800', color: C.ink, marginTop: 4, marginBottom: 2 },
  planPer: { fontSize: 12.5, color: C.muted },
  radio: { position: 'absolute', right: 11, top: 11, width: 20, height: 20, borderRadius: R.pill, backgroundColor: C.white, borderWidth: 5, borderColor: C.white },
  radioOn: { backgroundColor: C.accent, borderColor: C.white },
  note: { fontSize: 13, lineHeight: 19, color: C.ink, textAlign: 'center', marginTop: 10, marginHorizontal: 6 },
  fine: { fontSize: 11.5, lineHeight: 18, color: C.muted, textAlign: 'center', marginTop: 10 },
  links: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 8, marginBottom: 4 },
  link: { fontSize: 12, color: C.muted, textDecorationLine: 'underline' },
  sep: { fontSize: 12, color: C.muted },
  replace: { alignItems: 'center', paddingVertical: 12 },
  replaceText: { fontSize: 14, fontWeight: '800', color: C.accentInk, textAlign: 'center' },
});
