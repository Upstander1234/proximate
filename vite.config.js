import process from "node:process"
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { compressModels } from './tools/compressModels.mjs'

const coiHeaders = process.env.PROXIMATE_COI === "1"
  ? { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "credentialless" }
  : {}

export default defineConfig({
  plugins: [react(), tailwindcss(), compressModels()],
  // itch.io serves an uploaded HTML5 build from a hashed CDN subpath (e.g.
  // https://html-classic.itch.zone/html/<id>/index.html), not from a domain
  // root — a root-relative asset URL like "/assets/index.js" resolves
  // against the CDN's own root and 404s. "./" makes every emitted reference
  // relative to index.html's own location instead, which works both there
  // and at a normal domain root. Also required in src/assets.js's own BASE
  // constant (public/assets/... paths), which Vite's `base` does not touch
  // since those are runtime string concatenations, not resolved imports.
  base: "./",
  // Co-op (F22) needs a second machine on the LAN to load this page at all,
  // not just reach the coop relay. Vite's dev server binds to localhost only
  // by default, which silently made that impossible regardless of whether
  // server/coopServer.mjs was reachable — `host: true` binds 0.0.0.0 (same
  // as `vite --host`) and makes Vite print the LAN URL to share.
  // PROXIMATE_COI=1 serves the page cross-origin isolated, which lets the
  // Kokoro voice (src/dialogue/neuralTts.js) run multithreaded WASM: measured
  // 2026-12-14 on an M4 Pro, generation went from 1.5x to 0.73x real time.
  // Opt-in because COOP same-origin breaks Firebase signInWithPopup
  // (src/education/auth.js). See CLAUDE.md "Voice lines".
  server: { host: true, headers: coiHeaders },
  preview: { host: true, headers: coiHeaders },
  build: {
    rolldownOptions: {
      output: {
        // Keep every Babylon module in one vendor chunk. Automatic splitting
        // put a few Babylon modules (RawCubeTexture and friends) into the
        // lazily loaded 3D chunks while the @babylonjs/core barrel still
        // re-exported them. That made the barrel chunk and the 3D chunks import
        // each other, so the 3D chunk evaluated before the barrel had set
        // CubeTexture and `class RawCubeTexture extends CubeTexture` crashed
        // with "Class extends value undefined is not a constructor or null".
        //
        // includeDependenciesRecursively stays false. Left on (the default),
        // the group also captured Vite's __vitePreload helper, which the entry
        // imports for its lazy React routes. That made index.js statically
        // import the whole 8 MB babylon chunk, so every page load parsed and
        // allocated all of Babylon at startup (iOS Safari killed the tab).
        // Every Babylon module still goes in the group through `test`, and
        // verifyChunkCycles checks that no cycle comes back without its other
        // dependencies.
        codeSplitting: {
          groups: [
            {
              name: "babylon",
              test: /node_modules[\\/]@babylonjs[\\/]/,
              includeDependenciesRecursively: false,
            },
          ],
        },
      },
    },
  },
})