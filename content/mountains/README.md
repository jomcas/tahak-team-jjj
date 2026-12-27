# Philippine mountains

Built 25 December 2026 from public data. Batulao, Pulag and Ulap keep their own folders and seeds; everything else is here.

| Path | What it is |
|---|---|
| `catalog.json` | 2,882 mountains: name, place, height, status, published hike facts, sources |
| `packs/<id>.json` | 235 Destination Packs: 363 Trails, 892 Waypoints, 750 passages in English and Filipino |
| `maps/` | One offline map per pack, 206 MB in all. Git-ignored. |
| `scripts/validate.py` | Checks all of it. Run it after any change. |
| `scripts/build_seed.py` | Writes `supabase/seed/mountains.sql` |
| `scripts/pipeline/` | How the data was made, kept for reference. The scripts expect to run in one working folder. |

## Levels

- `trail` (238, with the three older packs): has a Destination Pack.
- `facts` (79): published hike facts, no Trail in Tahak.
- `listed` (2,565): name and place only. Many are small peaks that nobody may hike.

`status` is `closed` or `unclear` only when a source reports it. **`not_confirmed` does not mean open.**

## When a mountain gets a Trail

All of these must be true:

1. A path in OpenStreetMap runs from a road or trailhead to within 100 m of the summit.
2. At least 90% of it is tagged as a hiking trail or belongs to a hiking route.
3. At least half has a Trail name, or the mountain has a published hike.
4. It is 400 m to 20 km one way, with no straight gap over 180 m.
5. No closure was found that may still be in force, except seasonal ones, which are shown first in the summary.

**Nobody on the team has walked these Trails.** The mapped start is where the path meets a road, which may not be where hikers register.

## Sources

- **Trails, Waypoints, most names:** © OpenStreetMap contributors, ODbL 1.0. Geofabrik Philippines extract, 24 December 2026.
- **Maps:** Protomaps build `20261224`, OpenStreetMap data.
- **Heights:** Copernicus GLO-30 (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA). Used for climbs and to pick between heights that disagree.
- **Extra names and heights:** Wikipedia, *List of mountains in the Philippines*, CC BY-SA 4.0.
- **Hike facts:** Pinoy Mountaineer. Facts only (jump-off, hours, days, difficulty), each with its link and date. No text or photos copied. Most date from 2007 to 2015.

Nothing was taken from the Bundok ng Pinas app.

## Known gaps

- 1,072 mountains have no height and 72 have no position.
- Filipino text was drafted by AI and needs a native reviewer.
- Kalugong, Buga and Purgatory have a mapped start that is as high as or higher than the summit. The paths are real, but check the start.
- Ugo (Pangawan) and Lanaya are much shorter than the published hikes, so the published start is probably lower down.
