# Content mill (local)

Turns the game into short videos for the people who voice them. Everything lands in `marketing_out/<slug>/` (git-ignored).
**Nothing here publishes or posts anything**; the finished `out.mp4` is yours to upload.

One episode is a JSON file in `episodes/`: a title, a format (`vertical` 720x1280 for shorts and reels, `landscape` 1280x720), the page to record
(`url`, under `PROXIMATE_URL`, default `http://localhost:5173`), and scenes. Each scene has an `id`, the words to read (`say`),
`seconds` of picture at least, and `steps` run before it (`wait` ms, `js` to run in the page, `click` text, `key`).

```
npm run dev                                          # in one terminal
node tools/marketing/mill.mjs list
node tools/marketing/mill.mjs new monitor-demo mon1   # copy an episode into marketing_out/mon1/
node tools/marketing/mill.mjs capture mon1            # records the game once, marking each scene
node tools/marketing/mill.mjs script mon1             # script.md: what to read, with a time estimate (150 wpm)
node tools/marketing/mill.mjs assemble mon1 --draft   # silent draft with captions, to check the picture
node tools/marketing/mill.mjs voice mon1              # teleprompter at http://localhost:5600: Record, read, Stop; saves voice/<scene>.webm
node tools/marketing/mill.mjs assemble mon1           # picture held or trimmed to each voiced scene, captions, audio -> out.mp4
```

Captions are drawn by the browser and overlaid (this Mac's ffmpeg has no text filters). They split each scene's words into short phrases timed by length;
edit `say` in `episode.json` and run `assemble` again to change them. Re-record one scene by recording it again in the teleprompter.

Capture notes: the default headless browser renders in software and the game runs at a few frames a second, so clips look choppy.
For smooth video point `PROXIMATE_CHROMIUM` at a browser with a GPU and set `HEADED=1`. To add an episode, copy a file in `episodes/` and change the steps; the
`window.__proximate3d` hooks (see `tools/browser/verifyMonitor3d.mjs`) can stage almost any moment of the 3D call. Education clips (question of the day, lectures) can use the same
`url` + `steps` form against the education screens.
