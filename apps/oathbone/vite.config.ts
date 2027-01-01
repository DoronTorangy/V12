import solid from 'vite-plugin-solid'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
// the `test` key of the config
import type {} from 'vitest/config'
// the library as it is written, as the repository's other apps read it: a change to the engine or the client shows at once
import { sourceLibrary, v12Test } from '../../config/vite.ts'
import { assetsPackage } from '../../packages/client/plugin/assetsPackage.ts'
import { editorFiles } from '../../packages/editor/plugin/editorFiles.ts'

// The races' models are `packages/folk`'s, served behind the game's own `public/`; the nature is the shared art's. The map
// editor's Save writes maps into `src/maps`. PORT: another port, for a second server beside the first
export default defineConfig({
	plugins: [
		!process.env.VITEST && solid(),
		tailwindcss(),
		assetsPackage({ shared: ['../../packages/folk/public'], search: ['src', 'public', '../../packages/folk/src'] }),
		editorFiles({ gameFolder: () => 'src', scaffold: ['src'] })
	],
	...sourceLibrary(),
	...(process.env.PORT && { server: { port: Number(process.env.PORT), strictPort: true } }),
	// (two pages: the campaign, and the five-a-side mode until it has its place in the game's menu)
	build: { target: 'esnext', rolldownOptions: { input: ['index.html', 'centuries.html'] } },
	// (a mission's test plays minutes of it: more time than a unit test's five seconds)
	test: { ...v12Test(solid, { setupFiles: [] }), testTimeout: 60_000 }
})
