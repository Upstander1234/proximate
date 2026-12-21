# 3D game: next steps (2026-12-21)

## Done (not repeated here)
Phases 0, 2, 3 and 4 (spikes, drive, patient, transport) and much of Phase 5: see the 3D bullet in `CLAUDE.md`.

## Owner tasks
Decided 2026-12-21: photorealism; we model the patient ourselves in Blender. Committed on branch `3d-game` (not pushed).
Open: ambulance and other vehicles, model ourselves or buy/license.

Things only a person can check:
4. Listen to the recorded voices; say which sound wrong.
5. Play one call start to finish: driving feel, interaction ring, talking with the microphone, animation.
6. Try the Claude key option in settings with a real key (untested).
7. Run it on a weaker machine if there is one (never measured).

Optional: more reference videos or AAR notes; reference images for the avatar.

## Our order of work
1. Finish checks: read the Node suite results, `vite build`, browser suites one at a time
   (`verifyScenarios3d`, `verifyPartner3d` not run since the animation work; `verifyCrewAi` is stale).
2. Small fixes: long-looking player forearms; two 404s on the dev page; streaked sky;
   airway adjunct labels mirrored or upside down, BVM ribs too regular, its spec still describes the toon version.
3. Art: patient first (modeled by us), then other people, avatar, kit bag, cot, vehicles. CC0 cloth maps are in `tools/blender/tex/`.
   `person.js` `applyToon` would discard PBR materials; the hair list and jaw joint need hooks.
4. Phase 5 breadth: more scenarios, wire the avatar, apartment and off-shift world, compartment bags and kit,
   player pushes the cot, player-composed handoff report, partner swing into the bay, faster reload,
   accessibility, state-reflecting patient replies, bystander behavior, closed-loop partner talk, radio report.
5. Procedures, only after the rest of Phase 5: airway adjuncts with gag, oxygen, IV, CPR and pads.
6. Phase 1 leftover (the rest of the 2D tick out of `App.jsx`) and Phase 6 consolidation. `od_naloxone` golden trace needs re-recording.

## Low-token jobs (long run time, little to read)
Node suites; browser suites (after Node, not alongside); `node tools/renderVoices.mjs`; Blender re-exports from existing scripts.
