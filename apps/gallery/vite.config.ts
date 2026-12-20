import solid from 'vite-plugin-solid'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
// the `test` key of the config
import type {} from 'vitest/config'
// what every config of the library's repository says alike: its packages read as they are written
import { sourceLibrary } from '../../config/vite.ts'
// the editor's plugin as it is written, not as it is built (`@v12-engine/editor/vite`): nothing of the library is built here
import { editorFiles } from '../../packages/editor/plugin/editorFiles.ts'
import { assetsPackage } from '../../packages/client/plugin/assetsPackage.ts'

// The library as it is written: a change to the engine or the client shows here at once, and nothing is built. Solid's
// plugin and Tailwind's are here because the client's source is read (its components, its stylesheet): a project that
// installs the packages needs neither.
// The shared art (@v12-engine/assets) is served where the game's shared files are (/models/…),
// behind public/: a file of yours at the same path is the one served. A build copies what the game uses of it
// The map editor keeps the game's maps in the project through the dev server: Save writes them into `src/maps`. Only
// in `npm run dev`; a built page keeps maps in the browser
export default defineConfig({
	plugins: [
		!process.env.VITEST && solid(),
		tailwindcss(),
		// every file of it in a build: the gallery names its models from the package's manifest, not one by one in code
		assetsPackage({ copy: 'all' }),
		editorFiles({
			gameFolder: () => 'src',
			// where New with code in the editor may write a stub (never over a file)
			scaffold: ['src'],
			// the scripts the editor's Run panel may start and stop while developing, and no others
			run: [
				'server',
			]
		})
	],
	// the packages' source on the page, on the dev server's own side and in the tests (the library's `config/vite.ts`)
	...sourceLibrary(),
	test: { environment: 'node' }
})
