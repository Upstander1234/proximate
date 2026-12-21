# clothing bug triage (reviewed, nothing applied)

The delegated fix run was rejected: it broke the passing "online order arrives 2 days later" check, retuned item data (`loosetee`) with no anchor,
and rewrote the patient exposure locks so a top alone left the torso exposed, which is wrong and regresses the 60/60 `verifyPatientExposure` suite.
Still open from `clothing.md` (small, safe, not yet done): `soil()` accepts a negative amount (clamp at 0), `launder()` on a missing closet,
`buy()` with an unknown source, `toggleWorn()` with a dress should clear the outer layer, `previewWarmth()` of an unknown item.
Needs a design call first: same-day delivery (`receiveDeliveries`), patient clothing for unknown outfit types.
