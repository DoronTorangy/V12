import solid from 'vite-plugin-solid'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { sourceLibrary, v12Test } from '../../config/vite.ts'
// by its path, not by its name (`@v12-engine/editor/vite`, `@v12-engine/client/vite`): in this repository a config is read with nothing built, and by
// its name the plugin is the built one. A project that installs the client names it
import { editorFiles } from '../../packages/editor/plugin/editorFiles.ts'
import { assetsPackage } from '../../packages/client/plugin/assetsPackage.ts'
import { offline } from './scripts/offline.ts'

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig(({ isSsrBuild, mode }) => ({
	// `editorFiles`: the map editor reads and writes the maps of the project through the dev server
	// in tests, Solid's plugin is each project's own (below): the components are compiled for where they run
	// `offline`: a build of the page gets a service worker that keeps its files, so that it works with no network
	// `assetsPackage`: the shared art (@v12-engine/assets) served behind public/; a build copies all of it
	// `run`: the scripts the editor's Run panel may start and stop; `scaffold`: where New with code may write a stub
	plugins: [
		!process.env.VITEST && solid({ ssr: !!process.env.V12_SOLID_SSR }),
		tailwindcss(),
		assetsPackage({ copy: 'all' }),
		editorFiles({ ids: !process.env.V12_NO_IDS, run: ['dev', 'server'], scaffold: (game) => [`src/games/${game}/code`] }),
		offline()
	],
	build: {
		// the app, and the page that launches a game as a game developer does
		rollupOptions: { input: { index: at('./index.html'), launch: at('./launch.html') } },
		// the game server (`npm run server`, built with --ssr) is code alone: the models and sounds are the page's
		copyPublicDir: !isSsrBuild
	},
	// what the browser specs write as they run (their traces' pages among them, HTML: a page reload for every page of the
	// server's at each) is not the app's
	server: { watch: { ignored: ['**/test-results*/**', '**/playwright-report/**'] } },
	// the library as it is written, on the page and on the dev server's side (the map editor's plugin, `npm run map`):
	// `config/vite.ts`
	...sourceLibrary(),
	// in Node, and on a page (`*.dom.test.ts`); the games of minutes (`*.slow.test.ts`) by `--mode slow` alone: `config/vite.ts`
	test: v12Test(solid, { slow: mode === 'slow' })
}))
