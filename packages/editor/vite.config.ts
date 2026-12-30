import solid from 'vite-plugin-solid'
import tailwindcss from '@tailwindcss/vite'
import { isAbsolute } from 'node:path'
import { defineConfig } from 'vitest/config'
import { projectDecides, sourceLibrary, v12Test } from '../../config/vite.ts'

/**
 * The map editor, built to be installed: its entry as ES modules, with what it depends on left to whoever installs it
 * (the client, the engine, the renderer, Solid). Its components are compiled here, so that a project needs no Solid plugin
 * of its own. Its types are written next to them by `tsc` (`tsconfig.build.json`), and the dev server's plugin, which
 * runs in Node, by `tsconfig.plugin.json`. In this repository nothing needs the build: the packages are read as they
 * are written
 */
export default defineConfig({
	// in tests, Solid's plugin is each project's own (below): the components are compiled for where they run
	// and `import.meta.hot` left for the project's dev server to give (what it says of the project's files and scripts,
	// `projectEvents.ts`): `config/vite.ts`
	plugins: [!process.env.VITEST && solid(), tailwindcss(), projectDecides()],
	// the library as it is written (`config/vite.ts`)
	...sourceLibrary(),
	build: {
		lib: {
			entry: {
				index: 'src/index.ts',
				// the editor as an app's scene alone, and its stage on the renderer of our own, fetched as it opens
				scene: 'src/scene.ts',
				lite: 'src/lite/index.ts',
				// the map command, for a project's `v12 map` (node: no page)
				'map-command': 'src/cli/mapCommand.ts',
				// the film command, for a project's `v12 film` (node: it opens a browser of its own)
				'film-command': 'src/cli/filmCommand.ts',
				// what a browser test reaches of the editor on its page (types only)
				testing: 'src/testing.ts'
			},
			formats: ['es']
		},
		rollupOptions: {
			// everything that is not the editor's own: the client, the engine, the renderer, Solid, the dock
			// what it depends on stays outside; its own files (by path, or by its name for them: `#editor/…`) are in
			external: (id) => !id.startsWith('.') && !id.startsWith('#editor/') && !isAbsolute(id),
			// the dock's styles, by the name they are given under (`@v12-engine/editor/styles.css`)
			output: { assetFileNames: (asset) => (asset.names?.some((name) => name.endsWith('.css')) ? 'styles.css' : '[name][extname]') }
		},
		// one stylesheet, the dock's: a page with the editor adds it after the client's
		cssCodeSplit: false,
		target: 'es2022',
		minify: false,
		sourcemap: true
	},
	// in Node, and on a page (`*.dom.test.ts`): `config/vite.ts`
	test: v12Test(solid, { setupFiles: ['../client/tests/setup.ts'] })
})
