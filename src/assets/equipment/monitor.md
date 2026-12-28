# Portable monitor/defibrillator (3D call)

Code: `src/sim3d/equipment/monitor.js` (model, screen, cables, tones) and
`src/sim3d/equipment/monitorLogic.js` (device logic, pure). Checks:
`src/scripts/verifyMonitorLogic.mjs`, `tools/browser/verifyMonitor3d.mjs`.

Original design. References (`docs/design/3d.md`,
`resuscitation_sims.md`) informed only the general form of the category: a
boxy case with a carry handle, a screen on the front, a selector knob, side
pouches, cables off one side. No maker's layout, logo, label, color scheme,
sound or asset is copied.

## Model

The case is a Blender model (`tools/blender/monitor.py` -> `public/models/monitor.glb`: rounded case, rubber bumpers, handle, bezel, knob, keys, pouch, port housings), loaded by `monitor.js` over the primitive case below, which stays as the fallback if the file does not load. The screen plane and the three cable ports are still code, so the screen is drawn every frame and cables start at the ports. Babylon's glTF loader maps Blender (X, Y, Z) to (-X, Z, -Y); the script negates x and z to compensate. Checked in a browser (Claude in Chrome): the modeled knob, well and ports sit on the primitives' positions, and the monitor powers up.

The primitive case:

Built from Babylon primitives, toon-shaded (`render/toon.js`). Origin at the
floor under the center of the case; the front faces local +z.

| part | size (m) | color |
|---|---|---|
| case | 0.33 x 0.25 x 0.22 | charcoal #2E3236 |
| foot ring and corner bumpers | 0.35 x 0.03 x 0.24, 0.03 posts | orange rubber #D9772B |
| bezel, screen well | 0.31 x 0.20 | #4A5056, #141618 |
| screen | 0.195 x 0.122, 512 x 320 DynamicTexture, unlit | |
| selector knob, soft keys, charge and shock keys, power key | | |
| carry handle on two posts | 0.27 long | |
| left pouch with zip and flap | 0.06 x 0.20 x 0.20 | #23282C |
| cable ports on the right side | ECG, SpO2, NIBP | |

[A] Size: a transport monitor/defibrillator is about 33 x 28 x 25 cm.

## Where it lives

Stowed on the curb-side shelf aft of the jump bag (`STOWED` in `monitor.js`),
reached through the open side or rear doors. Carried (hidden while the player
carries it; hanging from the right hand when the partner does), or down on the
floor with its screen turned toward whoever set it down. Sensors only reach a
patient from a monitor down within 2.5 m of them.

## Sensors and what the screen shows

Nothing is drawn while the monitor is off. With it on, a channel appears only
when its sensor is on the patient, and a number appears only once that sensor
has acquired:

- SpO2 probe: dashes for 6 s (the finger oximeter's delay), then the reading
  with the same per-attachment offset (`call/measurement/biases.js`). Pleth and
  pulse tone need a pulse (`hasPulse`: no pulseless rhythm, SBP at least 50,
  an approximation with no engine threshold).
- ECG electrodes: noise for 3 s, then a lead II trace drawn from the engine's
  `rhythm`, `hr` and `qrsWidth`, and the counted rate (`---` when it cannot be
  counted). The device never names a rhythm.
- NIBP cuff: nothing until the start key or the 5 minute interval; a 30 s
  cycle; a failed cycle shows dashes when there is no pulse.

Alarm limits and the silence rules are `monitorAlarms.js` (the 2D game's).
Silence pauses audio for 2 minutes; a cleared alarm that recurs sounds again.

## Audio

All synthesized with WebAudio on the call's own audio context (so pause
suspends it): a 90 ms sine tone per pulse whose pitch falls a half step for
each 2 percent of saturation (QRS tone at a fixed pitch when only the ECG is
on), and a three-tone rising alarm burst every 7 s. Loudness is the
`Monitor volume` setting times master volume, falling with the listener's
distance from the device.

## Not modeled yet

Defibrillation, pacing, 12-lead, capnography, clothing in the way of the
electrodes, lead placement by the player.
