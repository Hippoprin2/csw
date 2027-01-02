"""이름 붙인 조합 8개를 한 영상으로: movie.py <프레임 폴더가 있는 tmp> → combos.mp4 (2열 4줄, 12fps, 5번 반복)"""
import os, pathlib, shutil, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
T = pathlib.Path(sys.argv[1]); D = pathlib.Path(__file__).resolve().parent
L = [('hike_walk', '등산', '걷기 + 배낭·지팡이'), ('tennis_hop', '테니스', '뛰기 + 라켓'), ('paint_sit', '그림 그리기', '앉기 + 붓·팔레트'), ('guitar_sway', '기타 연습', '몸 흔들기 + 기타'),
     ('camera_stand', '사진 찍기', '가만히 서기 + 카메라'), ('weight_stand', '근력 운동', '가만히 서기 + 아령'), ('mic_sway', '노래 부르기', '몸 흔들기 + 마이크'), ('umbrella_walk', '비 오는 날 산책', '걷기 + 우산')]
F = lambda s, i: ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc', s, index=i)
f1, f2 = F(38, 6), F(26, 2)
W, H = 540, 600
FF = shutil.which('ffmpeg') or os.path.expanduser('~/.hermes/tools/ffmpeg-9.0.1-darwin-arm64/ffmpeg')
out = T / 'movie'; out.mkdir(exist_ok=True)
for n in range(16):
    im = Image.new('RGB', (W * 2, H * 4), '#FFFFFF'); d = ImageDraw.Draw(im)
    for i, (c, a, b) in enumerate(L):
        x, y = (i % 2) * W, (i // 2) * H
        d.rounded_rectangle((x + 10, y + 10, x + W - 10, y + H - 10), 36, fill='#F0EBE4')
        h = Image.open(T / f'mv_{c}' / f'f_{1 + n * 2:04d}.png').convert('RGBA').crop((0, 100, 600, 800)).resize((416, 485), Image.LANCZOS)
        im.paste(h, (x + 62, y + 16), h)
        d.text((x + W / 2, y + 512), a, font=f1, fill='#4A3226', anchor='mm'); d.text((x + W / 2, y + 556), b, font=f2, fill='#6E5848', anchor='mm')
    im.save(out / f'{n:02d}.png')
subprocess.run([FF, '-y', '-loglevel', 'error', '-stream_loop', '4', '-framerate', '12', '-i', str(out / '%02d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', str(D / 'combos.mp4')], check=True)
im.save(T / 'movie_last.png')
