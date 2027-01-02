#!/usr/bin/env python3
"""직접 조합하는 '동작 만들기' 시안 (2027-01-02, 의견 단계 — 앱·요금제·문서 안 바꿈).
python3 gen.py → sheet1(조합표) sheet2(화면).  그림: combos.py + stills.sh, 움직이는 예시: movie.py"""
import pathlib, subprocess, tempfile
D = pathlib.Path(__file__).resolve().parent
g = {'__file__': str(D.parent / 'plus/gen.py')}
exec((D.parent / 'plus/gen.py').read_text().split('# ---------- 1 방 바꾸기')[0], g)
phone, new, tab, top, pet, SC = (g[k] for k in ('phone', 'new', 'tab', 'top', 'pet', 'SC'))
room = lambda *a: g['room'](*a).replace('art/room_', '../plus/art/room_')
K = [('stand', '가만히 서기'), ('walk', '걷기'), ('hop', '뛰기'), ('sit', '앉기'), ('sway', '몸 흔들기')]
P = [('hike', '배낭·지팡이'), ('tennis', '라켓'), ('paint', '붓·팔레트'), ('guitar', '기타'), ('camera', '카메라'), ('weight', '아령'), ('mic', '마이크'), ('umbrella', '우산')]
NAMES = {('hike', 'walk'): '등산', ('tennis', 'hop'): '테니스', ('paint', 'sit'): '그림 그리기', ('guitar', 'sway'): '기타 연습', ('camera', 'stand'): '사진 찍기',
         ('weight', 'stand'): '근력 운동', ('mic', 'sway'): '노래 부르기', ('umbrella', 'walk'): '비 오는 날 산책', ('guitar', 'sit'): '기타 배우기', ('paint', 'stand'): '벽화 칠하기',
         ('camera', 'walk'): '출사', ('hike', 'sit'): '산에서 쉬기'}
ODD = {('tennis', 'sit'), ('weight', 'hop'), ('paint', 'hop'), ('umbrella', 'sit')}
CSS = g['CSS'] + '''
.tt { font-size: 30px; font-weight: 800; margin: 0 0 6px 4px; } .ts { font-size: 18px; color: #6E5848; margin: 0 0 18px 4px; }
table { border-collapse: separate; border-spacing: 8px; } th { font-size: 18px; font-weight: 800; color: #6E5848; padding: 4px; } th.l { width: 100px; white-space: nowrap; font-size: 16px; text-align: right; padding-right: 8px; }
td { width: 176px; height: 206px; background: #F0EBE4; border-radius: 22px; position: relative; overflow: hidden; padding: 0; }
td img { position: absolute; width: 150px; left: 13px; top: -18px; } td b { position: absolute; left: 0; right: 0; bottom: 7px; text-align: center; font-size: 15px; color: #1F5F50; }
td.n { background: #E3F1EC; } td.o img { opacity: .38; } td.o b { color: #8A7666; }
.pv { position: absolute; left: 20px; right: 20px; top: 100px; height: 272px; border-radius: 26px; background: #F0EBE4; overflow: hidden; }
.pv img { position: absolute; width: 222px; left: 64px; top: -22px; }
.lb { position: absolute; left: 24px; font-size: 13px; font-weight: 800; color: #6E5848; }
.mv { position: absolute; left: 20px; right: 0; top: 408px; display: flex; gap: 6px; white-space: nowrap; overflow: hidden; } .mv .chip { flex: none; }
.pr8 { position: absolute; left: 20px; right: 20px; top: 480px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; }
.pc { height: 82px; border-radius: 18px; background: #F7F6F3; position: relative; overflow: hidden; } .pc img { position: absolute; width: 60px; left: 11px; top: -10px; }
.pc span { position: absolute; left: 0; right: 0; bottom: 4px; text-align: center; font-size: 11px; font-weight: 700; } .pc.on { background: #E3F1EC; box-shadow: inset 0 0 0 2.5px #2F7D6B; }
.nm2 { position: absolute; left: 20px; right: 20px; top: 682px; height: 50px; border-radius: 999px; background: #F7F6F3; display: flex; align-items: center; padding: 0 18px; font-size: 16px; font-weight: 700; }
.nm2 span { color: #8A7666; font-weight: 500; font-size: 13.5px; margin-left: auto; }
.go { position: absolute; left: 20px; right: 20px; top: 748px; } .hd { position: absolute; top: 54px; left: 20px; font-size: 22px; font-weight: 800; } .cl { position: absolute; top: 59px; right: 22px; font-size: 14px; font-weight: 700; color: #6E5848; }
.cm { position: absolute; width: 168px; height: 196px; border-radius: 22px; background: #F7F6F3; overflow: hidden; } .cm img { position: absolute; width: 124px; left: 22px; top: -18px; }
.cm b { position: absolute; left: 0; right: 0; bottom: 36px; text-align: center; font-size: 14.5px; } .cm i { position: absolute; left: 36px; right: 36px; bottom: 8px; text-align: center; font-style: normal; font-size: 12.5px; font-weight: 800; color: #1F5F50; background: #E3F1EC; border-radius: 99px; padding: 4px 0; }
'''


def shoot(name, body, w, h):
    (D / f'{name}.html').write_text(f'<!doctype html><meta charset="utf-8"><style>{CSS}</style>{body}')
    subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '--headless=new', '--disable-gpu', f'--user-data-dir={tempfile.mkdtemp()}', '--allow-file-access-from-files',
                    '--hide-scrollbars', f'--window-size={w},{h}', f'--screenshot={D}/{name}.png', f'file://{D}/{name}.html'], check=True, capture_output=True)


rows = ''
for p, pn in P:
    rows += f'<tr><th class="l">{pn}</th>'
    for k, _ in K:
        n = NAMES.get((p, k)); o = (p, k) in ODD
        rows += f'<td class="{"n" if n else "o" if o else ""}"><img src="art/{p}_{k}.webp"><b>{n or ("어색해서 뺄 것" if o else "")}</b></td>'
    rows += '</tr>'
shoot('sheet1', '<div style="padding:26px 22px;background:#fff"><div class="tt">움직임 5개 × 소품 8개 = 40가지</div><div class="ts">초록 칸은 붙일 만한 이름 예시, 흐린 칸은 어색해서 미리 뺄 것</div>'
      f'<table><tr><th></th>{"".join(f"<th>{n}</th>" for _, n in K)}</tr>{rows}</table></div>', 1080, 1900)


def maker(cap, sub, big, mv, pr, name, tip):
    ch = ''.join(f'<span class="chip{" on" if k == mv else ""}">{n}</span>' for k, n in K)
    pcs = ''.join(f'<div class="pc{" on" if p == pr else ""}"><img src="art/{p}_stand.webp"><span>{n}</span></div>' for p, n in P)
    return phone(cap, sub, f'<div class="hd">동작 만들기</div><div class="cl">닫기</div><div class="pv"><img src="art/{big}.webp"></div>'
                 f'<div class="lb" style="top:384px">움직임</div><div class="mv">{ch}</div><div class="lb" style="top:456px">소품</div><div class="pr8">{pcs}</div>'
                 f'<div class="lb" style="top:660px">이럴 때 해 줘</div><div class="nm2">{name}<span>{tip}</span></div><div class="go"><div class="btn">하몽에게 알려주기</div></div>')


a = maker('① 꾸미기 › 동작 만들기', '한 화면에서 끝. 고르면 위의 하몽이 바로 따라 함', 'big_hike_walk', 'walk', 'hike', '등산', '기록에 나오는 말')
b = maker('② 움직임과 소품을 바꾸면', '다른 동작이 됨. 개수 제한과 추가 비용 없음', 'big_tennis_hop', 'hop', 'tennis', '테니스', '기록에 나오는 말')
c = phone('③ 다음에 등산을 기록하면', '지금은 점프만 함 → 내가 만든 동작으로 축하', room('basic', 844 / 1080, True) + '<div class="veil" style="background:rgba(255,255,255,.5)"></div>'
          + pet('art/big_hike_walk.webp', 430, -20, 150) + top() + '<div class="bubble" style="left:50%;transform:translateX(-50%);top:128px">네가 알려 준 등산이야!</div>'
          '<div class="rec" style="top:690px"><i class="dot" style="background:#f6b26b"></i>등산 다녀왔다<b style="color:#2F7D6B;margin-left:4px">+3</b></div>' + tab('room'))
cards = ''.join(f'<div class="cm" style="left:{20 + (i % 2) * 182}px;top:{200 + (i // 2) * 208}px"><img src="art/{p}_{k}.webp"><b>{NAMES[(p, k)]}</b><i>배우기</i></div>'
                for i, (p, k) in enumerate((('hike', 'walk'), ('guitar', 'sway'), ('camera', 'stand'), ('umbrella', 'walk'), ('mic', 'sway'), ('paint', 'sit'))))
d = phone('④ 다른 사용자(B)에게는', '여럿이 만든 조합만 모아 보여 줌. 만든 사람과 인원수는 안 보임',
          '<div class="hd">동작 만들기</div><div class="cl">닫기</div><div style="position:absolute;left:20px;right:20px;top:100px"><div class="btn" style="margin:0">새로 만들기</div></div>'
          '<div class="lb" style="top:172px">다른 단짝들이 배운 동작</div>' + cards + tab('shop'))
shoot('sheet2', f'<div class="row">{a}{b}{c}{d}</div>', 4 * 418 + 30, 1010)
print('ok')
