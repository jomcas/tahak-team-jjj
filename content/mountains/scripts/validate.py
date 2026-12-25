#!/usr/bin/env python3
"""Check content/mountains/. Standard library only (plus the pmtiles CLI for the maps).

    python3 -I content/mountains/scripts/validate.py
"""
import json
import math
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
bad = []


def dist(a, b):
    k = math.cos(math.radians((a[1] + b[1]) / 2))
    return 111195 * math.hypot((a[0] - b[0]) * k, a[1] - b[1])


def check(ok, msg):
    if not ok:
        bad.append(msg)


cat = json.loads((HERE / "catalog.json").read_text())
packs = [json.loads(p.read_text()) for p in sorted((HERE / "packs").glob("*.json"))]
by = {c["destination_id"]: c for c in cat if c["destination_id"]}
check(len({c["id"] for c in cat}) == len(cat), "duplicate mountain id")
for c in cat:
    check(re.fullmatch(r"[a-z0-9-]+", c["id"]), f"bad id {c['id']}")
    check(c["sources"], f"{c['id']}: no source")
    check((c["level"] == "trail") == bool(c["destination_id"]), f"{c['id']}: level and pack disagree")
    check(c["latitude"] is None or (4 < c["latitude"] < 21.5 and 116 < c["longitude"] < 127), f"{c['id']}: outside PH")
    check(c["elevation_m"] is None or 0 < c["elevation_m"] <= 2956, f"{c['id']}: height {c['elevation_m']}")
tid, wid = set(), set()
for p in packs:
    n = p["id"]
    check(n in by, f"{n}: not in the catalog")
    check(n not in by or by[n]["status"] == "not_confirmed", f"{n}: has a pack but is reported {by[n]['status']}" if n in by else "")
    check(abs(p["elevation_m"] - p["dem_summit_m"]) <= 150, f"{n}: height is far from the height model")
    for t in p["trails"]:
        c = t["coordinates"]
        L = sum(dist(a, b) for a, b in zip(c, c[1:]))
        check(abs(L - t["distance_m"]) <= max(5, L * .003), f"{t['id']}: length {t['distance_m']} vs {L:.0f}")
        check(max(dist(a, b) for a, b in zip(c, c[1:])) <= 181, f"{t['id']}: gap in the line")
        check(dist(c[-1], (p["longitude"], p["latitude"])) <= 101, f"{t['id']}: does not end at the summit")
        check(t["id"] not in tid, f"{t['id']}: duplicate")
        tid.add(t["id"])
        w = [x for x in p["waypoints"] if x["trail"] == t["id"]]
        check([x["position"] for x in w] == list(range(1, len(w) + 1)), f"{t['id']}: positions")
        check(w[0]["type"] == "jump_off" and w[0]["distance_m"] == 0 and w[-1]["type"] == "summit", f"{t['id']}: ends")
        check(dist(c[0], (w[0]["longitude"], w[0]["latitude"])) < 1, f"{t['id']}: jump-off is not the Trail's start")
        d = [x["distance_m"] for x in w]
        check(d == sorted(d), f"{t['id']}: Waypoint order {d}")
        for x in w:
            check(x["id"] not in wid, f"{x['id']}: duplicate")
            wid.add(x["id"])
            check(x["name"] and x["name_fil"] and x["note"], f"{x['id']}: empty text")
    check(len({t["name"] for t in p["trails"]}) == len(p["trails"]), f"{n}: two Trails share a name")
    for s in p["passages"]:
        check(s["en"] and s["fil"] and s["sources"] and re.fullmatch(r"\d{4}(-\d\d){0,2}", s["as_of"]), f"{n}/{s['key']}: incomplete")


def check_map(p):
    f = HERE / "maps" / f"{p['id']}.pmtiles"
    if not f.exists():
        return f"{p['id']}: no map"
    h = json.loads(subprocess.run([shutil.which("pmtiles"), "show", str(f), "--header-json"], capture_output=True, text=True, check=True).stdout)
    w, s, e, n = h["bounds"]
    for t in p["trails"]:
        for x, y in t["coordinates"]:
            if min((x - w) * 107000, (e - x) * 107000, (y - s) * 110574, (n - y) * 110574) < 1000:
                return f"{p['id']}: the map ends less than 1 km from the Trail"
    return None if h["maxzoom"] == 15 else f"{p['id']}: zoom {h['maxzoom']}"


with ThreadPoolExecutor(8) as ex:
    bad += [m for m in ex.map(check_map, packs) if m]
print(f"{len(cat)} mountains, {len(packs)} packs, {len(tid)} Trails, {len(wid)} Waypoints")
for b in bad[:60]:
    print("  FAIL", b)
print("all checks passed" if not bad else f"{len(bad)} problem(s)")
sys.exit(bool(bad))
