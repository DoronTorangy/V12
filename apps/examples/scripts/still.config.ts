// The examples' dev server with nothing watched and no reload: a script's page is not taken away as other files change
// (`lite.mjs` on a shared machine). A file changed is seen once it is started again:
//   npx vite --port 3021 --strictPort --config scripts/still.config.ts
import base from '../vite.config.ts'

export default { ...base, server: { ...base.server, hmr: false, watch: null }, cacheDir: 'node_modules/.vite-still' }
