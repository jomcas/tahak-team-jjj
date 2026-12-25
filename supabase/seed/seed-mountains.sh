#!/usr/bin/env bash
# Publishes the 89 Destination Packs and the mountain list in content/mountains/ to the linked
# Supabase project. This is the live catalog: phones see the new packs as soon as it finishes.
#
# Needs migration 20261225090000_mountains.sql (`supabase db push --linked`) and the map files
# (content/mountains/scripts/pipeline/maps.sh; see content/mountains/README.md).
# Maps go up first, so no pack is listed before its map exists. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/../.."
SUPABASE="${SUPABASE:-$(command -v supabase)}"

python3 -I content/mountains/scripts/validate.py
python3 -I content/mountains/scripts/build_seed.py

upload() {
  "$SUPABASE" storage cp "$1" "ss:///maps/$(basename "$1" .pmtiles)-v1.pmtiles" --linked --experimental \
    --content-type application/vnd.pmtiles --cache-control "max-age=300" > /dev/null || { echo "upload failed: $1" >&2; return 1; }
}
export -f upload; export SUPABASE
printf '%s\0' content/mountains/maps/*.pmtiles | xargs -0 -P 4 -n 1 bash -c 'upload "$0"'

"$SUPABASE" db query --linked -f supabase/seed/mountains.sql > /dev/null
"$SUPABASE" db query --linked "select level, count(*) from public.mountains group by level"
echo "Done."
