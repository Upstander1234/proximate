# Music

Purpose: background music (off unless the player turns it on in Settings) and music that comes
from things in the world: shop and cafe speakers, car radios, a radio or TV in a home.
Code: `src/sim3d/audio/music.js`. Files: `public/music/`, listed in `public/music/manifest.json`.

## Rules

- CC0 only (owner, 2026-12-21). Not CC BY, not "royalty free", not a site's own license
  (for example Pixabay's), not public domain by assumption. The page that states the license
  is recorded for every track.
- No brand names or logos in titles or file names.
- CC0 tracks are still credited on the credits screen (`src/credits.js`, "Music").
- Keep files small: MP3 or Ogg at about 128 to 160 kbps; under 25 MiB each (Cloudflare Pages).
- `use` in the manifest: `radio` (radios, car radios, TVs), `store` (shop and cafe speakers),
  `background` (the optional score). A track can have several.

## In the game

Holizna (released as HoliznaCC0) publishes whole albums under CC0 1.0 Universal on the Free
Music Archive; 28 tracks from Winter Lofi, Power Pop, Spring at last and Only In The Milky Way Part 1 are in `public/music/` (owner downloaded them 2026-12-28, each track page checked for CC0 the same day, re-encoded to 128 kbps). Each album page reads "The songs in this album are licensed under: CC0 1.0
Universal" (checked 2026-12-21). Free Music Archive asks for a sign-in to download, so the owner downloads them.

| Album | Page | Fits |
|---|---|---|
| Winter Lofi (5 tracks: 2 Hour Delay, Winter Blues, First Snow, Snow Drift, Fire Place) | https://freemusicarchive.org/music/holiznacc0/winter-lofi | store (cafes), background |
| Power Pop (14 tracks, e.g. Funky Pop, Happy Dance, Day Dreams, Back In The 80s) | https://freemusicarchive.org/music/holiznacc0/power-pop | radio, store |
| Spring at last (LOFI TAPE) | https://freemusicarchive.org/music/holiznacc0/spring-at-last-lofi-tape | store, background |
| Only In The Milky Way Part 1 and 2 | https://freemusicarchive.org/music/holiznacc0/only-in-the-milky-way-part-1 | background |

Before adding a track: open its own track page and check that it also says CC0 (the album
page says to check individual tracks), then add a manifest entry with that page as `source`.

Not used: OpenGameArt pages (could not be read from here to confirm each license), and
Wikimedia Commons recordings that are "released into the public domain" without a CC0 tag.

## Credits

CC0 needs no credit, but the owner wants every music source credited anyway (2026-12-28). Add each new
source to the "Music" section of `src/credits.js` when its tracks ship.

## Manifest entry

```json
{ "file": "holizna_funky_pop.mp3", "title": "Funky Pop", "artist": "Holizna", "license": "CC0 1.0",
  "source": "https://freemusicarchive.org/music/holiznacc0/power-pop/funky-pop/", "use": ["radio", "store"] }
```
