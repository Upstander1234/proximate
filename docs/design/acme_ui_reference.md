# Medical UI reference: Arma 3 ACM-E (Advanced Combat Medicine-Extended)

The operator's stated target for Proximate's treatment UI and procedure
minigames. Source: the operator's Arma 3 session recordings on the `Arma`
drive (`/Volumes/Arma/study/v4eJBqz0c-s.mp4`, `fztLqYIlIRk.mp4`) and
`~/Movies/2026-11-23 16-59-03.mov` (kit packing only). Key frames are in
`docs/design/acme_frames/` (gitignored: third-party screenshots, reference
only). Borrow the interaction patterns and layout; draw our own art, use our
own names, never copy their assets.

Timestamps below are `video @ seconds`.

## 1. The Medical Menu (one panel, three columns over two rows)

Frames: `medical_menu_limb.jpg` (v4e @750), `medical_menu_airway_breathing.jpg`
(fzt @4980), `medical_menu_overview_etco2.jpg` (fzt @5790),
`medical_menu_airway_tooltip.jpg` (v4e @1920).

A single semi-transparent dark panel with a thin orange title bar
("Medical Menu"), centered over the world so the casualty stays visible
behind it.

Top row, three columns:

1. **EXAMINE & TREATMENT** (left)
   - A row of category icons. Hovering one shows its name: Examine,
     Bandage / Fractures, Medication, Airway / Breathing,
     Circulation / IV, and a toggle-target (self or patient) at the end.
     The active category is highlighted.
   - Under it, the action list for the selected category and the selected
     body part. Each row has a small item icon and a label: "Apply Direct
     Pressure", "Wrap Bruises", "Insert EZ-IO", "Establish IV",
     "Narc Box: Draw + Administer", "Use Suction Bag", "Insert NPA",
     "Remove i-gel", "Use BVM", "Attach EMMA to My E...".
   - Collapsible sub-headers inside a category: `[-] Airway`,
     `[-] Breathing`, `[+] Chest`.
   - Hovering an item action shows a supply tooltip: "0 in your
     inventory / 0 in patient's inventory / 1 in AFAK" (where the item
     will come from).
2. **Patient name** (center): an anatomical full-body silhouette, front
   view, with faint "R" and "L" labels. Body parts are tinted by state:
   blue/purple for injured parts, green marks on treated sites, a highlight
   on the selected part. Clicking a part selects it. A strip under the
   figure shows the selected item/part ("None").
3. **OVERVIEW** (right): a color-coded status summary, then the selected
   part's findings.
   - Global lines: "No external bleeding" (grey), "Lost some blood"
     (yellow), "Lost a large amount of blood" (red), "In severe pain"
     (orange), "Is O" (grey).
   - Per part: the part name, then wounds as `[severity] count x type`
     ("[8] 1x Large Avulsion", "[3] 2x Small Cut", "2x Minor Bruise"),
     and wound state ("Junctional Wound (Wrapped)").
   - Interventions in colored text: "Chest Seal Applied" (green),
     "Thoracostomy Incision (Sealed Chest Tube)" (cyan), "FAST1 IO",
     "CPR in Progress (Pvt. J. Stimpson)", "AED [HR 108 SpO2 -- BP -/-]",
     "i-gel", "Sinus rhythm" (blue).

Bottom row, two columns:

- **ACTIVITY LOG**: timestamped lines of who did what: "9:08 HR Exo
  established IV, Right Leg (Lower)", "9:08 Pressure infuser applied to
  the selected bag", "12:36 Shock delivered", "12:36 Pvt. Exo started
  BVM rescue breaths".
- **QUICK VIEW**: timestamped examination findings only: "12:36 Lt. T.
  inspected chest: No chest movement, chest rises uneven",
  "Thoracostomy Sweep: Lung is inflating normally",
  "Thoracostomy Drain: No blood drained".

Navigation between the full-screen sub-screens is a pager at the bottom
center: `< Body Map | Narc Box >`, `< Transfuse | Body Map >`.

## 2. HUD devices

Frame: `medical_menu_overview_etco2.jpg`. A monitoring device can be pinned
to the side of the screen as a small rendered device (an EMMA capnometer
showing ETCO2 30 and RR 10 with a mini waveform) that stays up while the
menu is closed. Proximate equivalent: a pinnable mini monitor tile.

## 3. Minigames: full-screen body view plus a tool palette

Shared layout: the world dims, a large anatomical figure (or one zoomed
limb) sits in the center, a vertical **tool palette** on the right shows
each tool as a dark tile with a picture and a count ("BAND x2", "PAD",
"14g x9", "16g x10", "18g x10", "20g x10"), and on the left/bottom are
**Flip (Front/Back)** and a red **Done**. Every action is direct
manipulation: drag the tool from the palette onto the body.

### 3a. ECG electrodes (v4e @660, `minigame_ecg_electrodes.jpg`)
Full body, front. Palette: electrode stickers "x42" and a marker pen "x12".
Drag each electrode onto the chest; it stays where dropped (placement is
the skill). Flip and Done.

### 3b. Peripheral IV (v4e @705-725, `minigame_iv_tourniquet.jpg`,
`minigame_iv_catheter.jpg`)
One limb, zoomed, in front of the dimmed casualty.
1. Drag the BAND (tourniquet) onto the limb: it appears as a ring around
   the limb that you drag up or down to position it, then it seats as a
   band.
2. Drag the PAD (alcohol prep) and wipe the site.
3. Choose a catheter gauge from the palette (14g orange, 16g grey, 18g
   green, 20g pink, each with a count) and drag it into the vein below
   the band; the catheter stays in place in the picture.
Then Done.

### 3c. Syringe draw and push (v4e @638-645, `minigame_syringe_draw.jpg`,
`minigame_syringe_push.jpg`)
Draw screen: left list of syringe sizes (1, 3, 5, 10 mL) and flushes
(Saline Flush 10 mL); right list of vials with their concentration and
remaining contents ("Ketamine Vial (500mg/10ml) 9.48 mL", "Fentanyl",
"Midazolam (5mg/5ml)", "TXA Vial (1g/10ml)", "Epinephrine 1:10,000").
A large syringe in the center: "Click to grab the plunger", pull it to
the volume, then Draw; "Select Syringe Tag" labels it; Save keeps it
for later.
Push screen: a small body at the top with the route toggle **IV/IO | IM**,
"Edit Syringe Tag", the syringe in the center, "Seconds to Push over:
[30]", and a green confirm button "Push 0.49 mL Ketamine". The push time
matters: "Confirm administration. If no push time is entered, 3 seconds is
used."

### 3d. IV set builder / Transfuse (v4e @1200, @2955,
`iv_set_builder.jpg`, `iv_set_builder_bags.jpg`)
Left: the selected line ("Right Arm - IV (Middle)") with "Stop IV
Transfusion" and the hanging bag ("Plasma IV (500ml)"), plus line actions:
Move, Pull Bag, Discard Y Tubing, Infuse, Hang Bag, Pressure Infuse.
Center: body figure with the line site marked. Right: "Loose Bags |
Prepared IV sets" listing bags with icons (Plasma IV 500 mL, Blood Bag O-
500 mL, FBTK 500 mL, Hypertonic Saline 3% 250 mL, Saline 100 mL), and
build steps "Spike Bag", "Prep Infusion", "Use Infusion": "Build one with
Spike Y tubing, select Flush Saline, then Build Y Tubing."

## 4. Kit contents (inventory)

Frame: `kit_contents_ifak.png` (~/Movies recording @1680). Containers
(IFAK, Corpsman Aid Bag) open to a "KIT CONTENTS" list: icon, name, count
("Chest Seal 6x", "Combat Gauze 2x", "Elastic Wrap 10x", "NAR SPEAR 2x",
"NPA 1x", "Tourniquet (CAT) 4x", "Saline IV (100mL) 5x", "Syringe (10ml)
5x"), with a capacity bar. Proximate equivalent: the bag contents feeding
the per-action supply counts in the Medical Menu tooltips.

## Mapping onto Proximate

| ACM-E | Proximate today | Gap |
|---|---|---|
| Medical Menu, 3 columns + log/quick view | `App.jsx` scene: block `BodyMap` + Actions tabs + Narrative | build `MedicalMenu` panel: category icon bar, anatomical silhouette, Overview, Activity Log, Quick View |
| Category icons | tabs assess/airway/meds/iv/procedures/general | same categories, icon bar |
| Body part tint | region highlight only | tint from wounds/pain/interventions per region |
| Supply tooltip | none | counts from `g.bags` contents |
| ECG electrode drag | `DeviceMinigame` leads (dropdown) | drag-and-drop on a torso figure |
| IV band/pad/gauge | `AccessMinigame` (site, direction) | band ring, prep pad, gauge palette; gauge sets real line flow |
| Syringe plunger + push time | `DrawUpMinigame`, `GiveMedMinigame` | plunger drag, push-over-seconds feeding the PK bolus rate |
| IV set builder | `HangMinigame` | bag list, spike/prime/hang, pressure infuser |
| Pinned device | `PulseOxScreen` | pinnable mini monitor |
