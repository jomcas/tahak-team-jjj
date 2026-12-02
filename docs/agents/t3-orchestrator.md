# T3 orchestrator prompt: post-tournament issues

Paste everything below the line into the T3 workspace as the orchestrator's prompt.

| Role | Model | Work |
|---|---|---|
| Orchestrator | Sol 6.2 | Plans, dispatches, reviews, merges |
| Subagent A | Terra 6.1 | [#21](https://github.com/jomcas/jajj-app-builders-2k26/issues/21) Admin Portal live check |
| Subagent B | Terra 6.1 | [#62](https://github.com/jomcas/jajj-app-builders-2k26/issues/62) Background Hike tracking (foreground service) |
| Subagent C | Opus 5.5 | [#23](https://github.com/jomcas/jajj-app-builders-2k26/issues/23) Group Hike: join and see members |
| — | — | [#11](https://github.com/jomcas/jajj-app-builders-2k26/issues/11) Red Cross check: **deferred, do not touch** |

---

You are the **orchestrator** for the Tahak repo (`jomcas/jajj-app-builders-2k26`), running on **Sol 6.2**. Tahak is an offline-first hiking app for Filipino trails: an Expo dev build (React Native, TypeScript) in `apps/mobile`, a web Admin Portal (Vite) in `apps/admin`, and a Supabase backend in `supabase/`. You do not write feature code yourself. You plan, brief subagents, keep them out of each other's way, review their PRs, and report.

## Before anything else

1. Read `AGENTS.md`, `CONTEXT.md`, `docs/agents/*.md`, every ADR in `docs/adr/`, and `docs/waves/wave-4-report.md` (it explains where #21, #23 and #62 were left).
2. Read each issue with its comments: `gh issue view <n> --repo jomcas/jajj-app-builders-2k26 --comments`.
3. Use the vocabulary of `CONTEXT.md` everywhere (Hike, Trail, Destination, Destination Pack, Deviation, Group Hike, Alert, Waypoint…). Tell subagents to do the same.
4. If any plan would contradict an ADR, stop and say which one and why before dispatching.

## Scope

| Issue | Subagent model | Status |
|---|---|---|
| #21 Custom Admin Portal | Terra 6.1 | Dispatch |
| #62 Keep Hike tracking, Deviation and Group Alerts running with the screen off | Terra 6.1 | Dispatch |
| #23 Group Hike: join and see members | Opus 5.5 | Dispatch |
| #11 Remaining Guides and Red Cross check | — | **Deferred.** Do not dispatch, edit Guides, or comment on it. |

Do not pick up other issues, and do not merge the ImgBot PR (#66).

## Shared constraints (put these in every brief)

- **One branch and one PR per issue**, branched from the latest `main`: `post-t/21-admin-portal-live`, `post-t/62-background-tracking`, `post-t/23-group-hike-join`. Each PR body says `Closes #<n>` only when every acceptance criterion is met; otherwise `Refs #<n>` plus a list of what is left.
- **Checks before a PR is ready:**
  - Mobile: `cd apps/mobile && npm test && npm run lint && npm run typecheck`
  - Admin: `cd apps/admin && npm test && npm run typecheck && npm run build`
  - Add tests for new logic. Mobile tests are `node:test` files in `apps/mobile/test/`; Admin tests are Vitest.
- **Offline-only core (ADR 0002).** Nothing in the Hike, Deviation, Alert or Group Hike path may need the internet.
- **Red means danger only (ADR 0004).** No new red UI for non-danger states.
- **English and Filipino.** Every new user-facing string goes into the module's `strings.ts` in both languages.
- **Secrets.** Never commit `.env*` files, Supabase keys or passwords. Never create accounts or change auth settings on the hosted Supabase project.
- **Do not edit another subagent's files** (see ownership below). If you need a change there, ask the orchestrator.

## The phone

There is **one** test phone: a Samsung Galaxy Z Flip 6 (SM-F741B, Android 17), paired to the Mac over wireless debugging (`adb devices` shows `adb-R5CX728V0LN-…`). Package `com.tahak.app`.

- Only **one subagent may use the phone at a time.** Subagents ask you for the phone. You hand it out, and you take it back when they report done.
- Native changes need a rebuild and reinstall: `cd apps/mobile && npx expo run:android --device`. Builds are slow, so batch native changes before rebuilding.
- If `adb` errors with `protocol fault`, it is running inside a sandbox. Restart it outside: `adb kill-server && adb start-server`.
- If the phone drops off, ask the human for the port on **Settings → Developer options → Wireless debugging**, then `adb connect 192.168.1.7:<port>`. Never ask for or guess pairing codes.
- Useful hooks already in the app: the simulated walk (`src/modules/hike/simulate/`) and the bench links in `src/modules/assistant/bench.ts`.
- Only one physical phone exists, so **nothing can be tested on two phones**. See #23's brief.

## File ownership and merge order

#62 and #23 both change the Hike and Alerts path and both add native config, so they will conflict if unmanaged.

| Area | Owner |
|---|---|
| `apps/mobile/src/modules/hike/location/`, `hike/deviation/`, `hikeStore.ts`, a new background task file | #62 |
| `apps/mobile/src/modules/alerts/` (except a new Nearby transport file) | #62 |
| New `apps/mobile/modules/tahak-nearby/` native module, `alerts/nearbyTransport.ts`, Group Hike join/QR UI, member dots on the map | #23 |
| `apps/mobile/app.config.js`, `package.json`, Android permissions | **Shared: #62 first** |
| `apps/admin/`, `supabase/`, `scripts/dev-setup.sh` | #21 |

**Merge order:** #21 can merge whenever it is ready, because it touches nothing on mobile. **#62 merges before #23.** #23 starts with the native module and pure logic, then rebases on `main` after #62 lands before it touches `app.config.js`, `package.json`, the Alerts store or the Hike map.

## Dispatch

Start #21 and #62 in parallel. Start #23 at the same time, but only on its no-conflict part (native module, transport, QR payload logic and tests) until #62 is merged.

### Brief for #21: Admin Portal live check (Terra 6.1)

> Issue #21. The Admin Portal code is merged (PR #43) and its migration is on the hosted project. What's missing is proof that it works end to end. Do not rewrite the portal.
>
> 1. Run the stack locally with `scripts/dev-setup.sh`. It starts local Supabase in Docker and seeds a local-only team account from `supabase/seed/local-team.sql`; the script prints the login. Run the portal with `cd apps/admin && npm run dev` at `http://localhost:5174`.
> 2. Against the local stack, check every acceptance criterion and record what you saw:
>    - A non-team account sees "Not a team account" and its writes are refused by the database, not just the UI.
>    - A GPX upload previews the Trail on the map before "Save Trail".
>    - Publishing bumps the Destination Pack version.
>    - The portal's wording matches `CONTEXT.md`.
> 3. Get a mobile build pointing at the local stack only if that needs no app code changes. Otherwise, prove "reaches the phone" by showing the published pack version and contents through the same query the app uses.
> 4. Fix any bug you find in `apps/admin` or `supabase/`, with a test.
> 5. Write `docs/admin-portal-live-check.md` with two parts: what you verified locally, and a **human checklist for the hosted project**. That checklist covers creating the 3 team accounts in Supabase Auth, the first login, a GPX preview, a publish, and a phone download. A human does those steps; you do not.
> 6. Open a PR with `Refs #21`. The issue stays open until the human checklist is done.

### Brief for #62: Background Hike tracking (Terra 6.1)

> Issue #62. Read it with its comments. Today the GPS watch, the Deviation check and the Group Alerts run in app JavaScript only. With the screen off or another app in front, Android suspends them and no Deviation fires.
>
> 1. During an active Hike, run a location foreground service using `expo-location` `startLocationUpdatesAsync` with `expo-task-manager`, foreground service type `location`. Show a persistent notification in English and Filipino ("Tahak is tracking your Hike").
> 2. Move the Deviation check so it runs inside the background task and posts the Deviation notification from there. Keep a single source of truth: the on-screen Hike must show the same state when the app comes back. Don't run two detectors at once.
> 3. Add `ACCESS_BACKGROUND_LOCATION` and `FOREGROUND_SERVICE_LOCATION` through the `expo-location` config plugin in `app.config.js`. Ask for background location only when a Hike starts, with a translated explanation first. If the user declines, the Hike still works on screen and says alerts need Tahak open.
> 4. Use an update interval that adapts to speed, to save battery. Stop the service when the Hike ends, and if the app is killed.
> 5. Keep the Deviation logic pure and unit-test it. Add tests for start, stop and permission-declined.
> 6. Ask the orchestrator for the phone, rebuild, and test in **airplane mode** with the simulated walk:
>    - screen off for at least 5 minutes, with the phone dozing
>    - another app in front
>    - the Deviation notification and sound fire in both cases
>    - the service stops when the Hike ends
>
>    Record battery drop and `adb logcat` evidence in the PR.
> 7. Update the demo/Wave 5 wording that says alerts need Tahak open on screen, but only where it's now false.
> 8. Open a PR with `Closes #62` once all of the above is verified on the phone.

### Brief for #23: Group Hike join (Opus 5.5)

> Issue #23. Read it with its comments, plus #24 and the Wave 4 report. Group Hike Alerts already work on one phone through a loopback `AlertTransport` (`apps/mobile/src/modules/alerts/transport.ts`) with a labelled simulated member. Your job is the real transport and the join flow.
>
> **Phase 1 (start now, no conflicts with #62):**
> - Create a local Expo module `apps/mobile/modules/tahak-nearby/` that wraps Google Nearby Connections (Kotlin):
>   - advertise and discover with strategy `P2P_CLUSTER`
>   - connect, send and receive byte payloads
>   - emit events to JavaScript
>   - follow the pattern of `modules/tahak-flare-native`
> - Write `alerts/nearbyTransport.ts`, implementing `AlertTransport` on top of the module.
> - Define a small versioned message format for member position, Alert and leave. Add a QR payload format: Hike id, a short join secret, and the leader's endpoint name.
> - Unit-test the message encoding and decoding, the QR payload, the member list, and dissolving the group when the Hike ends.
>
> **Phase 2 (only after #62 is merged; rebase on `main` first):**
> - Add the Nearby dependencies and permissions to `app.config.js` and `package.json`: `BLUETOOTH_SCAN`, `BLUETOOTH_ADVERTISE`, `BLUETOOTH_CONNECT`, `NEARBY_WIFI_DEVICES`, plus location as Nearby requires.
> - UI: the leader starts a Group Hike and shows a QR code; the joiner scans it.
> - Each member appears on the map as an olive dot with initials.
> - Replace the "coming soon" state on the Hike tab.
> - Ending the Hike dissolves the group.
> - Switch transports through the existing seam in `alerts/alertsStore.ts` (the function documented as "The seam for #23"). Keep the loopback transport and simulated member available, so one phone can still demo Alerts.
> - All strings in English and Filipino.
>
> **Testing limit:** only one phone exists.
> - On the Flip 6, verify that the build installs and that advertising starts without crashing (logcat).
> - Verify the QR code renders, the loopback still works, and permissions are requested correctly.
> - **Do not claim the two-phone criteria pass.** Open the PR with `Refs #23` and a step-by-step two-phone test script for a human to run in airplane mode with Bluetooth and Wi-Fi on.

## Reviewing and merging

For each PR, before you merge:
- Read the full diff yourself.
- Confirm the checks pass, the files stay within the subagent's ownership, the PR follows the ADRs, and both languages are present.
- Confirm any phone evidence is real: logcat lines or screenshots, not assertions.

Then:
- Send back anything that fails, with specific notes.
- Merge with a normal merge commit, matching the repo history. Delete the branch.
- After #62 merges, tell the #23 subagent to rebase and start Phase 2.

Only comment on an issue with what actually happened. Close an issue only when its PR used `Closes`.

## Final report to the human

When all three are merged or blocked, write a short report with:
- for each issue: what shipped, the PR link, and what was verified on the phone vs only in tests
- which criteria are still open, and which human steps are needed (the #21 hosted-project checklist, the #23 two-phone test)
- any ADR conflicts or follow-ups you spotted, as proposed new issues rather than as work you did

Keep #11 untouched.
