// What `dev.mjs` and `package.mjs` share: Electron itself, fetched the first time it is asked for and not by the
// install (its package has no install step: some 100 to 260 MB, which a project's other work does not pay for), and the
// presentation addon compiled on macOS.
import { execFileSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The project's folder */
export const project = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(join(project, 'package.json'))

/** Electron's executable, fetched where it is not there yet (into Electron's cache, then its package's folder) */
export const electronBinary = () => require('electron')

/** Electron's own folder of the app (`Electron.app` on macOS, the folder of `electron.exe` or `electron` elsewhere), fetched as above */
export function electronDist() {
	electronBinary()
	return join(dirname(require.resolve('electron/package.json')), 'dist')
}

/** Electron's version, which a packaged app says it was made with */
export const electronVersion = () => require('electron/package.json').version

/**
 * `presentation.m` compiled into `electron/presentation.node`, on macOS where it is not there or is older than its
 * source. Nothing elsewhere, which has no such options. Without Xcode's command line tools (`xcode-select --install`)
 * it says so and the shell runs without it, the Dock and the menu bar auto-hiding at the edges
 */
export function buildNative() {
	if (process.platform !== 'darwin') return false
	const source = join(project, 'electron/presentation.m')
	const built = join(project, 'electron/presentation.node')
	if (existsSync(built) && statSync(built).mtimeMs >= statSync(source).mtimeMs) return true
	try {
		execFileSync(
			'clang',
			[
				'-bundle',
				'-undefined',
				'dynamic_lookup',
				'-fobjc-arc',
				'-O2',
				'-mmacosx-version-min=12.0',
				'-arch',
				process.arch === 'arm64' ? 'arm64' : 'x86_64',
				'-framework',
				'AppKit',
				source,
				'-o',
				built
			],
			{ stdio: 'inherit' }
		)
		return true
	} catch (error) {
		console.warn(
			`The presentation addon was not compiled (${error.message}): the Dock and the menu bar will auto-hide in full screen. xcode-select --install gives clang`
		)
		return false
	}
}
