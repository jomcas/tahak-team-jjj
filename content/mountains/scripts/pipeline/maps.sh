#!/bin/bash
# cut one offline map per pack: Trails + 3 km, zoom 15
mkdir -p maps; python3 - <<'P' > boxes.txt
import json,math
for p in json.load(open('packs.json')):
    c=[q for t in p['trails'] for q in t['coordinates']]+[[p['longitude'],p['latitude']]]
    a=3/110.574;b=3/(111.32*math.cos(math.radians(p['latitude'])))
    print(p['id'],f"{min(q[0] for q in c)-b:.4f},{min(q[1] for q in c)-a:.4f},{max(q[0] for q in c)+b:.4f},{max(q[1] for q in c)+a:.4f}")
P
one(){ [ -s maps/$1.pmtiles ] && return; for t in 1 2 3 4; do pmtiles extract https://build.protomaps.com/20261224.pmtiles maps/$1.part --bbox=$2 --maxzoom=15 >maps/$1.log 2>&1 && mv maps/$1.part maps/$1.pmtiles && return; rm -f maps/$1.part; sleep 5; done; echo FAIL $1; }
export -f one; xargs -P 5 -L1 bash -c 'one $0 $1' < boxes.txt; ls maps/*.pmtiles | wc -l; du -ch maps/*.pmtiles | tail -1
