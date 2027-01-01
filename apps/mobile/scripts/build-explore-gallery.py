"""Generate offline Copernicus shaded-relief thumbnails and simplified OSM trail routes
for all 238 mapped mountains in Explore's Trail Relief gallery.

Run from repo root:
  uv run --with rasterio --with scipy --with pillow --with certifi \\
    python3 apps/mobile/scripts/build-explore-gallery.py --force

Without --force, mountains that already have both images are skipped. Heights are cached in
/tmp/tahak-relief-cache, so a second run needs no network.
"""
from __future__ import annotations

import base64
from concurrent.futures import ProcessPoolExecutor, as_completed
import json
import math
import os
from pathlib import Path
import sys
import time

import certifi
import numpy as np
from PIL import Image
import rasterio
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter, label, map_coordinates

os.environ.update(
    GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
    CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',
    GDAL_HTTP_MAX_RETRY='4',
    GDAL_HTTP_RETRY_DELAY='2',
    GDAL_HTTP_TIMEOUT='90',
    GDAL_CACHEMAX='128',
    CURL_CA_BUNDLE=certifi.where(),
)

ROOT = Path(__file__).resolve().parents[3]
MOBILE = ROOT / 'apps' / 'mobile'
CATALOG_PATH = ROOT / 'content' / 'mountains' / 'catalog.json'
PACKS_DIR = ROOT / 'content' / 'mountains' / 'packs'
DAY_DIR = MOBILE / 'assets' / 'relief' / 'day'
NIGHT_DIR = MOBILE / 'assets' / 'relief' / 'night'
PHOTO_DIR = MOBILE / 'assets' / 'photos'
ROUTES_PATH = MOBILE / 'assets' / 'reliefRoutes.json'
REGISTRY_PATH = MOBILE / 'src' / 'modules' / 'explore' / 'reliefRegistry.ts'
CACHE_DIR = Path('/tmp/tahak-relief-cache')
LEGACY_CACHE_DIR = Path('/tmp/eg/cache')

W, H = 640, 480
OUT_W, OUT_H = 640, 480
CONTOURS = 13
WEBP = dict(quality=40, method=6)


def dp(pts: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    if len(pts) < 3:
        return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1
    length = math.hypot(dx, dy)
    dists = [
        abs(dy * (x - x1) - dx * (y - y1)) / length if length else math.hypot(x - x1, y - y1)
        for x, y in pts
    ]
    idx = max(range(len(pts)), key=dists.__getitem__)
    if dists[idx] > eps:
        return dp(pts[: idx + 1], eps)[:-1] + dp(pts[idx:], eps)
    return [pts[0], pts[-1]]


def load_trails(m: dict) -> list[tuple[str, list[list[float]]]]:
    did = m['destination_id']
    if did in ('batulao', 'ulap', 'pulag'):
        gj = json.loads((ROOT / 'content' / did / 'trail.geojson').read_text())
        out = []
        for feat in gj['features']:
            if feat['geometry']['type'] == 'LineString':
                out.append((feat['properties']['id'], feat['geometry']['coordinates']))
        return out
    pack = json.loads((PACKS_DIR / f'{did}.json').read_text())
    return [(t['id'], t['coordinates']) for t in pack['trails'] if t.get('coordinates')]


def pick_badge_corner(trails_xy: list[list[list[int]]], summit: list[int]) -> str:
    pts = [p for p in (trails_xy[0] if trails_xy else [])] + [summit] * 9

    def count(left: bool, bottom: bool) -> int:
        return sum(
            1
            for x, y in pts
            if (x < 330 if left else x > 310) and (y > 350 if bottom else y < 130)
        )

    candidates = [
        ('tl', count(True, False)),
        ('bl', count(True, True)),
        ('tr', count(False, False)),
    ]
    candidates.sort(key=lambda item: item[1])
    return candidates[0][0]


_HANDLES: dict[str, rasterio.DatasetReader | None] = {}


TILE_DIR = CACHE_DIR / 'tiles'


def _open_tile(key: str) -> rasterio.DatasetReader | None:
    if key not in _HANDLES:
        local = TILE_DIR / f'{key}.tif'
        src = str(local) if local.exists() else f'/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{key}/{key}.tif'
        try:
            _HANDLES[key] = rasterio.open(src)
        except Exception as err:
            if '404' in str(err) or 'does not exist' in str(err):
                _HANDLES[key] = None
            else:
                raise
    return _HANDLES[key]


def _close_tile(key: str) -> None:
    handle = _HANDLES.pop(key, None)
    if handle is not None:
        try:
            handle.close()
        except Exception:
            pass


# Low ground to summit. High ground is the lightest by day, so the orange Trail reads best near
# the top. Night keeps the same order on a dark olive base.
PALETTES = {
    'day': dict(
        ramp=['#A9BD88', '#BFCE9E', '#D3DCB5', '#E5E6C9', '#F3EDD8', '#FCF7E9'],
        water='#C9D6D0', shadow='#5F7048', light='#FFFDF4', shadow_max=0.34, light_max=0.42,
        line='#5F6C43', minor=0.6, major=0.95,
    ),
    'night': dict(
        ramp=['#1D2618', '#27321F', '#323F28', '#3F4D32', '#4D5C3E', '#5D6C4B'],
        water='#0F1816', shadow='#050803', light='#8E9E72', shadow_max=0.36, light_max=0.16,
        line='#A9B98A', minor=0.36, major=0.7,
    ),
}


def _rgb(value: str) -> np.ndarray:
    return np.array([int(value[i : i + 2], 16) for i in (1, 3, 5)], dtype=np.float64)


def render_art(Z: np.ndarray, metres_per_px: float) -> dict[str, Image.Image]:
    """Topographic card: elevation tints, gentle shading, then contours drawn at twice the size."""
    big = (OUT_H * 2, OUT_W * 2)
    rows, cols = np.meshgrid(
        np.linspace(0, Z.shape[0] - 1, big[0]), np.linspace(0, Z.shape[1] - 1, big[1]), indexing='ij'
    )
    px = metres_per_px * Z.shape[1] / big[1]
    Z = Z.astype(np.float64)

    def smooth(sigma: float) -> np.ndarray:
        return map_coordinates(gaussian_filter(Z, sigma), [rows, cols], order=3, mode='nearest')

    # The 30 m grid holds treetops and noise. Generalize it as a cartographer would.
    ground = smooth(max(5.2, 34.0 / metres_per_px))
    form = smooth(max(6.0, 40.0 / metres_per_px))
    # Resampling leaves ripples about a metre high along the shore. Clean them up, and keep only
    # real bodies of water, not low fields.
    grid = max(1.0, 30.0 / metres_per_px)
    wet = gaussian_filter((np.abs(Z) < 0.02).astype(float), grid) > 0.4
    parts, _ = label(wet)
    wet &= np.bincount(parts.ravel())[parts] > wet.size * 0.004
    shore = map_coordinates(gaussian_filter(wet.astype(float), max(2.5, grid * 0.7)), [rows, cols], order=3)
    sea = shore > 0.5
    shore_away = np.abs(shore - 0.5) / np.maximum(np.hypot(*np.gradient(shore)), 1e-3)
    shore_ink = np.clip(2.0 - shore_away, 0, 1)
    lo, hi = np.percentile(ground, [1, 99.7])
    span = max(hi - lo, 1.0)

    # Contours: a round interval giving about 7 to 13 lines, every fifth one heavier.
    step = next((q for q in (5, 10, 20, 25, 40, 50, 100, 200) if span / q <= CONTOURS), 250)
    level = ground / step
    grad = np.hypot(*np.gradient(level))
    away = np.abs(level - np.round(level)) / np.maximum(grad, 1e-6)
    drawn = (np.round(level) >= 1) & (grad > 0.0015) & ~sea
    major = np.round(level) % 5 == 0
    # Fade light contours where a cliff would pack them into a solid patch.
    room = np.clip((1 / np.maximum(grad, 1e-6) - 7) / 7, 0, 1)
    minor_ink = np.clip(1.5 - away, 0, 1) * (drawn & ~major) * room
    major_ink = np.clip(2.3 - away, 0, 1) * (drawn & major)

    # Tints step at the contours, so color and line agree.
    tint = np.clip((np.floor(level) * step + step / 2 - lo) / span, 0, 1)

    exaggeration = np.clip(px * big[1] * 0.2 / span, 1.0, 2.6)
    gy, gx = np.gradient(form * exaggeration, px)
    nz = 1 / np.sqrt(1 + gx**2 + gy**2)

    def lit(azimuth: float, altitude: float) -> np.ndarray:
        a, e = math.radians(azimuth), math.radians(altitude)
        flat = math.sin(e)
        return (-gx * math.sin(a) + gy * math.cos(a)) * nz * math.cos(e) + nz * flat - flat

    shade = 0.7 * lit(315, 45) + 0.3 * lit(270, 50)
    shadow = 1 - np.exp(-np.maximum(-shade, 0) * 1.9)
    light = 1 - np.exp(-np.maximum(shade, 0) * 3.0)

    out = {}
    for mode, look in PALETTES.items():
        ramp = np.array([_rgb(v) for v in look['ramp']])
        at = tint * (len(ramp) - 1)
        img = np.dstack([np.interp(at, range(len(ramp)), ramp[:, i]) for i in range(3)])

        def blend(color: str, amount: np.ndarray) -> None:
            nonlocal img
            img += (_rgb(color) - img) * amount[..., None]

        blend(look['shadow'], shadow * look['shadow_max'])
        blend(look['light'], light * look['light_max'])
        blend(look['line'], minor_ink * look['minor'])
        blend(look['line'], major_ink * look['major'])
        img[sea] = _rgb(look['water'])
        blend(look['line'], shore_ink * look['major'] * 0.7)
        out[mode] = Image.fromarray(np.clip(img + 0.5, 0, 255).astype(np.uint8)).resize(
            (OUT_W, OUT_H), Image.Resampling.BOX
        )
    return out


def render_one_mountain(m: dict, force: bool = False) -> tuple[str, dict]:
    did = m['destination_id']
    mid = m['id']
    trails = load_trails(m)
    lat0 = m['latitude']
    lon0 = m['longitude']
    kx = 111320.0 * math.cos(math.radians(lat0))
    ky = 110600.0

    primary_coords = trails[0][1] if trails else [[lon0, lat0]]
    pts = list(primary_coords) + [[lon0, lat0]]
    xs = [p[0] * kx for p in pts]
    ys = [p[1] * ky for p in pts]
    w = max((max(xs) - min(xs)) / 0.74, (max(ys) - min(ys)) / 0.58 * 4 / 3, 2800.0)
    h = w * 0.75
    cx, cy = (max(xs) + min(xs)) / 2.0, (max(ys) + min(ys)) / 2.0
    b = ((cx - w / 2.0) / kx, (cy - h / 2.0) / ky, (cx + w / 2.0) / kx, (cy + h / 2.0) / ky)

    lon = np.linspace(b[0], b[2], W)
    lat = np.linspace(b[3], b[1], H)
    cache_file = CACHE_DIR / f'{did}.npy'
    legacy_file = LEGACY_CACHE_DIR / f'{mid}.npy'
    day_path = DAY_DIR / f'{did}.webp'
    night_path = NIGHT_DIR / f'{did}.webp'

    if force or not (day_path.exists() and night_path.exists()):
        if cache_file.exists():
            Z = np.load(cache_file)
        elif legacy_file.exists():
            Z = np.load(legacy_file)
            np.save(cache_file, Z)
        else:
            Z = np.zeros((H, W), dtype=np.float32)
            LO, LA = np.meshgrid(lon, lat)
            for la in range(math.floor(b[1]), math.floor(b[3]) + 1):
                for lo in range(math.floor(b[0]), math.floor(b[2]) + 1):
                    key = f'Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM'
                    for attempt in range(3):
                        try:
                            r = _open_tile(key)
                            if r is None:
                                a = None
                                break
                            pad = 0.003
                            win = (
                                from_bounds(
                                    max(b[0] - pad, lo),
                                    max(b[1] - pad, la),
                                    min(b[2] + pad, lo + 1),
                                    min(b[3] + pad, la + 1),
                                    r.transform,
                                )
                                .round_offsets()
                                .round_lengths()
                            )
                            a = r.read(1, window=win).astype(np.float64)
                            T = r.window_transform(win)
                            break
                        except Exception:
                            _close_tile(key)
                            if attempt == 2:
                                raise
                            time.sleep(1.0 * (attempt + 1))
                    if a is None:
                        continue
                    cc = (LO - T.c) / T.a - 0.5
                    rr = (LA - T.f) / T.e - 0.5
                    ok = (np.floor(LO) == lo) & (np.floor(LA) == la)
                    Z[ok] = map_coordinates(a, [rr[ok], cc[ok]], order=3, mode='nearest')
            np.save(cache_file, Z)

        for mode, image in render_art(Z, w / W).items():
            image.save((DAY_DIR if mode == 'day' else NIGHT_DIR) / f'{did}.webp', 'WEBP', **WEBP)

    def to_xy(coord: list[float]) -> tuple[float, float]:
        return ((coord[0] - b[0]) / (b[2] - b[0]) * W, (b[3] - coord[1]) / (b[3] - b[1]) * H)

    simplified_trails = []
    for tid, coords in trails:
        q = [to_xy(c) for c in coords]
        path = [[round(x), round(y)] for x, y in dp(q, 1.6)]
        if len(path) >= 2:
            simplified_trails.append({'id': tid, 'p': path})

    sx, sy = to_xy([lon0, lat0])
    summit = [round(sx), round(sy)]
    corner = pick_badge_corner([t['p'] for t in simplified_trails], summit)
    return did, {'s': summit, 'c': corner, 't': simplified_trails}


def ensure_spotlight_photo() -> None:
    PHOTO_DIR.mkdir(parents=True, exist_ok=True)
    out = PHOTO_DIR / 'ulap.webp'
    if out.exists():
        return
    lavish = ROOT / '.lavish' / 'explore-gallery' / 'index.html'
    if lavish.exists():
        html = lavish.read_text()
        start = html.find('const D=') + 8
        end = html.find('};\n', start) + 1
        data = json.loads(html[start:end])
        uri = data.get('photo', '')
        if uri.startswith('data:image/webp;base64,'):
            out.write_bytes(base64.b64decode(uri.split(',', 1)[1]))
            return
    src = Path('/tmp/eg/ph/ulap.jpg')
    if src.exists():
        im = Image.open(src).convert('RGB')
        w, h = im.size
        target = 4 / 3
        if w / h > target:
            nw = int(h * target)
            left = (w - nw) // 2
            im = im.crop((left, 0, left + nw, h))
        else:
            nh = int(w / target)
            top = int((h - nh) * 0.47)
            im = im.crop((0, top, w, top + nh))
        im.resize((960, 720), Image.Resampling.LANCZOS).save(out, 'WEBP', quality=78, method=6)


def write_registry(dids: list[str]) -> None:
    lines = [
        '// Generated by apps/mobile/scripts/build-explore-gallery.py — do not edit by hand.',
        "import type { ImageSourcePropType } from 'react-native';",
        '',
        'export type ReliefPair = { day: ImageSourcePropType; night: ImageSourcePropType };',
        '',
        'export const RELIEF_IMAGES: Record<string, ReliefPair> = {',
    ]
    for did in sorted(dids):
        lines.append(
            f"  '{did}': {{ day: require('../../../assets/relief/day/{did}.webp'), night: require('../../../assets/relief/night/{did}.webp') }},"
        )
    lines.extend(
        [
            '};',
            '',
            'export type SpotlightPhoto = {',
            '  source: ImageSourcePropType;',
            '  credit: string;',
            '  license: string;',
            '};',
            '',
            '// Verified, credited mountain photos for the Explore spotlight slot.',
            'export const SPOTLIGHT_PHOTOS: Record<string, SpotlightPhoto> = {',
            '  ulap: {',
            "    source: require('../../../assets/photos/ulap.webp'),",
            "    credit: 'MARKOFRANCO',",
            "    license: 'CC BY-SA 4.0, Wikimedia Commons',",
            '  },',
            '};',
            '',
        ]
    )
    REGISTRY_PATH.write_text('\n'.join(lines))


def main() -> None:
    force = '--force' in sys.argv[1:]
    DAY_DIR.mkdir(parents=True, exist_ok=True)
    NIGHT_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    ensure_spotlight_photo()

    catalog = json.loads(CATALOG_PATH.read_text())
    mapped = [m for m in catalog if m.get('level') == 'trail' and m.get('destination_id')]
    print(f'Processing {len(mapped)} mapped mountains...', flush=True)

    routes: dict[str, dict] = {}
    t0 = time.time()
    done = 0
    with ProcessPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(render_one_mountain, m, force) for m in mapped]
        for fut in as_completed(futures):
            did, data = fut.result()
            routes[did] = data
            done += 1
            if done % 10 == 0 or done == len(mapped):
                print(f'Rendered {done}/{len(mapped)} relief maps ({time.time() - t0:.1f}s)...', flush=True)

    ROUTES_PATH.write_text(json.dumps(dict(sorted(routes.items())), separators=(',', ':')) + '\n')
    write_registry(list(routes.keys()))

    day_bytes = sum(p.stat().st_size for p in DAY_DIR.glob('*.webp'))
    night_bytes = sum(p.stat().st_size for p in NIGHT_DIR.glob('*.webp'))
    photo_bytes = sum(p.stat().st_size for p in PHOTO_DIR.glob('*.webp'))
    routes_bytes = ROUTES_PATH.stat().st_size
    total_mb = (day_bytes + night_bytes + photo_bytes + routes_bytes) / (1024 * 1024)
    print(
        f'Done in {time.time() - t0:.1f}s: {len(routes)} mountains | '
        f'day={day_bytes/1e6:.2f}MB night={night_bytes/1e6:.2f}MB '
        f'photo={photo_bytes/1e3:.0f}KB routes={routes_bytes/1e3:.0f}KB | '
        f'total={total_mb:.2f} MiB'
    )


if __name__ == '__main__':
    main()
