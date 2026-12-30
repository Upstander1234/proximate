# Proximate physiology boundary

Authoritative for this development operation. Rewritten 2026-12-30 for `3d-game` (commit `06a39c5`)
from public documentation (CLAUDE.md) and the public interfaces non-physiology code calls. No protected
source file was opened to write this document.

## Rule

The physiology engine is proprietary. This operation does not open its source files, does not edit
them, does not run its verification suites, and does not inspect their git history.

## Protected paths (never open, never edit, never run)

- `src/physio/**` (25 files: the ODE engine, PK, organs, gateway, conditions and related modules)
- `src/physiology.js` (public facade into `src/physio/`)
- `src/ecg.js`, `src/twelveLead.js`, `src/twelveLeadElectrodes.js` (ECG/12-lead presentation of engine output)
- `src/data/drugs.js`, `src/data/procedures.js` (PK/PD data consumed by the engine)
- Physiology and audit suites under `src/scripts/`: `physiologyValidation.mjs`, `mechanismWiring.mjs`,
  `mwSections.mjs`, `scenarioSweep.mjs`, `pkAudit.mjs`, `curveDrugAudit.mjs`, `conservationAudit.mjs`,
  `baselineHemorrhage.mjs`, `renalValidation.mjs`, `arrhythmiaEfficacy.mjs`, `pregnancyBenchmark.mjs`,
  `verifyRestingState.mjs`, `verifyFluidKinetics.mjs`, `verifyHemorrhageReflexes.mjs`,
  `verifyScenarioProse.mjs`, `verifyPatientExposure.mjs`, `ausculRetimeTest.mjs`, and any script whose
  relative import graph reaches a protected module (for example `verifyHands.mjs`,
  `verifyCallRuntime.mjs`, `verifyIncident.mjs`, `verifyDispatch.mjs`, `verifyDispatchCaller.mjs`,
  `verifyEducationCore.mjs` through `src/ecg.js`).

## Allowed interface use

Non-physiology code interacts with the engine only through existing public functions and shared state,
exactly as the game already does (`physio()`, `critical()`, `roster()`, `outcomeReport()` from
`src/physiology.js`; `src/debug/physioDebug.js` is read only). Scenario content in
`src/data/scenarios.js`, `src/data/bodySystems.js`, `src/data/hospitals.js`, `src/data/loadout.js` and
`src/data/maps.js` is content data and may be read and edited.

Mock adapters and test fixtures: non-physiology tests must not import protected modules. A node check
that would transitively load the engine is excluded from `npm test` (rule and list in
`tools/runNodeTests.mjs`) and is not run here. Such code changes are verified by code trace, lint and
build only, and the report says so.

## Work outside the boundary

Dispatch/CAD, communications, EMS equipment, patient care workflows, EMS operations, scenario
authoring, education, career, QA and integration (this operation), plus world/traffic/civilian AI and
fire/police/units (sibling operations). Sibling work lands through `feat/world-traffic-ai` and
`feat/fire-police-units`; this operation integrates their pull requests into the integration branch.

## Documented dependencies on protected work (not attempted)

Engine-side items in `WISHLIST.md` ("Physiology (all engine work)") and every `src/physio/**` defect
listed there, the airway pull-request workstream, and anything that would write protected physiological
state. They stay with the engine owner. If a task needs engine changes, it is recorded as blocked with
the dependency named and skipped.
