// @if editor|assets|desktop
import { defineConfig } from 'vite'
// @if assets
import { assetsPackage } from '@v12-engine/client/vite'
// @end
// @if editor
import { editorFiles } from '@v12-engine/editor/vite'
// @end

export default defineConfig({
	// @if desktop
	// the app made to hand out is not the page's to watch
	server: { watch: { ignored: ['**/out/**'] } },
	// the shell's own Chromium (Electron's) is the one browser the built page runs in
	build: { target: 'esnext' },
	// @end
	// @if editor|assets
	plugins: [
		// @if assets
		// the shared art (@v12-engine/assets) served where the game's shared files are (/models/…), behind public/: a file
		// of yours at the same path is the one served. A build copies what the game uses of it. `assetsPackage({ groups:
		// ['forest'] })` takes some of its groups, `copy: 'all'` copies every file of them
		assetsPackage(),
		// @end
		// @if editor
		// the map editor keeps the game's maps in the project through the dev server: Save writes them into `src/maps`.
		// Only in `npm run dev`; a built page keeps maps in the browser
		editorFiles({
			gameFolder: () => 'src',
			// where New with code in the editor may write a stub (never over a file)
			scaffold: ['src'],
			// the scripts the editor's Run panel may start and stop while developing, and no others
			run: [
				// @if server
				'server',
				// @end
				// @if desktop
				// (`app` starts the dev server itself, which the editor is open on: this one uses that one)
				'app:editor',
				// @end
			]
		}),
		// @end
	]
	// @end
})
// @end
