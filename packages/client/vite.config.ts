import solid from 'vite-plugin-solid'
import tailwindcss from '@tailwindcss/vite'
import { isAbsolute } from 'node:path'
import { defineConfig } from 'vitest/config'
import { projectDecides, sourceLibrary, v12Test } from '../../config/vite.ts'

/**
 * The client, built to be installed: one file for each of its names, as ES modules, with what it depends on left to
 * whoever installs it (Solid, the engine, the renderer). The HUD's components are compiled here, so that a project needs no
 * Solid plugin of its own, and the stylesheet is built here (`styles.css`), so that it needs no Tailwind. Its types are
 * written next to them by `tsc` (`tsconfig.build.json`), and the dev server's plugin, which runs in Node, by
 * `tsconfig.plugin.json`. In this repository nothing needs the build: the packages are read as they are written
 */
export default defineConfig({
	// in tests, Solid's plugin is each project's own (below): the components are compiled for where they run
	// and `import.meta.env.DEV` left for the project's bundler to say (`isDev()`: `config/vite.ts`)
	plugins: [!process.env.VITEST && solid(), tailwindcss(), projectDecides()],
	// the library as it is written (`config/vite.ts`)
	...sourceLibrary(),
	build: {
		lib: {
			entry: {
				index: 'src/api/client.ts',
				app: 'src/app/index.ts',
				// what the map editor (@v12-engine/editor) needs of the client that a game does not
				internal: 'src/api/internal.ts',
				// the main entry under the name it had while two renderers stood, kept for the games that import it
				lite: 'src/api/lite.ts',
				// what a game's tests play its cinematics with (`stepCinematic`, `testStage`)
				testing: 'src/api/testing.ts',
				kit: 'src/ui/kit/index.ts',
				hud: 'src/ui/hud/index.tsx',
				// the debug tools, which the HUD fetches the first time one is drawn
				debug: 'src/ui/debug/index.tsx',
				'looks-file': 'src/client/looksFile.ts',
				// what a worker of the page's makes the ground's textures with: nothing else of the client
				ground: 'src/client/ground.ts',
				// the main entry's names that draw nothing, and the views on the renderer: what the map editor imports so
				// that it loads none of the client's page
				common: 'src/api/common.ts',
				'lite-views': 'src/api/liteViews.ts',
				'internal-common': 'src/api/internalCommon.ts',
				// what a campaign's worker plays its missions with (`serveCampaign`): nothing of the page
				'campaign-worker': 'src/app/campaignWorker.ts',
				// the stylesheet, built: Tailwind's classes as the interface uses them, the theme, the cursors
				styles: 'src/ui/tailwind.css'
			},
			formats: ['es']
		},
		rollupOptions: {
			// everything that is not the client's own
			// what it depends on stays outside; its own files (by path, or by its name for them: `#client/…`) are in
			external: (id) => !id.startsWith('.') && !id.startsWith('#client/') && !isAbsolute(id),
			// each module its own file, as it is written (`dist/client/GameClient.js`): a project's bundler then takes only
			// what it imports, and none of the rest's top-level statements comes with it
			output: { preserveModules: true, preserveModulesRoot: 'src', entryFileNames: '[name].js', assetFileNames: '[name][extname]' }
		},
		cssCodeSplit: true,
		target: 'es2022',
		minify: false,
		sourcemap: true
	},
	// in Node, and on a page (`*.dom.test.ts`): `config/vite.ts`
	test: v12Test(solid)
})
