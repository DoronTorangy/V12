import solid from 'vite-plugin-solid'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
// the `test` key of the config
import type {} from 'vitest/config'
// what every config of the library's repository says alike: its packages read as they are written
import { sourceLibrary } from '../../config/vite.ts'
import { assetsPackage } from '../../packages/client/plugin/assetsPackage.ts'

// The library as it is written: a change to the engine or the client shows here at once, and nothing is built. Solid's
// plugin and Tailwind's are here because the client's source is read (its components, its stylesheet): a project that
// installs the packages needs neither.
// The shared art (@v12-engine/assets) is served where the game's shared files are (/models/…),
// behind public/: a file of yours at the same path is the one served. A build copies what the game uses of it
export default defineConfig({
	plugins: [
		!process.env.VITEST && solid(),
		tailwindcss(),
		assetsPackage(),
	],
	// the packages' source on the page, on the dev server's own side and in the tests (the library's `config/vite.ts`)
	...sourceLibrary(),
	// the app made to hand out is not the page's to watch
	server: { watch: { ignored: ['**/out/**'] } },
	// the shell's own Chromium (Electron's) is the one browser the built page runs in
	build: { target: 'esnext' },
	test: { environment: 'node' }
})
