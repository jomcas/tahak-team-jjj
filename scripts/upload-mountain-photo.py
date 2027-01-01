#!/usr/bin/env python3
"""Optimize and upload a verified mountain photo to Supabase Storage ('mountain-photos')
and register its metadata in public.mountain_photos.

Usage:
  python3 scripts/upload-mountain-photo.py \
    --mountain-id ulap-summit \
    --file /path/to/photo.jpg \
    --credit "MARKOFRANCO" \
    --license "CC BY-SA 4.0, Wikimedia Commons" \
    --source-url "https://commons.wikimedia.org/wiki/File:..." \
    --caption "Pine ridge along Mt. Ulap Eco-Trail" \
    [--position 0] [--cover] [--slug cover]
"""
from __future__ import annotations

import argparse
import hashlib
from pathlib import Path
import re
import subprocess
import sys
import tempfile

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
TARGET_W, TARGET_H = 960, 720


def sql_str(value: str | None) -> str:
    if value is None:
        return 'null'
    cleaned = value.strip()
    if not cleaned:
        return 'null'
    return "'" + cleaned.replace("'", "''") + "'"


def optimize_to_webp(src: Path, dest: Path) -> tuple[int, int, int]:
    im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
    w, h = im.size
    if w < 400 or h < 300:
        raise ValueError(f'Image too small ({w}x{h}); minimum 400x300 required')
    target_ratio = TARGET_W / TARGET_H
    cur_ratio = w / h
    if cur_ratio > target_ratio:
        nw = int(round(h * target_ratio))
        left = (w - nw) // 2
        im = im.crop((left, 0, left + nw, h))
    else:
        nh = int(round(w / target_ratio))
        top = int(round((h - nh) * 0.45))
        im = im.crop((0, top, w, top + nh))
    im = im.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
    im.save(dest, 'WEBP', quality=80, method=6)
    return TARGET_W, TARGET_H, dest.stat().st_size


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--mountain-id', required=True)
    parser.add_argument('--file', required=True)
    parser.add_argument('--credit', required=True)
    parser.add_argument('--license', required=True)
    parser.add_argument('--source-url', default='')
    parser.add_argument('--caption', default='')
    parser.add_argument('--position', type=int, default=0)
    parser.add_argument('--cover', action='store_true')
    parser.add_argument('--slug', default='')
    args = parser.parse_args()

    mid = args.mountain_id.strip()
    if not re.fullmatch(r'[a-z0-9-]+', mid):
        sys.exit(f'Invalid mountain_id: {mid}')

    src = Path(args.file)
    if not src.exists():
        sys.exit(f'File not found: {src}')

    with tempfile.TemporaryDirectory() as tmp:
        out_webp = Path(tmp) / 'photo.webp'
        w, h, size = optimize_to_webp(src, out_webp)
        digest = hashlib.sha256(out_webp.read_bytes()).hexdigest()[:10]
        slug = re.sub(r'[^a-z0-9-]+', '-', args.slug.lower()).strip('-') or digest
        storage_path = f'{mid}/{slug}.webp'

        cp_cmd = [
            'supabase',
            'storage',
            'cp',
            str(out_webp),
            f'ss:///mountain-photos/{storage_path}',
            '--remote',
            '--yes',
            '--experimental',
            '--content-type',
            'image/webp',
            '--cache-control',
            'max-age=86400',
        ]
        subprocess.run(cp_cmd, cwd=ROOT, check=True)

        sql_parts = []
        if args.cover:
            sql_parts.append(
                f"update public.mountain_photos set is_cover = false, updated_at = now() "
                f"where mountain_id = {sql_str(mid)} and is_cover and storage_path <> {sql_str(storage_path)};"
            )
        sql_parts.append(
            f"insert into public.mountain_photos "
            f"(mountain_id, storage_path, caption, credit, license, source_url, position, is_cover, width, height, bytes, updated_at) "
            f"values ({sql_str(mid)}, {sql_str(storage_path)}, {sql_str(args.caption)}, {sql_str(args.credit)}, "
            f"{sql_str(args.license)}, {sql_str(args.source_url)}, {args.position}, {'true' if args.cover else 'false'}, "
            f"{w}, {h}, {size}, now()) "
            f"on conflict (storage_path) do update set "
            f"caption = excluded.caption, credit = excluded.credit, license = excluded.license, "
            f"source_url = excluded.source_url, position = excluded.position, is_cover = excluded.is_cover, "
            f"width = excluded.width, height = excluded.height, bytes = excluded.bytes, updated_at = now();"
        )
        sql = '\n'.join(sql_parts)
        subprocess.run(['supabase', 'db', 'query', '--remote', '--yes', sql], cwd=ROOT, check=True)
        print(f'Uploaded {storage_path} ({w}x{h}, {size} bytes) for {mid} (cover={args.cover})')


if __name__ == '__main__':
    main()
