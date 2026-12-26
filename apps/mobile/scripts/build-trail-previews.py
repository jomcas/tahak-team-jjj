"""Rebuild first-launch previews from the local seeds. Never includes maps or geometry."""
from pathlib import Path
import json
import re

mobile = Path(__file__).resolve().parents[1]
seeds = mobile.parents[1] / 'supabase' / 'seed'
previews = {}
for name in ('mountains', 'batulao', 'pulag', 'ulap'):
    seed = (seeds / f'{name}.sql').read_text()
    for block in seed.split('insert into public.destinations')[1:]:
        destination, trails = block.split('insert into public.trails', 1)
        map_path, size = re.search(r"'([^']+\.pmtiles)', (\d+)", destination).groups()
        data = []
        for row in trails.split('insert into public.waypoints')[0].splitlines():
            if not row.startswith("  ('"):
                continue
            fields = re.findall(r"'((?:[^']|'')*)'", row, flags=re.ASCII)
            tid, did, title, fil = [field.replace("''", "'") for field in fields[:4]]
            numbers = re.search(r"', (\d+), (\d+),(?: (\d+),)?", row).groups()
            distance, ascent, down = numbers
            data.append(dict(id=tid, name=title, nameFil=fil, distanceM=int(distance),
                             ascentM=int(ascent), descentMinutes=int(down) if down else None))
        assert data
        previews[did] = dict(mapPath=map_path, mapBytes=int(size), trails=data)
(mobile / 'assets' / 'trailPreviews.json').write_text(json.dumps(previews, ensure_ascii=False, indent=2)+'\n')
