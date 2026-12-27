import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { track } from '@/lib/analytics';
import { legalInApp, openLegal } from '@/lib/legal';
import { PLANS, dayLabel, inTrial, trialEndDay, type Plan } from '@/lib/subscription';
import { kstToday } from '@/lib/dates';
import { useApp } from '@/state/app';

import { Btn } from './kit';
import { Sheet, st as sheetSt } from './Sheet';
import { C, R } from './theme';

const CANCEL_PATH = Platform.OS === 'android'
  ? 'Google Play 프로필 › 결제 및 정기 결제 › 정기 결제'
  : 'iPhone 설정 › Apple 계정 › 구독';

// 구독 시트 (MONETIZATION 5장 5·6번, 시안 design/monetization/sheet2 · design/onboarding/sheet5)
// 여는 곳은 둘뿐: 권한이 없을 때 홈 입력 알약, 설정 › 구독 둘러보기. 무료 기간 중이면 위쪽 문구만 다름(O7-A)
// ⚠ 결제 연결 전 (2026-12-27): 구독·복원 버튼은 안내만 띄움 → RevenueCat 연동 때 notReady 자리를 바꾼다 (LAUNCH 4장)
export function SubscribeSheet({ visible, onClose, from }: { visible: boolean; onClose: () => void; from: 'input' | 'settings' }) {
  const { access } = useApp();
  const [plan, setPlan] = useState<Plan>('monthly'); // 처음 선택은 월 (Y3)
  const [note, setNote] = useState('');
  const [away, setAway] = useState(false); // 약관을 보러 간 동안 시트(Modal)를 내림. 안 내리면 약관 화면 위에 남음
  const [was, setWas] = useState(visible);
  if (visible !== was) { // 열 때마다 처음 상태로 (렌더 중 파생: 이펙트 안 setState 금지 규칙)
    setWas(visible);
    if (visible) { setPlan('monthly'); setNote(''); setAway(false); }
  }
  useEffect(() => { if (visible) track('paywall_viewed', { from }); }, [visible, from]);
  useFocusEffect(useCallback(() => { setAway(false); }, [])); // 약관에서 돌아오면 고르던 그대로 다시 보임

  const legal = (doc: 'terms' | 'privacy') => {
    if (!legalInApp(doc)) { openLegal(doc); return; }
    setAway(true);
    setTimeout(() => openLegal(doc), 350);
  };
  const notReady = () => setNote('결제는 아직 준비 중이야.\n지금은 구독도 복원도 되지 않고, 돈도 나가지 않아.');

  const early = inTrial(access);
  const P = PLANS[plan];
  return (
    <Sheet visible={visible && !away} onClose={onClose}>
      <Text style={sheetSt.title}>{early ? '미리 구독할 수도 있어' : '기록을 이어가려면 구독이 필요해'}</Text>
      {early ? (
        <View style={[st.box, st.early]}>
          <Text style={st.boxText}>
            지금 구독하면 <Text style={st.strong}>오늘({dayLabel(kstToday())})부터 결제</Text>돼.{'\n'}
            <Text style={st.strong}>{dayLabel(trialEndDay(access!.trial_ends_at!))}까지는</Text> 구독 안 해도 무료라, 그때 골라도 괜찮아.
          </Text>
        </View>
      ) : (
        <View style={st.box}>
          <Text style={st.boxText}>
            구독하지 않아도 그대로야 · <Text style={st.keep}>지난 기록 보기·내보내기</Text> · <Text style={st.keep}>방·단짝·텃밭·마당</Text> · <Text style={st.keep}>가진 씨앗과 소품</Text>
          </Text>
        </View>
      )}

      <View style={st.plans} accessibilityRole="radiogroup">
        {(['monthly', 'annual'] as const).map((k) => {
          const on = plan === k;
          return (
            <Pressable key={k} onPress={() => setPlan(k)} style={[st.plan, on && st.planOn]} accessibilityRole="radio"
              accessibilityState={{ checked: on }} accessibilityLabel={`${PLANS[k].name} ${PLANS[k].price}, ${PLANS[k].per}`}>
              <Text style={st.planName}>{PLANS[k].name}</Text>
              <Text style={st.planPrice}>{PLANS[k].price}</Text>
              <Text style={st.planPer}>{PLANS[k].per}</Text>
              <View style={[st.radio, on && st.radioOn]} />
            </Pressable>
          );
        })}
      </View>

      <Btn title={P.buy} onPress={notReady} />
      {note ? <Text style={st.note} accessibilityLiveRegion="polite">{note}</Text> : null}
      <Text style={st.fine}>
        {P.every} 같은 날 자동 갱신 · 해지는 {CANCEL_PATH}{'\n'}
        결제한 금액과 남은 기간은 환불되지 않아요{'\n'}(법령에 따라 철회할 수 있는 경우는 제외)
      </Text>
      <View style={st.links}>
        <Pressable onPress={notReady} hitSlop={8} accessibilityRole="button"><Text style={st.link}>구매 복원</Text></Pressable>
        <Text style={st.sep}>·</Text>
        <Pressable onPress={() => legal('terms')} hitSlop={8} accessibilityRole="link"><Text style={st.link}>이용약관</Text></Pressable>
        <Text style={st.sep}>·</Text>
        <Pressable onPress={() => legal('privacy')} hitSlop={8} accessibilityRole="link"><Text style={st.link}>개인정보처리방침</Text></Pressable>
      </View>
      <Btn title="나중에" kind="ghost" onPress={onClose} />
    </Sheet>
  );
}

const st = StyleSheet.create({
  box: { backgroundColor: C.card, borderRadius: R.card, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 14 },
  early: { backgroundColor: C.notice },
  boxText: { fontSize: 13.5, lineHeight: 22, color: C.ink },
  strong: { fontWeight: '800' },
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
});
