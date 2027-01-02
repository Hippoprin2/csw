import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ROOMS, roomOf, type RoomId } from '@/data/roomThemes';
import { friendlyError } from '@/lib/api';
import { track } from '@/lib/analytics';
import { canUseRoom } from '@/lib/subscription';
import { useApp } from '@/state/app';
import { H, Sub } from '@/ui/kit';
import { SubscribeSheet } from '@/ui/SubscribeSheet';
import { C, R } from '@/ui/theme';

// 방이 바뀐 뒤 단짝이 하는 말
const HELLO: Record<RoomId, string> = { basic: '역시 우리 방이 편하다!', sea: '와, 창밖에 바다가 보여!' };

// 꾸미기 › 방 바꾸기 (MONETIZATION 5-3장, 시안 design/monetization/plus/sheet1). 산 소품과 자리는 그대로, 방 그림만 바뀜
// 처음 방은 누구나. 다른 방은 구독 중에 고르고, 구독이 끝나도 쓰던 방은 그대로 (진짜 기준은 서버 set_room)
export default function Rooms() {
  const { profile, access, setRoom, celebrate } = useApp();
  const now = roomOf(profile?.room_theme);
  const [busy, setBusy] = useState<RoomId | null>(null);
  const [err, setErr] = useState('');
  const [want, setWant] = useState<(typeof ROOMS)[number] | null>(null); // 구독 시트에서 고르려던 방
  const [paywall, setPaywall] = useState(false);
  useEffect(() => { track('rooms_opened'); }, []);

  async function change(id: RoomId) {
    if (busy) return;
    setBusy(id); setErr('');
    try {
      await setRoom(id);
      track('room_changed', { room: id });
      setPaywall(false);
      celebrate({ kind: 'cheer', itemId: `room:${id}`, line: HELLO[id] }); // itemId가 있으면 홈이 '방 보기'로 열림 → 바뀐 방이 보임
      router.dismissTo('/');
    } catch (e) {
      if ((e as { message?: string })?.message?.includes('subscription_required')) setPaywall(true);
      else { setPaywall(false); setErr(friendlyError(e)); }
    } finally {
      setBusy(null);
    }
  }
  const pick = (r: (typeof ROOMS)[number]) => {
    setErr(''); setWant(r);
    if (canUseRoom(access, r.id, profile?.room_kept)) change(r.id);
    else setPaywall(true);
  };

  return (
    <SafeAreaView style={st.wrap} edges={['top', 'bottom']}>
      <View style={st.head}>
        <H style={{ marginTop: 0, marginBottom: 0 }}>방 바꾸기</H>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button"><Text style={st.close}>닫기</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={st.body}>
        <Sub>산 소품은 그대로 있고, 방 분위기만 바뀌어.</Sub>
        {err ? <Text style={st.err}>{err}</Text> : null}
        {ROOMS.map((r) => {
          const on = r.id === now, can = canUseRoom(access, r.id, profile?.room_kept);
          const tag = on ? '지금 이 방' : can ? null : '구독하면 쓸 수 있어';
          return (
            <Pressable key={r.id} onPress={() => pick(r)} disabled={on || !!busy} style={({ pressed }) => [st.card, on && st.cardOn, pressed && { transform: [{ scale: 0.98 }] }]}
              accessibilityRole="button" accessibilityState={{ selected: on, disabled: on }} accessibilityLabel={tag ? `${r.name}, ${tag}` : r.name}>
              <Image source={r.card} style={st.img} contentFit="cover" accessibilityIgnoresInvertColors />
              <View style={[st.pill, st.left]}><Text style={st.name}>{r.name}</Text></View>
              {tag ? <View style={[st.pill, st.right, on && st.pillOn]}><Text style={[st.tag, on && st.tagOn]}>{tag}</Text></View> : null}
              {busy === r.id ? <View style={st.wait}><ActivityIndicator color={C.accent} /></View> : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <SubscribeSheet visible={paywall} onClose={() => setPaywall(false)} from="room" room={want?.name} onSubscribed={() => { if (want) change(want.id); }} />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.bg, maxWidth: 520, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12 },
  close: { fontSize: 15, fontWeight: '600', color: C.muted },
  body: { paddingHorizontal: 20, paddingBottom: 24 },
  card: { aspectRatio: 5 / 3, borderRadius: R.cardLg, backgroundColor: C.soft, overflow: 'hidden', marginBottom: 12, borderWidth: 3, borderColor: C.bg },
  cardOn: { borderColor: C.accent }, // 고른 쪽 표시 (구독 시트의 요금제와 같은 방식)
  img: { width: '100%', height: '100%' },
  pill: { position: 'absolute', bottom: 12, height: 32, justifyContent: 'center', paddingHorizontal: 14, borderRadius: R.pill, backgroundColor: C.bg },
  pillOn: { backgroundColor: C.accent },
  left: { left: 12 },
  right: { right: 12 },
  name: { fontSize: 14, fontWeight: '800', color: C.ink },
  tag: { fontSize: 13, fontWeight: '700', color: C.accentInk },
  tagOn: { color: C.white },
  wait: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  err: { fontSize: 13, color: C.danger, marginBottom: 10, marginHorizontal: 6 },
});
