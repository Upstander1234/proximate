// Scratch config for headless screenshot runs: same as vite.config.js, but ignores folders the avatar pipeline writes
// into while it runs, so a sprite update cannot reload the page mid-test. Localhost only.
import base from './vite.config.js'
export default { ...base, server: { host: '127.0.0.1', port: 5174, strictPort: true, watch: { ignored: ['**/src/avatar/sprites/**', '**/src/avatar/kit/**', '**/tools/**', '**/public/assets/avatar*/**'] } } }
