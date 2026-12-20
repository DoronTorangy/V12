// The example's dev server with nothing watched and no reload: a script's page is not taken away as other files change
// (`lite.mjs`, `liteMeasure.mjs` on a shared machine). A file changed is seen once it is started again:
//   npx vite --port 3010 --strictPort --config scripts/still.config.ts
import base from '../vite.config.ts'

export default (env: never) => {
	const config = (base as unknown as (env: never) => Record<string, unknown>)(env)
	return { ...config, server: { ...(config.server as object), hmr: false, watch: null }, cacheDir: 'node_modules/.vite-still' }
}
