#!/bin/sh
# Rebuild every redrawn stand-in from its saved model drawing. Run from tools/avatar. To redraw a picture as well,
# drop its --edit and add the seed and note given in the comment above it.
set -e
O=../../src/assets/avatar-src/outfits
u() { HF_HUB_OFFLINE=1 .venv/bin/python layerq/unhair.py "$@"; }
# seed 1
u $O/hivis_jacket.jpg --what hair --edit layerq/unhaired/work/hivis_jacket.edit.png
# --seed 2 --note "Keep the big fur-trimmed hood resting on her shoulders, behind her neck."
u $O/winter_parka.jpg --what hair,scarf --edit layerq/unhaired/work/winter_parka.edit.png
# seed 1
u $O/r2_corpsman.jpg --what belt --box "175,598,482,735" --edit layerq/unhaired/work/r2_corpsman.edit.png
# seed 1
u $O/lifeguard_jacket.jpg --what shorts --labels "" --box "0,560,687,840" --changed --edit layerq/unhaired/work/lifeguard_jacket.edit.png
# seed 1; the watch is filled from the art around it, not taken from the drawing
u $O/sportyskirt.jpg --what hair,jewelry --labels hair --box "195,185,300,300" --changed --below 190 \
  --paint "311,509,327,507,333,503,345,508,346,522,337,528,326,523,311,521" --edit layerq/unhaired/work/sportyskirt.edit.png
# seed 2 --note "Remove the white scrunchie on the wrist. The bare wrist below the green jacket cuff is evenly lit pale skin with no shadow."
u $O/flightsuit.jpg --what jewelry --labels "" --box "119,520,157,520,157,541,119,541" --edit layerq/unhaired/work/flightsuit.edit.png
