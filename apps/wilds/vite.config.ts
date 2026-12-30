import solid from 'vite-plugin-solid'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
// the `test` key of the config
import type {} from 'vitest/config'
// the library as it is written, as the repository's other apps read it: a change to the engine or the client shows at once
import { sourceLibrary } from '../../config/vite.ts'
import { editorFiles } from '../../packages/editor/plugin/editorFiles.ts'
import { assetsPackage } from '../../packages/client/plugin/assetsPackage.ts'

// The preview of V12's own models: the nature is the shared art's `wilds` (@v12-engine/assets), served at /models/wilds; the
// folk are packages/folk's, at /models/folk. The map editor's Save writes maps into src/maps
export default defineConfig({
	plugins: [
		!process.env.VITEST && solid(),
		tailwindcss(),
		assetsPackage({ shared: ['../../packages/folk/public'], search: ['src', 'public', '../../packages/folk/src'] }),
		editorFiles({ gameFolder: () => 'src', scaffold: ['src'] })
	],
	...sourceLibrary(),
	test: { environment: 'node' }
})
