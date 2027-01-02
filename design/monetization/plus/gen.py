#!/usr/bin/env python3
"""'기록은 무료'일 때 구독에 담을 것 시안 (2027-01-02, 의견 단계 — 요금제·앱·문서 안 바꿈).
python3 gen.py → sheet1~4.png.  그림: theme_room.py(방 테마), motions.py(새 동작 포즈)"""
import pathlib, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor

D = pathlib.Path(__file__).resolve().parent
hs = {'__file__': str(D.parent.parent / 'home_stage/gen.py')}
exec((D.parent.parent / 'home_stage/gen.py').read_text().split('# ---------- sheet1')[0], hs)
mono = (D.parent / 'gen.py').read_text()
CSS = hs['CSS'] + mono.split("CSS = hs['CSS'] + '''")[1].split("'''")[0]
phone, new = hs['phone'], hs['new']
CH, SC = '../../character/export/v1/', '../../screens/'
FLOOR = {'basic': '#cda87f', 'sea': '#ddcbaa', 'forest': '#aa8366', 'night': '#9888a1'}  # 그림 맨 아래 줄 색
NAME = {'basic': '처음 방', 'sea': '바닷가 방', 'forest': '숲속 방', 'night': '밤하늘 방'}

CSS += '''
.rm { position: absolute; inset: 0; overflow: hidden; filter: brightness(1.07) saturate(1.04); }
.rm img { position: absolute; }
.tb { position: absolute; left: 16px; top: 752px; width: 358px; height: 68px; border-radius: 34px; overflow: hidden; z-index: 6; box-shadow: 0 6px 18px rgba(74,50,38,.14); }
.tb img { position: absolute; left: -16px; top: -752px; width: 390px; }
.fb { position: absolute; top: 690px; z-index: 6; background: rgba(255,255,255,.94); border-radius: 999px; padding: 11px 18px; font-size: 14px; font-weight: 700; }
.pg { position: absolute; inset: 0; padding: 58px 20px 0; background: #fff; }
.pg h1 { font-size: 25px; font-weight: 800; } .pg .s { font-size: 13.5px; color: #6E5848; line-height: 1.5; margin: 5px 0 14px; }
.th { position: relative; height: 142px; border-radius: 22px; overflow: hidden; margin-bottom: 10px; }
.th img { position: absolute; width: 860px; left: -262px; top: -222px; filter: brightness(1.07) saturate(1.04); }
.th b { position: absolute; left: 12px; bottom: 12px; background: rgba(255,255,255,.94); border-radius: 999px; padding: 7px 14px; font-size: 13.5px; }
.th i { position: absolute; right: 12px; bottom: 12px; background: #2F7D6B; color: #fff; font-style: normal; font-weight: 800; border-radius: 999px; padding: 7px 14px; font-size: 13px; }
.th.on { box-shadow: 0 0 0 3px #2F7D6B; }
.book { position: absolute; border-radius: 8px 20px 20px 8px; box-shadow: 0 14px 34px rgba(74,50,38,.22); overflow: hidden; }
.pgn { position: absolute; bottom: 14px; width: 100%; text-align: center; font-size: 11.5px; color: #A8968A; }
.ln { padding: 11px 0; border-bottom: 1px solid #ECE3D3; font-size: 14.5px; display: flex; gap: 10px; align-items: center; }
.ln .d { font-size: 12px; color: #8A7666; width: 52px; flex: none; }
.bf { display: flex; gap: 12px; align-items: center; margin-bottom: 9px; }
.bf .im { width: 58px; height: 52px; border-radius: 16px; overflow: hidden; position: relative; background: #F2E9DA; flex: none; }
.bf .im img { position: absolute; }
.bf b { font-size: 15px; display: block; margin-bottom: 2px; } .bf span { font-size: 12.5px; color: #6E5848; line-height: 1.4; }
.free { background: #E3F1EC; color: #1F5F50; font-weight: 700; border-radius: 18px; padding: 10px 14px; font-size: 13px; text-align: center; margin: 12px 0; }
'''


def tab(which):
    f = {'room': '05_room', 'jar': '10_jar', 'shop': '14_shop', 'set': '15_settings'}[which]
    return f'<div class="tb"><img src="{SC}{f}.png"></div>'


def room(t, s=.64, blur=False):
    b = 'filter:blur(7px) brightness(1.07);transform:scale(1.03)' if blur else ''
    return (f'<div class="rm" style="background:{FLOOR[t]};{b}"><img src="art/room_{t}.jpg" '
            f'style="width:{2160*s}px;height:{1080*s}px;left:{195-1066*s}px;top:0"></div>')


def pet(src, w, left, top):
    return f'<img class="hippo" src="{src}" style="width:{w}px;left:{left}px;top:{top}px">'


def top(t='방'):
    return (f'<div class="top"><span class="pill">1월 2일 토 · 하몽의 방</span><span style="display:flex;gap:6px"><span class="pill">{t}</span>'
            '<span class="pill leaf"><i class="lf"></i>21</span></span></div>')


SW = hs['SWITCH']
S = .64


def room_phone(t, cap, sub):
    return phone(cap, sub, room(t) + pet(CH + 'hippo_idle_poster.png', 435 * S, 848 * S + 195 - 1066 * S, 496 * S) + top('하마') + SW
                 + '<span class="fb" style="left:16px">바구니</span><span class="fb" style="right:16px">꾸미기</span>' + tab('room'))


def page(name, phones):
    w = len(phones) * 418 + 30
    (D / f'{name}.html').write_text(f'<!doctype html><meta charset="utf-8"><style>{CSS}</style><div class="row">{"".join(phones)}</div>')
    tmp = tempfile.mkdtemp()
    subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '--headless=new', '--disable-gpu', f'--user-data-dir={tmp}',
                    '--allow-file-access-from-files', '--hide-scrollbars', f'--window-size={w},1010',
                    f'--screenshot={D}/{name}.png', f'file://{D}/{name}.html'], check=True, capture_output=True)


# ---------- 1 방 바꾸기 ----------
def card(t, on=False):
    return f'<div class="th{" on" if on else ""}"><img src="art/room_{t}.jpg"><b>{NAME[t]}</b>{"<i>지금 이 방</i>" if on else ""}</div>'


pick = phone('① 꾸미기 › 방 바꾸기', '누르면 바로 바뀜. 산 소품과 자리는 그대로',
             '<div class="pg"><h1>방 바꾸기</h1><div class="s">산 소품은 그대로 있고, 방 분위기만 바뀌어.</div>'
             + card('basic') + card('sea', True) + card('forest') + card('night') + '</div>' + tab('shop'))
P1 = [pick, room_phone('sea', '② 바닷가 방', '하늘색 벽, 물결, 모래빛 바닥'),
      room_phone('forest', '③ 숲속 방', '나무 그림 벽, 짙은 나무 가구'),
      room_phone('night', '④ 밤하늘 방', '별 벽, 창밖의 달, 보라 가구')]


# ---------- 2 새 동작 ----------
def act(cap, sub, img, rec, line, color, t='basic', w=430, left=-20, tp=150):
    return phone(cap, sub, room(t, 844 / 1080, True) + '<div class="veil" style="background:rgba(255,255,255,.5)"></div>'
                 + pet(f'art/hippo_{img}.png', w, left, tp) + top() + f'<div class="bubble" style="left:50%;transform:translateX(-50%);top:128px">{line}</div>'
                 + f'<div class="rec" style="top:690px"><i class="dot" style="background:{color}"></i>{rec}<b style="color:#2F7D6B;margin-left:4px">+3</b></div>' + tab('room'))


P2 = [act('① 테니스', '지금은 운동이면 다 같은 점프 → 라켓을 들고 뜀', 'tennis', '테니스 한 게임 쳤다', '나이스 샷!', '#f6b26b'),
      act('② 그림 그리기', '지금은 딱 맞는 동작이 없음 → 베레모에 붓과 팔레트', 'paint', '그림 한 장 그렸다', '오늘의 화가는 너야', '#a4c2f4'),
      act('③ 등산', '지금은 운동이면 다 같은 점프 → 모자에 배낭, 지팡이', 'hike', '뒷산에 다녀왔다', '꼭대기 바람 시원했지?', '#f6b26b')]

# ---------- 3 한 달 책 ----------
entry = phone('① 유리병 탭 · 달이 바뀌면', '지금 있는 카드 자리에 그대로. 새 탭이나 새 창은 없음',
              f'<img class="shot" src="{SC}10_jar.png">'
              '<div style="position:absolute;left:0;right:0;top:560px;height:190px;background:#fff"></div>'
              '<div style="position:absolute;left:20px;right:20px;top:566px;background:#F2F0EB;border-radius:22px;padding:13px 16px;display:flex;gap:14px;align-items:center">'
              '<div style="width:50px;height:66px;border-radius:4px 10px 10px 4px;background:#2F7D6B;position:relative;overflow:hidden;box-shadow:0 4px 10px rgba(74,50,38,.2)">'
              f'<img src="art/hippo_write.png" style="position:absolute;width:62px;left:-6px;top:-4px"></div>'
              '<div style="flex:1"><div style="font-size:12.5px;color:#6E5848">지난달 돌아보기</div><div style="font-size:16px;font-weight:800;margin-top:3px">12월 책이 나왔어</div></div><b style="color:#6E5848">›</b></div>'
              '<div style="position:absolute;left:24px;top:672px;font-size:13px;font-weight:700;color:#6E5848">이번 주</div><div style="position:absolute;left:24px;top:692px;font-size:20px;font-weight:800">3가지 해냈어</div>'
              + tab('jar') + new(302, 552))
cover = phone('② 표지', '달마다 색과 그림이 다름. 옆으로 넘겨 봄',
              '<div style="position:absolute;inset:0;background:#F3ECE0"></div><div style="position:absolute;top:60px;left:22px;font-size:15px;font-weight:700">닫기</div>'
              '<div class="book" style="left:38px;top:128px;width:314px;height:470px;background:#2F7D6B"><div style="position:absolute;left:0;top:0;bottom:0;width:16px;background:rgba(0,0,0,.13)"></div>'
              '<div style="position:absolute;top:42px;left:16px;right:0;text-align:center;color:#fff"><div style="font-size:15px;opacity:.85">2026년</div><div style="font-size:34px;font-weight:800;margin-top:4px">12월의 작은 책</div></div>'
              '<img src="art/hippo_write.png" style="position:absolute;width:266px;left:32px;top:92px">'
              '<div style="position:absolute;bottom:22px;left:16px;right:0;text-align:center;color:#fff;font-size:14px;opacity:.9">하몽이 모아 둔 너의 한 달</div></div>'
              '<div style="position:absolute;left:38px;right:38px;top:640px"><div class="btn">PDF로 저장</div><div class="btn2">넘겨 보기</div></div>')


def ln(d, t, c):
    return f'<div class="ln"><span class="d">{d}</span><i class="dot" style="background:{c};flex:none"></i>{t}</div>'


inner = phone('③ 안쪽', '적은 글 그대로. 적은 날만 나오고 빈 날, 개수 비교는 없음',
              '<div style="position:absolute;inset:0;background:#F3ECE0"></div><div style="position:absolute;top:60px;left:22px;font-size:15px;font-weight:700">닫기</div>'
              '<div class="book" style="left:26px;top:112px;width:338px;height:560px;background:#FFFDF8;padding:26px 24px">'
              '<div style="font-size:19px;font-weight:800;margin-bottom:8px">12월 둘째 주</div>'
              + ln('12월 7일', '이불 빨래했다', '#9ccfd8') + ln('12월 8일', '눈 오는데 산책했다', '#f6b26b') + ln('12월 8일', '엄마한테 전화했다', '#ea9999')
              + ln('12월 10일', '물 한 잔 마셨다', '#f9cb9c') + ln('12월 11일', '책 열 쪽 읽었다', '#a4c2f4')
              + f'<img src="art/hippo_wave.png" style="position:absolute;width:210px;right:2px;bottom:18px">'
              '<div style="position:absolute;left:24px;bottom:96px;font-size:14px;font-weight:700;line-height:1.5;color:#6E5848">전화 한 통도<br>다 기억하고 있어</div><div class="pgn">4</div></div>'
              '<div style="position:absolute;left:26px;right:26px;top:694px;font-size:12.5px;color:#6E5848;text-align:center;line-height:1.5">‘버틴 하루’로 남긴 기록은 빼고 엮었어 · <u>넣기</u></div>')
P3 = [entry, cover, inner]

# ---------- 4 만나는 곳 · 구독 시트 · 해지 뒤 ----------
mini = ''.join(f'<span style="width:44px;height:44px;border-radius:14px;overflow:hidden;position:relative;display:inline-block;margin-left:{0 if i == 0 else -10}px;box-shadow:0 0 0 2px #F7F6F3">'
               f'<img src="art/room_{t}.jpg" style="position:absolute;height:112px;left:-94px;top:-26px;filter:brightness(1.07)"></span>' for i, t in enumerate(('sea', 'forest', 'night')))
shop = phone('① 꾸미기 탭 · 구독 안 할 때', '씨앗 상점은 지금 그대로. 맨 위에 한 줄만 생기고, 누르면 ②가 열림',
             f'<div style="position:absolute;inset:0;background:#fff"><div style="position:absolute;top:0;height:106px;width:390px;overflow:hidden"><img src="{SC}14_shop.png" style="width:390px"></div>'
             '<div style="position:absolute;left:20px;right:20px;top:110px;height:78px;background:#F7F6F3;border-radius:22px;display:flex;align-items:center;gap:14px;padding:0 16px">'
             f'<div style="white-space:nowrap">{mini}</div><div style="flex:1"><div style="font-size:15.5px;font-weight:800">방 바꾸기</div><div style="font-size:12.5px;color:#6E5848;margin-top:2px">구독에 들어 있어</div></div><b style="color:#6E5848">›</b></div>'
             f'<div style="position:absolute;top:200px;height:644px;width:390px;overflow:hidden"><img src="{SC}14_shop.png" style="width:390px;position:absolute;top:-112px"></div></div>'
             + tab('shop') + new(306, 98))


def bf(img, t, d):
    return f'<div class="bf"><div class="im">{img}</div><div><b>{t}</b><span>{d}</span></div></div>'


pay = phone('② 구독 시트', '입력창에서는 안 열림. 방 바꾸기·한 달 책·설정에서만',
            room('basic') + tab('shop') + '<div class="scrim"></div><div class="sheet" style="padding-bottom:20px"><div class="grab"></div><div class="sh" style="margin-bottom:12px">구독하면 이런 게 더해져</div>'
            + bf('<img src="art/room_night.jpg" style="height:118px;left:-96px;top:-28px;filter:brightness(1.07)">', '방 바꾸기', '바닷가·숲속·밤하늘. 새 방이 나오면 그것도')
            + bf('<img src="art/hippo_tennis.png" style="width:96px;left:-22px;top:-22px">', '새 동작', '테니스·그림·등산처럼 더 꼭 맞는 축하')
            + bf(f'<div style="position:absolute;inset:0;background:#2F7D6B"></div><img src="art/hippo_write.png" style="width:66px;left:-4px;top:-10px">', '한 달 책', '한 달 기록을 책으로 엮어 보고 PDF로 저장')
            + '<div class="free">기록은 구독하지 않아도 계속 무료야</div>'
            '<div class="plans"><div class="plan on"><i class="rd"></i><div class="nm">월간</div><div class="pr">3,000원</div><div class="pe">매달</div></div>'
            '<div class="plan"><i class="rd"></i><div class="nm">연간</div><div class="pr">24,000원</div><div class="pe">1년 · 월 2,000원꼴</div></div></div>'
            '<div class="btn">월 3,000원으로 구독하기</div>'
            '<div class="fine">매달 같은 날 자동 갱신 · 해지는 iPhone 설정 › Apple 계정 › 구독<br>결제한 금액과 남은 기간은 환불되지 않아요<br>(법령에 따라 철회할 수 있는 경우는 제외)</div>'
            '<div class="links"><u>구매 복원</u>·<u>이용약관</u>·<u>개인정보처리방침</u></div><div class="btn2">나중에</div></div>')
end = phone('③ 해지하고 기간이 끝난 뒤', '쓰던 것은 남고, 다른 방으로 바꾸기와 새로 나오는 것만 멈춤',
            '<div class="set"><h1>설정</h1><div class="sec">구독</div><div class="grp"><div class="r">지금은 구독 없이 쓰는 중</div><div class="r">구독 둘러보기 <span class="m">›</span></div></div>'
            '<div style="background:#E3F1EC;border-radius:22px;padding:16px 18px;margin-top:10px;color:#1F5F50"><div style="font-size:15px;font-weight:800;margin-bottom:8px">이건 그대로 네 거야</div>'
            '<div style="font-size:14px;line-height:1.8">지금 깔아 둔 밤하늘 방<br>하몽이 배운 동작<br>그동안 만든 한 달 책</div></div>'
            '<div class="sec">단짝</div><div class="grp"><div class="r">이름: 하몽 <span class="m">›</span></div></div>'
            '<div class="sec">알림</div><div class="grp"><div class="r">하루 한 번 물어보기 <span class="m">켜짐</span></div><div class="r">시간: 21:00 <span class="m">›</span></div></div>'
            '<div class="sec">내 기록</div><div class="grp"><div class="r">텍스트로 내보내기 <span class="m">›</span></div></div></div>' + tab('set') + new(300, 222))
P4 = [shop, pay, end]

with ThreadPoolExecutor(4) as ex:
    list(ex.map(lambda a: page(*a), [('sheet1', P1), ('sheet2', P2), ('sheet3', P3), ('sheet4', P4)]))
print('ok')
