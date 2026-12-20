// `npm run package`: the app to hand out, by Electron's own "manual packaging" (its Application Packaging guide), which
// adds no package to the project: the page built (`vite build`), then Electron's own app copied with the main process and
// the built page under `resources/app`, named and given its version and icon. Into `out/`: on macOS `out/<name>.app`,
// signed ad hoc so that it opens on this Mac (a zip of it beside, for the updater's feed, with `--zip`); on Windows and
// Linux a folder `out/<name>-<system>-<processor>` with the app's executable in it. It is made for the system it runs on.
// Signing for other Macs (Apple's notarization), Windows' certificate and installers are Electron Forge's
// (`docs/scenes/desktop.md`, Before the app is handed out).
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { IDENTIFIER, NAME } from './config.mjs'
import { buildNative, electronDist, electronVersion, project } from './tools.mjs'

/** The main process's files: what the app runs, and none of what makes it (this file, the addon's source, the dev server's) */
const RUNS = ['main.mjs', 'app.mjs', 'config.mjs', 'files.mjs', 'serve.mjs', 'updates.mjs', 'preload.cjs', 'presentation.node', 'icons/icon.png']

const manifest = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'))
const version = manifest.version ?? '0.0.0'
const zip = process.argv.includes('--zip')

buildNative()
const dist = electronDist()
const { build } = await import('vite')
await build({ root: project, logLevel: 'warn' })
if (!existsSync(join(project, 'dist/index.html'))) throw new Error('The page was not built: no dist/index.html')

const out = join(project, 'out')
mkdirSync(out, { recursive: true })
let made
if (process.platform === 'darwin') {
	made = join(out, `${NAME}.app`)
	rmSync(made, { recursive: true, force: true })
	// (`cp -R` keeps the bundle's links and modes, which a copy by Node may not)
	execFileSync('cp', ['-R', join(dist, 'Electron.app'), made])
	const resources = join(made, 'Contents/Resources')
	putApp(resources)
	cpSync(join(project, 'electron/icons/icon.icns'), join(resources, 'electron.icns'))
	const plist = join(made, 'Contents/Info.plist')
	for (const [key, value] of [
		['CFBundleDisplayName', NAME],
		['CFBundleName', NAME],
		['CFBundleIdentifier', IDENTIFIER],
		['CFBundleShortVersionString', version],
		['CFBundleVersion', version]
	])
		execFileSync('plutil', ['-replace', key, '-string', value, plist])
	// ad hoc: this Mac opens it; another refuses it until it is signed with a certificate and notarized
	execFileSync('codesign', ['--force', '--deep', '--sign', '-', made], { stdio: 'inherit' })
	if (zip) execFileSync('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', made, join(out, `${NAME}-${version}-darwin-${process.arch}.zip`)])
} else {
	made = join(out, `${NAME}-${process.platform}-${process.arch}`)
	rmSync(made, { recursive: true, force: true })
	cpSync(dist, made, { recursive: true, verbatimSymlinks: true })
	putApp(join(made, 'resources'))
	const executable = process.platform === 'win32' ? 'electron.exe' : 'electron'
	renameSync(join(made, executable), join(made, process.platform === 'win32' ? `${NAME}.exe` : NAME))
}
console.log(`${made} (Electron ${electronVersion()}, version ${version})`)

/** The app's own files under Electron's resources, in the place of its default app */
function putApp(resources) {
	rmSync(join(resources, 'default_app.asar'), { force: true })
	const inside = join(resources, 'app')
	rmSync(inside, { recursive: true, force: true })
	for (const file of RUNS) {
		const from = join(project, 'electron', file)
		// (the addon is there on macOS only)
		if (existsSync(from)) cpSync(from, join(inside, 'electron', file))
	}
	cpSync(join(project, 'dist'), join(inside, 'dist'), { recursive: true })
	writeFileSync(
		join(inside, 'package.json'),
		`${JSON.stringify({ name: manifest.name, productName: NAME, version, type: 'module', main: 'electron/main.mjs' }, null, '\t')}\n`
	)
}
