#!/usr/bin/env bash
# Creates (or refills) the team's hosted Supabase project from what's in this repo:
#
#   1. Creates a new project on the free plan, with a generated database password saved to
#      supabase/.env.cloud (git-ignored, mode 600). Skipped if PROJECT_REF is set.
#   2. Waits until the project is healthy, links it, and pushes supabase/migrations/ plus the
#      Destination Pack seeds listed in config.toml (Batulao, Ulap, Pulag). local-team.sql is not
#      in that list, so the local-only test account never reaches the cloud.
#   3. Uploads each content/<id>/<id>.pmtiles to the 'maps' bucket under the name its seed row uses.
#   4. Adds TEAM_EMAILS to team_members, so those people can use the Admin Portal once they have
#      an account in Supabase Auth.
#   5. Backs up and rewrites apps/admin/.env.local and apps/mobile/.env.local with the new URL and
#      anon key. The phone needs a new build after this, because the URL is baked in at build time.
#
# Needs: `supabase login` done first (or SUPABASE_ACCESS_TOKEN set), python3, openssl.
#
# Usage:
#   scripts/cloud-setup.sh
#   PROJECT_NAME=tahak-mobile REGION=ap-southeast-1 TEAM_EMAILS="a@x.com,b@y.com" scripts/cloud-setup.sh
#   PROJECT_REF=abcdefghijklmnop scripts/cloud-setup.sh     # refill an existing project, no create
#
# Options (environment):
#   PROJECT_NAME  default tahak-mobile
#   REGION        default ap-southeast-1 (Singapore, closest to the Philippines)
#   ORG_ID        needed only if your account has more than one organization
#   TEAM_EMAILS   comma-separated Admin Portal emails; optional
#   PROJECT_REF   use this existing project instead of creating one
#   SKIP_ENV=1    don't touch the apps' .env.local files
# Safe to run again with PROJECT_REF: migrations, seeds and uploads all replace what's there.
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ -n "${SUPABASE:-}" ]]; then
  sb=("$SUPABASE")
elif command -v supabase > /dev/null && supabase --version > /dev/null 2>&1; then
  sb=(supabase)
else
  sb=(npx -y supabase@2.120.0)
fi

PROJECT_NAME="${PROJECT_NAME:-tahak-mobile}"
REGION="${REGION:-ap-southeast-1}"
secrets_file="supabase/.env.cloud"

json() { python3 -I -c "$1"; }

echo "==> Checking you're logged in to Supabase…"
if ! orgs_json="$("${sb[@]}" orgs list -o json 2> /dev/null)"; then
  echo "Not logged in. Run:  npx supabase@2.120.0 login   then rerun this script." >&2
  exit 1
fi

if [[ -z "${PROJECT_REF:-}" ]]; then
  if [[ -z "${ORG_ID:-}" ]]; then
    ORG_ID="$(printf '%s' "$orgs_json" | json '
import json, sys
orgs = json.load(sys.stdin)
if len(orgs) != 1:
    sys.exit("You have %d organizations. Set ORG_ID to one of: %s" % (len(orgs), ", ".join(o["id"] + " (" + o.get("name", "") + ")" for o in orgs)))
print(orgs[0]["id"])')"
  fi

  db_password="$(openssl rand -base64 33 | tr -dc 'A-Za-z0-9' | head -c 32)"
  umask 077
  cat > "$secrets_file" <<EOF
# Written by scripts/cloud-setup.sh. Git-ignored. The hosted database password for $PROJECT_NAME.
SUPABASE_DB_PASSWORD=$db_password
EOF
  echo "==> Creating project '$PROJECT_NAME' in $REGION (password saved to $secrets_file)…"
  created="$("${sb[@]}" projects create "$PROJECT_NAME" --org-id "$ORG_ID" --region "$REGION" \
    --db-password "$db_password" -o json)"
  PROJECT_REF="$(printf '%s' "$created" | json '
import json, sys
p = json.load(sys.stdin)
print(p.get("ref") or p.get("id"))')"
  echo "    Project ref: $PROJECT_REF"
  printf 'SUPABASE_PROJECT_REF=%s\n' "$PROJECT_REF" >> "$secrets_file"
else
  [[ -f "$secrets_file" ]] || { echo "PROJECT_REF is set but $secrets_file has no password. Put SUPABASE_DB_PASSWORD=… in it." >&2; exit 1; }
  db_password="$(sed -n 's/^SUPABASE_DB_PASSWORD=//p' "$secrets_file")"
fi

echo "==> Waiting for the project to be healthy (usually 1–3 minutes)…"
for _ in $(seq 1 60); do
  status="$("${sb[@]}" projects list -o json 2> /dev/null | REF="$PROJECT_REF" json '
import json, os, sys
for p in json.load(sys.stdin):
    if (p.get("ref") or p.get("id")) == os.environ["REF"]:
        print(p.get("status", "")); break' || true)"
  [[ "$status" == "ACTIVE_HEALTHY" ]] && break
  printf '    %s\n' "${status:-starting}"
  sleep 10
done
[[ "$status" == "ACTIVE_HEALTHY" ]] || { echo "Project isn't healthy after 10 minutes (status: $status). Rerun with PROJECT_REF=$PROJECT_REF later." >&2; exit 1; }

echo "==> Linking and pushing migrations and Destination Pack seeds…"
"${sb[@]}" link --project-ref "$PROJECT_REF" --password "$db_password" > /dev/null
"${sb[@]}" db push --linked --include-seed --password "$db_password" --yes

echo "==> Uploading maps…"
for seed in supabase/seed/*.sql; do
  id="$(basename "$seed" .sql)"
  map_file="content/$id/$id.pmtiles"
  [[ -f "$map_file" ]] || continue
  map_path="$(grep -oE "'$id-v[0-9]+\.pmtiles'" "$seed" | head -1 | tr -d "'")"
  [[ -n "$map_path" ]] || continue
  map_bytes="$(wc -c < "$map_file" | tr -d ' ')"
  echo "    $map_file -> maps/$map_path"
  "${sb[@]}" storage cp "$map_file" "ss:///maps/$map_path" --linked --experimental \
    --content-type application/vnd.pmtiles --cache-control "max-age=300" > /dev/null
  "${sb[@]}" db query --linked "update public.destinations set map_bytes = $map_bytes where id = '$id'" > /dev/null
done

if [[ -n "${TEAM_EMAILS:-}" ]]; then
  echo "==> Adding the team to team_members…"
  values="$(TEAM_EMAILS="$TEAM_EMAILS" json '
import os
emails = [e.strip().lower() for e in os.environ["TEAM_EMAILS"].split(",") if e.strip()]
print(", ".join("(\x27%s\x27)" % e.replace("\x27", "") for e in emails))')"
  "${sb[@]}" db query --linked "insert into public.team_members (email) values $values on conflict do nothing" > /dev/null
fi

api_url="https://$PROJECT_REF.supabase.co"
anon_key="$("${sb[@]}" projects api-keys --project-ref "$PROJECT_REF" -o json | json '
import json, sys
keys = json.load(sys.stdin)
pick = next((k for k in keys if k.get("name") == "anon"), None) \
    or next((k for k in keys if k.get("type") == "publishable"), None)
if not pick: sys.exit("No anon or publishable key found.")
print(pick["api_key"])')"

if [[ -z "${SKIP_ENV:-}" ]]; then
  echo "==> Writing app env files (old ones kept as .env.local.bak)…"
  for f in apps/admin/.env.local apps/mobile/.env.local; do [[ -f "$f" ]] && cp "$f" "$f.bak"; done
  cat > apps/admin/.env.local <<EOF
# Written by scripts/cloud-setup.sh for hosted project $PROJECT_REF. Git-ignored.
VITE_SUPABASE_URL=$api_url
VITE_SUPABASE_ANON_KEY=$anon_key
EOF
  cat > apps/mobile/.env.local <<EOF
# Written by scripts/cloud-setup.sh for hosted project $PROJECT_REF. Git-ignored.
EXPO_PUBLIC_SUPABASE_URL=$api_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=$anon_key
EOF
fi

cat <<EOF

Done. Hosted project $PROJECT_REF is set up.
  API:        $api_url
  Dashboard:  https://supabase.com/dashboard/project/$PROJECT_REF
Next:
  - Rebuild and reinstall the app so it uses the new URL: cd apps/mobile && npx expo run:android --device
  - Team members sign up or are invited in the dashboard (Authentication > Users); their emails
    must match TEAM_EMAILS.
EOF
