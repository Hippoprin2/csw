#!/bin/bash
# 소품 1개 x 움직임 5개 정지 그림: stills.sh <prop> <tmp> <out_dir> [frame]
set -e; cd "$(dirname "$0")/../../.."
p=$1 T=$2 O=$3 f=${4:-9}
blender -b --python design/monetization/maker/combos.py -- $p $T > $T/$p.log 2>&1
for k in stand walk hop sit sway; do blender -b $T/${p}_$k.blend -P scripts/blender/render_clip.py -- $T/$p-$k 0.12 frames=$f >> $T/$p.log 2>&1; cp $T/$p-$k/f_$(printf %04d $f).png $O/${p}_$k.png; done
