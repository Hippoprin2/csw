import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, friendlyError } from '@/lib/api';
import { track } from '@/lib/analytics';
import { eulReul, iGa } from '@/lib/josa';
import { clipUrl, thumbUrl, type MakerClip, type Motion } from '@/lib/motions';
import { replayUri } from '@/lib/replay';
import { safetyKeywordHit } from '@/lib/safety';
import { canTeach } from '@/lib/subscription';
import { useApp } from '@/state/app';
import { Btn, H } from '@/ui/kit';
import { Pet } from '@/ui/Pet';
import { Confirm, Sheet, st as sheetSt } from '@/ui/Sheet';
import { SubscribeSheet } from '@/ui/SubscribeSheet';
import { C, H as HT, R } from '@/ui/theme';

const WEB_NO_OUTLINE = (Platform.OS === 'web' ? { outlineStyle: 'none' } : null) as unknown as TextStyle;
const PREVIEW_W = 196; // 미리 보기 하마 너비 (카드 높이 = 4/3배)
const AGAIN_MS = 500; // 한 번 하고 쉬었다 다시
const FIRST = { prop: 'hike', move: 'walk' };
const nowKey = () => Date.now();

type Draft = { id: number | null; prop: string; move: string; word: string }; // id = 바꾸는 중인 동작, null = 새로

// 미리 보기: 고른 조합을 되풀이. 받는 동안은 가만히 서 있음
function Preview({ clip }: { clip: MakerClip }) {
  const play = () => ({ key: nowKey(), uri: replayUri(clipUrl(clip)) });
  const [now, setNow] = useState(play);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const again = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setNow(play()), AGAIN_MS); };
  return <Pet size={PREVIEW_W} onDone={again} action={{ kind: 'cheer', key: now.key, remote: { uri: now.uri, ms: clip.duration_ms, strict: true } }} />;
}

// 꾸미기 › 동작 만들기 (MONETIZATION 5-2장, 시안 design/monetization/maker sheet2·3)
// 고르고 보는 것은 누구나 자유. 첫 동작은 무료, 둘째부터 '알려주기'를 눌렀을 때만 구독 시트.
// 무료는 하나 가르치면 끝(가르치기 전에 한 번 확인), 고치기는 구독 중에만 (2027-01-02 대표 결정). 가르친 것은 구독이 끝나도 남음
export default function Maker() {
  const { profile, motions, reloadMotions, access } = useApp();
  const pet = profile?.pet_name ?? '단짝';
  const [clips, setClips] = useState<MakerClip[] | null>(null);
  const [shared, setShared] = useState<{ clip_id: string; name: string }[]>([]);
  const [draft, setDraft] = useState<Draft | null>(motions.length ? null : { id: null, ...FIRST, word: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [paywall, setPaywall] = useState(false);
  const [sure, setSure] = useState(false); // 무료 하나를 가르치기 전 확인
  const [ask, setAsk] = useState(false);
  const [askWord, setAskWord] = useState('');

  const load = useCallback(() => {
    api.makerClips().then(setClips).catch((e) => setErr(friendlyError(e)));
    api.sharedMotions().then(setShared).catch(() => {}); // 없어도 만들기는 됨
  }, []);
  useEffect(() => { load(); track('maker_opened'); }, [load]);

  const find = (prop: string, move: string) => clips?.find((c) => c.prop === prop && c.move === move);
  const props = (clips ?? []).filter((c, i, a) => a.findIndex((x) => x.prop === c.prop) === i);
  const moves = [...(clips ?? [])].sort((a, b) => a.move_sort - b.move_sort).filter((c, i, a) => a.findIndex((x) => x.move === c.move) === i);
  const subscribed = canTeach(access, 1); // 더 가르치기·고치기 (상태를 못 읽었으면 true, 서버가 판단)
  const clip = draft ? find(draft.prop, draft.move) : undefined;
  const word = draft?.word.trim() ?? '';

  const edit = (d: Draft) => { setErr(''); setMsg(''); setDraft(d); };
  const pick = (patch: Partial<Draft>) => { setErr(''); setDraft((d) => (d ? { ...d, ...patch } : d)); };
  // 지금 움직임과 안 어울리는 소품을 고르면 되는 움직임으로
  const pickProp = (prop: string) => pick({ prop, move: find(prop, draft!.move) ? draft!.move : clips!.find((c) => c.prop === prop)!.move });
  const change = (m: Motion) => edit({ id: m.id, prop: m.clip.prop, move: m.clip.move, word: m.word });

  // id: 이미 가르친 동작을 이것으로 바꿈 / null: 새로 가르침
  async function save(id: number | null) {
    if (!clip || !word || busy) return;
    if (safetyKeywordHit(word)) { setErr('다른 말로 알려줄래?'); return; } // 저장하지 않음. 이런 말이 든 기록에는 늘 곁에 앉음
    setBusy(true); setErr('');
    try {
      if (id === null) await api.teachMotion(clip.id, word);
      else await api.changeMotion(id, clip.id, word);
      track(id === null ? 'motion_taught' : 'motion_changed', { clip: clip.id });
      await reloadMotions();
      setPaywall(false); setDraft(null);
      setMsg(`${iGa(pet)} ${eulReul(word)} 배웠어!`);
    } catch (e) {
      if ((e as { message?: string })?.message?.includes('subscription_required')) setPaywall(true);
      else { setPaywall(false); setErr(friendlyError(e)); }
    } finally {
      setBusy(false);
    }
  }
  const submit = () => {
    if (!draft || !word) return;
    if (safetyKeywordHit(word)) { save(draft.id); return; }
    if (motions.length && !subscribed) setPaywall(true);
    else if (!motions.length && !(access && subscribed)) setSure(true);
    else save(draft.id);
  };

  function sendAsk() {
    const w = askWord.trim();
    if (!w) return;
    if (!safetyKeywordHit(w)) { api.requestMotion(w, 'prop').catch(() => {}); track('motion_requested'); }
    setAsk(false); setAskWord('');
    setMsg('알려줘서 고마워! 많이 모이는 것부터 배워 올게.');
  }

  const close = () => {
    if (!draft || !motions.length) { router.back(); return; }
    setErr(''); setDraft(null);
  };

  return (
    <SafeAreaView style={st.wrap} edges={['top', 'bottom']}>
      <View style={st.head}>
        <H style={{ marginTop: 0, marginBottom: 0 }}>{draft?.id ? '동작 바꾸기' : '동작 만들기'}</H>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button"><Text style={st.close}>{draft && motions.length ? '뒤로' : '닫기'}</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        {msg ? <Text style={st.msg} accessibilityLiveRegion="polite">{msg}</Text> : null}
        {!clips ? (
          err ? <><Text style={st.err}>{err}</Text><Btn title="다시 불러오기" kind="soft" onPress={() => { setErr(''); load(); }} /></>
            : <ActivityIndicator color={C.accent} style={{ marginTop: 80 }} />
        ) : draft ? (
          <>
            <View style={st.stage}>{clip ? <Preview key={clip.id} clip={clip} /> : null}</View>

            <Text style={st.label}>움직임</Text>
            <View style={st.chips} accessibilityRole="radiogroup">
              {moves.map((m) => {
                const on = draft.move === m.move, can = !!find(draft.prop, m.move);
                return (
                  <Pressable key={m.move} onPress={() => pick({ move: m.move })} disabled={!can} style={[st.chip, on && st.on, !can && st.off]}
                    accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !can }} accessibilityLabel={m.move_name}>
                    <Text style={[st.chipText, on && st.onText]}>{m.move_name}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={st.labelRow}>
              <Text style={st.label}>소품</Text>
              <Pressable onPress={() => setAsk(true)} hitSlop={8} accessibilityRole="button"><Text style={st.link}>찾는 소품이 없어</Text></Pressable>
            </View>
            <View style={st.grid} accessibilityRole="radiogroup">
              {props.map((p) => {
                const on = draft.prop === p.prop;
                return (
                  <Pressable key={p.prop} onPress={() => pickProp(p.prop)} style={[st.prop, on && st.propOn]}
                    accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={p.prop_name}>
                    <Image source={{ uri: thumbUrl(p) }} style={st.propImg} contentFit="contain" accessibilityIgnoresInvertColors />
                    <Text style={st.propName} numberOfLines={1}>{p.prop_name}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={st.label}>이럴 때 해 줘</Text>
            <View style={st.field}>
              <TextInput style={[st.input, WEB_NO_OUTLINE]} value={draft.word} onChangeText={(v) => pick({ word: v })} maxLength={20}
                placeholder="예: 등산" placeholderTextColor={C.placeholder} returnKeyType="done" onSubmitEditing={submit} accessibilityLabel="이럴 때 해 줘, 기록에 나오는 말" />
              <Text style={st.hint}>기록에 나오는 말</Text>
            </View>
            {err ? <Text style={st.err}>{err}</Text> : null}
            <Btn title={draft.id ? '이걸로 바꾸기' : `${pet}에게 알려주기`} onPress={submit} disabled={!word || !clip} loading={busy && !paywall} style={{ marginTop: 14 }} />
            {!motions.length ? <Text style={st.free}>첫 동작은 무료야</Text> : null}
          </>
        ) : (
          <>
            <Text style={st.label}>{iGa(pet)} 배운 동작</Text>
            {motions.map((m) => (
              <View key={m.id} style={st.mine}>
                <Image source={{ uri: thumbUrl(m.clip) }} style={st.mineImg} contentFit="contain" accessibilityIgnoresInvertColors />
                <View style={{ flex: 1 }}>
                  <Text style={st.mineWord}>{m.word}</Text>
                  <Text style={st.mineCombo}>{m.clip.move_name} + {m.clip.prop_name}</Text>
                  {subscribed ? (
                    <Pressable onPress={() => change(m)} style={st.small} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${m.word} 바꾸기`}>
                      <Text style={st.smallText}>바꾸기</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))}
            <Text style={st.note}>기록에 이 말이 나오면 {iGa(pet)} 해 줄 거야.</Text>
            <Btn title="하나 더 만들기" onPress={() => edit({ id: null, ...FIRST, word: '' })} />
            {shared.length ? (
              <>
                <Text style={[st.label, { marginTop: 24 }]}>다른 단짝들이 배운 동작</Text>
                <View style={st.shared}>
                  {shared.map((x) => {
                    const c = clips.find((y) => y.id === x.clip_id);
                    return c ? (
                      <Pressable key={c.id} style={st.card} onPress={() => edit({ id: null, prop: c.prop, move: c.move, word: x.name })} accessibilityRole="button" accessibilityLabel={`${x.name} 배우기`}>
                        <Image source={{ uri: thumbUrl(c) }} style={st.cardImg} contentFit="contain" accessibilityIgnoresInvertColors />
                        <Text style={st.cardName}>{x.name}</Text>
                        <View style={st.learn}><Text style={st.learnText}>배우기</Text></View>
                      </Pressable>
                    ) : null;
                  })}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      <SubscribeSheet visible={paywall} onClose={() => setPaywall(false)} from="maker" taught={motions}
        onSubscribed={() => save(draft?.id ?? null)} />

      <Confirm visible={sure} title="무료로는 하나만 가르칠 수 있어" confirm="이걸로 할래"
        body={`기록에 ${iGa(word)} 나오면 ${clip?.move_name} + ${clip?.prop_name} 동작을 해 줄 거야.\n가르친 뒤에 고치려면 구독이 필요해. 이걸로 할까?`}
        onConfirm={() => { setSure(false); save(null); }} onCancel={() => setSure(false)} />

      <Sheet visible={ask} onClose={() => setAsk(false)}>
        <Text style={sheetSt.title}>어떤 소품이 있으면 좋겠어?</Text>
        <Text style={sheetSt.body}>다 만들지는 못하지만, 많이 원하는 것부터 배워 올게.</Text>
        <TextInput style={[st.askInput, WEB_NO_OUTLINE]} value={askWord} onChangeText={setAskWord} maxLength={20} autoFocus
          placeholder="예: 낚싯대" placeholderTextColor={C.placeholder} returnKeyType="done" onSubmitEditing={sendAsk} accessibilityLabel="원하는 소품" />
        <View style={sheetSt.col}>
          <Btn title="알려주기" onPress={sendAsk} disabled={!askWord.trim()} />
          <Btn title="괜찮아" kind="ghost" onPress={() => setAsk(false)} />
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.bg, maxWidth: 520, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12 },
  close: { fontSize: 15, fontWeight: '600', color: C.muted },
  body: { paddingHorizontal: 20, paddingBottom: 24 },
  msg: { backgroundColor: C.accentBg, color: C.accentInk, fontSize: 14, fontWeight: '700', textAlign: 'center', borderRadius: R.card, paddingVertical: 12, paddingHorizontal: 16, overflow: 'hidden' },
  stage: { height: 262, borderRadius: R.cardLg, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  label: { fontSize: 13, fontWeight: '700', color: C.ink, marginTop: 16, marginBottom: 8, marginLeft: 4 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  link: { fontSize: 13, fontWeight: '700', color: C.accentInk, marginRight: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: HT.chip, justifyContent: 'center', paddingHorizontal: 13, borderRadius: R.pill, backgroundColor: C.soft },
  on: { backgroundColor: C.accentBg },
  off: { opacity: 0.4 },
  chipText: { fontSize: 13.5, color: C.ink },
  onText: { color: C.accentInk, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  prop: { width: '22%', flexGrow: 1, alignItems: 'center', backgroundColor: C.card, borderRadius: R.card, paddingTop: 6, paddingBottom: 8, borderWidth: 2, borderColor: C.card },
  propOn: { backgroundColor: C.accentBg, borderColor: C.accent }, // 고른 쪽 표시 (구독 시트의 요금제와 같은 방식)
  propImg: { width: 54, height: 66 },
  propName: { fontSize: 11.5, fontWeight: '700', color: C.ink, marginTop: 2 },
  field: { height: HT.input, flexDirection: 'row', alignItems: 'center', borderRadius: R.pill, backgroundColor: C.card, paddingRight: 20 },
  input: { flex: 1, minWidth: 0, height: HT.input, fontSize: 16, fontWeight: '600', color: C.ink, paddingHorizontal: 20, outlineWidth: 0 },
  hint: { fontSize: 13, color: C.muted },
  err: { fontSize: 13, color: C.danger, marginTop: 10, marginHorizontal: 6 },
  free: { fontSize: 13, fontWeight: '700', color: C.accentInk, textAlign: 'center', marginTop: 10 },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.accentBg, borderRadius: R.cardLg, paddingVertical: 12, paddingHorizontal: 18, marginBottom: 8 },
  mineImg: { width: 96, height: 124 },
  mineWord: { fontSize: 18, fontWeight: '800', color: C.ink },
  mineCombo: { fontSize: 13, color: C.muted, marginTop: 4 },
  small: { marginTop: 12, alignSelf: 'flex-start', height: 34, justifyContent: 'center', paddingHorizontal: 16, borderRadius: R.pill, backgroundColor: C.bg },
  smallText: { fontSize: 13, fontWeight: '800', color: C.accentInk },
  note: { fontSize: 13, color: C.muted, textAlign: 'center', marginTop: 6, marginBottom: 14 },
  shared: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '47%', flexGrow: 1, alignItems: 'center', backgroundColor: C.card, borderRadius: R.cardLg, paddingVertical: 14 },
  cardImg: { width: 104, height: 130 },
  cardName: { fontSize: 14, fontWeight: '800', color: C.ink, marginTop: 6, marginBottom: 8 },
  learn: { height: 30, justifyContent: 'center', paddingHorizontal: 24, borderRadius: R.pill, backgroundColor: C.accentBg },
  learnText: { fontSize: 13, fontWeight: '800', color: C.accentInk },
  askInput: { height: HT.input, borderRadius: R.pill, backgroundColor: C.card, paddingHorizontal: 20, fontSize: 16, color: C.ink, marginBottom: 14, outlineWidth: 0 },
});
