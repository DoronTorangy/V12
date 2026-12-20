/**
 * The test that the library can be installed (`npm run install-test`): its packages are built and packed as they
 * would be published, and a project is made outside this repository as `npm create @v12-engine` makes one
 * (`packages/create`), installing them, with nothing of the repository within reach. There:
 *
 * - the project's own scripts: its test of the rules (`npm test`), the type checker against the packages' own types
 *   (`npm run typecheck`), its page built (`npm run build`), its server joined by a player (`npm run server`)
 * - what each built page loads at start (`eager.mjs`): never the map editor, which loads as an editor opens, and how
 *   many bytes of JavaScript, said, and held to the project's budget (`MAIN_KB`, an `EXTRA`'s `maxKB`); a project made without the editor has none of its
 *   packages installed and no chunk of its code
 * - a dev server with its Vite config has the editor's plugin, a project for the editor to keep maps in
 * - on that dev server the page is one being developed, as the project's Vite says (`dev-check.mjs`: the installed
 *   client reads `import.meta.env.DEV`, given true; the editor `import.meta.hot`), and on the built page it is not
 * - beside it (`checks/`), in Node as it is: the engine, a server and a player who joins it, games in worker threads,
 *   the client read with no page
 * - the campaign of the `campaign` starter (`packages/create/starters/campaign`), copied as it is written,
 *   type-checked and built with it into a page with no plugin (`/campaign.html`); the project's game by esbuild too, a
 *   bundler that knows nothing of Vite
 *
 * and the client is installed with one copy of what it shares with its project (Babylon, Solid, the engine).
 *
 * Then a project of each other starter and of the options that change code (create N8), made the same way, each
 * installed, its test run where it has one, type-checked, built, its server joined where it has one (a room of a
 * server of rooms), and its desktop app packaged and started where it has one (`desktop.mjs`): `EXTRA` says which.
 *
 * `--projects main,empty,…` makes only those (`main` is the one above; all when not said), for CI to run them side
 * by side. `--keep` leaves the projects where they were made, and says how to look at a game in a browser.
 * `--browser` opens each built page in Chromium (Playwright's, `npx playwright install chromium` once): each game
 * draws, each editor opens, and no file it asks for is missing; and the main project's game on its dev server, which
 * has the debug panel's button its built page has not. To be run before a release.
 *
 * `--write apps/test-game` (or `apps/gallery`, `apps/desktop`, with their own files kept) does none of that: it makes the repository's test game again from the create package
 * (`testGame.mjs`: the empty starter, every layer, the library read as it is written; `--starter <name>` another), what
 * the create package's tests check it against
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const written = process.argv.indexOf('--write')
if (written >= 0) {
	const { variantOf, writeTestGame } = await import('./testGame.mjs')
	const starterFlag = process.argv.indexOf('--starter')
	const folder = join(root, process.argv[written + 1] ?? 'apps/test-game')
	// the folder's own starter (the desktop app's is the campaign) unless another is asked for
	const starter = starterFlag >= 0 ? process.argv[starterFlag + 1] : variantOf(folder).options.starter

	const files = await writeTestGame(folder, { ...variantOf(folder).options, starter })
	console.log(`${folder}: made again from the ${starter} starter, ${files.length} files. Then npm install, for the lock file`)
	process.exit(0)
}
const checks = fileURLToPath(new URL('./checks', import.meta.url))
const { createProject } = await import('../../packages/create/index.mjs')
const { describeEager, eagerJs, noEditorInstalled, oneCopy } = await import('./eager.mjs')
const keep = process.argv.includes('--keep')
const browser = process.argv.includes('--browser')

/**
 * The budgets of what a page loads at start (RV75, `eagerJs`'s `maxKB`), KB of JavaScript: the main project's page,
 * and its page built with no plugin (the campaign's, and the game's beside it). Each is what it loaded on 2026-10-23,
 * the client installed a file to a module (CL1), with a little room (1521; 4820 and 1538 KB); a page past one fails:
 * load it as it is needed, or raise the budget where it is meant to grow. The campaign's page, which plays the game
 * at start, was 5023 KB on 2026-10-28 with the campaign plan's B7 to B10 (the cinematics' director, the HUD's
 * timers, the races' looks, packs of content and achievements, their schema loaded only with packs): 5200 (5161 on 2026-11-01, Babylon's plugin for Havok fetched with Havok, E2E plan B25).
 * It was 5203 KB on 2026-11-02, 42 KB more in 20 client commits, each a few KB (measured by building the client at each): the photo mode
 * and the quality probe (MF2, MF4), the debug views (EDF8), the shadows' ease and the casters kept out of unseen cascades (PF1, PF2, PF3),
 * the minimap's changed rows (PF10), the pictures of the distance from 17 views (PF4), the frame budget (PF6) and the in-place copies
 * (PF9): what every game's frame draws, so at start. The debug tools' navmesh, triangles and detail levels are fetched as their switch
 * first goes on (-5 KB, E2E plan B34): 5198, budget 5250 (B34). 5254 KB on 2026-11-03 with the ability primitives AB10 and
 * AB11 (the shapes of what an effect covers, a missile's behaviours, a zone's comers and goers): the simulation's own
 * effects, which every game runs at start, so not to be fetched later: budget 5300. 5542 KB on 2026-11-14: its three maps
 * 28 KB more (grass painted on them), the rest the engine's and the client's since (grass and bushes GR1-24, the items'
 * tree and shop window, the HUD's skins, merged parts and baked crowds), what every game's frame draws: budget 5600. Its
 * maps are inlined (476 KB): loading them as a mission opens wants the campaign's loading screen, which reads the map's
 * picture, to wait for a fetch. The main page's map (the melee starter's Bay) loads as a game opens: 1844 -> 1279 KB.
 * On 2026-11-22, Babylon.js gone (the client on the renderer of our own alone): the main page 1275 KB, budget 1320; the
 * page with no plugin 1386 KB (the campaign's; the game's beside it 1284), Babylon's modules and Havok's having been in
 * it at start: budget 1450
 */
const MAIN_KB = 1320
const CHECKS_KB = 1450

/**
 * The projects made besides the main one: a starter, and the options it is made with, as `npm create @v12-engine`
 * makes it; `room` is what its server's player joins (a room of a server of rooms); `maxKB` the budget of its page
 * (RV75: what it loaded on 2026-10-23, the client installed a file to a module (CL1), with a little room)
 */
const EXTRA = {
	// (707 KB; 817 on 2026-10-29 with the campaign plan's LO1, the client's words a table of its own and the languages';
	// 915 on 2026-11-22, the first run of the empty projects on the lite-migration branch, 912 of it without the `?lite`
	// switch of the starters: the engine's and the client's since, which the branch did not change: budget 950; 905 with
	// Babylon gone, the same day, which the page fetched only as a game opened: budget 930)
	empty: { starter: 'empty', maxKB: 930 },
	// (684 KB; 876 on 2026-11-22, as the empty one's: budget 910; 869 with Babylon gone: 900)
	'empty-bare': { starter: 'empty', editor: false, server: 'none', tests: false, maxKB: 900 },
	// (melee is the main project: its page and its server are the ones made there)
	// its start screen's Play is Free play: the campaign's own menu is beside it, its look fetched as that menu opens
	// (bug 27: 5080 -> 1369 KB; LD1's scene transition and CN4's fight reader took it to 1502 on integration, the budget kept at 1500 by the Quality class a chunk of its own, `qualityClass`, fetched with the game: 1498; 1501 on 2026-11-01, 1465 with the kit's menu fetched as the first one opens, E2E plan B25; 1503 on 2026-11-03 with the ability primitives, 1409 with the engine built a file a module, B40; 1617 on 2026-11-22, the first run of the extra projects on the
	// lite-migration branch, 1613 of it without the `?lite` switches of the starter: its maps and the engine's since: 1700;
	// 1607 with Babylon gone: 1650)
	campaign: { starter: 'campaign', play: 'Free play', maxKB: 1650 },
	// (1521 KB)
	'melee-rooms': { starter: 'melee', server: 'rooms', ratings: true, room: 'practice', maxKB: 1650 },
	// a game with a generator of maps: its rooms server has a kind of a random map (707 KB)
	'empty-rooms': { starter: 'empty', server: 'rooms', room: 'practice', maxKB: 950 },
	// a project that writes Solid components of its own, and so names Solid and its Vite plugin itself: one copy still,
	// the client's (editor package plan S1) (707 KB)
	'empty-solid': { starter: 'empty', dependencies: { 'solid-js': '^1.9.0', 'vite-plugin-solid': '^2.11.14' }, maxKB: 950 },
	// a desktop app (`--desktop`, Electron's shell): packaged, and started where there is a screen (`desktop.mjs`)
	'empty-desktop': { starter: 'empty', server: 'none', desktop: true, maxKB: 950 }
}
// the names of the projects, as JSON, for CI to make a job of each (`ci.yml`): the list is this file's alone
if (process.argv.includes('--list')) {
	console.log(JSON.stringify(['main', ...Object.keys(EXTRA)]))
	process.exit(0)
}
const flag = process.argv.indexOf('--projects')
const asked =
	process.argv.find((argument) => argument.startsWith('--projects='))?.slice('--projects='.length) ?? (flag >= 0 ? process.argv[flag + 1] : undefined)
const projects = asked ? asked.split(',') : ['main', ...Object.keys(EXTRA)]
for (const name of projects)
	if (name !== 'main' && !EXTRA[name]) throw new Error(`There is no project "${name}": they are main, ${Object.keys(EXTRA).join(', ')}`)
const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: 'inherit' })
const step = (text) => console.log(`\n── ${text}`)

step('building the packages')
run('npx', ['turbo', 'run', 'build', '--filter=./packages/*'], root)

/** A player who joins a project's server, and is seated first, with the project's own game (`npx tsx` reads it) */
const JOIN = `import assert from 'node:assert/strict'
import { connect, openSocket } from '@v12-engine/engine'
import { game } from './src/game.ts'

const [port, room = ''] = process.argv.slice(2)
const transport = await openSocket(\`ws://localhost:\${port}/\${room}\`)
const joining = connect(transport, { rules: game.toRules() })
transport.send(JSON.stringify({ type: 'join', name: 'Tester' }))
const session = await joining
assert.equal(session.playerId, 1)
console.log(\`server: a player joined on port \${port}\${room ? \` in the room \${room}\` : ''}, seated as player 1, sent \${session.snapshot().entities.length} things\`)
session.dispose()
`

const scratch = await mkdtemp(join(tmpdir(), 'v12-install-'))
// the project, and the packed packages beside it: a project is made in an empty folder
const project = join(scratch, 'game')
/** A packed package, as a project beside it in `scratch` names it */
const tarball = async (name) => `file:../${(await readdir(scratch)).find((file) => file.startsWith(`v12-engine-${name}-`) && file.endsWith('.tgz'))}`
/**
 * The renderer (`@v12-engine/render`), packed: what the client and the editor depend on, which a project does not name
 * itself, so it stands in for the published one by the project's `overrides` (npm's), not its dependencies
 */
async function renderFromPack(where) {
	const file = join(where, 'package.json')
	const made = JSON.parse(await readFile(file, 'utf8'))
	made.overrides = { ...made.overrides, '@v12-engine/render': await tarball('render') }
	await writeFile(file, `${JSON.stringify(made, null, '\t')}\n`)
}
try {
	step(`packing them, into ${scratch}`)
	for (const name of ['engine', 'render', 'client', 'editor', 'assets', 'create'])
		run('npm', ['pack', '--pack-destination', scratch, '--silent'], join(root, 'packages', name))

	if (projects.includes('main')) await mainProject()
	for (const name of projects.filter((name) => name !== 'main')) await extraProject(name, EXTRA[name])
	console.log(`\nThe packages install, and the games made with them (${projects.join(', ')}) run, type-check and build.`)
	if (keep)
		console.log(
			`The projects are kept in ${scratch}: cd into one and npm run dev, to look at it in a browser (/, /?editor, /?server or /?find-game beside npm run server; /campaign.html in game/)`
		)
} finally {
	if (!keep) await rm(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 })
}

/** The main project: melee with everything, the campaign's game beside it, and every check of the library in Node */
async function mainProject() {
	step('a project made as npm create @v12-engine makes one, that installs them')
	await createProject(project, {
		starter: 'melee',
		dependencies: {
			'@v12-engine/engine': await tarball('engine'),
			'@v12-engine/client': await tarball('client'),
			// the map editor's, in a project made with the editor (its layer names it)
			'@v12-engine/editor': await tarball('editor'),
			'@v12-engine/assets': await tarball('assets'),
			// the `v12` command (`npm run map`), a dev dependency of a project with the editor
			'@v12-engine/create': await tarball('create')
		}
	})
	// the checks the project does not have, beside it
	await cp(checks, project, { recursive: true })
	// with the campaign starter's game as it is written: a whole game, which names the library by its packages alone,
	// and its missions' maps, beside the project's own
	const campaign = join(root, 'packages/create/starters/campaign')
	await cp(join(campaign, 'src/campaign'), join(project, 'src/campaign'), { recursive: true })
	// (the two files with lines for the desktop layer, as a project without it has them)
	const { kept } = await import('../../packages/create/index.mjs')
	for (const file of ['src/campaign/game.ts', 'src/campaign/scenes.ts'])
		await writeFile(join(project, file), kept(await readFile(join(project, file), 'utf8'), { desktop: false }, file))
	await mkdir(join(project, 'src/maps'), { recursive: true })
	for (const file of await readdir(join(campaign, 'src/maps'))) await cp(join(campaign, 'src/maps', file), join(project, 'src/maps', file))
	// and the files it is played with that are its own (its folder, `games/campaign`): the shared ones are copied once
	// installed
	await cp(join(campaign, 'public'), join(project, 'public'), { recursive: true })
	const client = JSON.parse(await readFile(join(root, 'packages/client/package.json'), 'utf8'))
	await renderFromPack(project)
	// esbuild, for the checks: the project has no need of it
	const made = JSON.parse(await readFile(join(project, 'package.json'), 'utf8'))
	made.devDependencies.esbuild = '^0.28.0'
	await writeFile(join(project, 'package.json'), `${JSON.stringify(made, null, '\t')}\n`)
	run('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], project)
	// the files of the shared art the campaign's page asks for (the starter's `files.txt`), from the package as it was
	// installed: the page with it is built with no plugin, which would serve them
	const assets = join(project, 'node_modules/@v12-engine/assets')
	const groups = JSON.parse(await readFile(join(assets, 'manifest.json'), 'utf8')).groups
	const listed = (await readFile(join(campaign, 'files.txt'), 'utf8')).split('\n').map((line) => line.trim())
	for (const path of listed.filter((line) => line && !line.startsWith('#'))) {
		const group = Object.keys(groups).find((name) => groups[name].files[path])
		if (group && !existsSync(join(project, 'public', path))) await cp(join(assets, 'groups', group, path), join(project, 'public', path))
	}

	// one copy of what the client shares with its project (Babylon, the engine)
	for (const shared of Object.keys(client.peerDependencies)) {
		if (existsSync(join(project, 'node_modules/@v12-engine/client/node_modules', shared)))
			throw new Error(`the client was installed with a copy of ${shared} of its own`)
	}
	// and one Solid, the client's own dependency: a second would be a HUD its signals do not drive (S1, S2)
	await oneCopy(project, 'solid-js')

	step("the project's test of its rules")
	run('npm', ['test', '--silent'], project)

	step("the type checker, against the packages' own types: the project, and the campaign in it")
	run('npm', ['run', 'typecheck', '--silent'], project)

	step("the packages' published types read as they are, nothing skipped: what is @internal left out, none of it named")
	await strictTypes(project)

	step("the project's page, built, and what it loads at start")
	run('npm', ['run', 'build', '--silent', '--', '--logLevel', 'warn', '--manifest'], project)
	console.log(describeEager(await eagerJs(join(project, 'dist'), { editor: true, maxKB: MAIN_KB })))

	step("the project's server, joined by a player")
	await joinServer(project)

	step("the dev server, with the map editor's plugin in the project's config")
	run('node', ['editor-check.mjs'], project)

	// the packages' builds leave what is the project's bundler's to say (E2E plan B41): the page's isDev() true here
	step("the dev server says the page is being developed (import.meta.env.DEV, import.meta.hot), and the built page's build said it is not")
	run('node', ['dev-check.mjs'], project)

	// the project's own Vite reads its game: a map its generator makes is written and checked against the rules (the
	// campaign's maps beside it are of another game, and not checked here)
	step("the `v12` command (`npm run map`): a map generated and checked, with the project's own Vite")
	const game = JSON.parse(await readFile(join(project, 'package.json'), 'utf8')).name
	run('npm', ['run', 'map', '--silent', '--', 'generate', game, 'generated', '--seed', '1', '--size', '64'], project)
	run('npm', ['run', 'map', '--silent', '--', 'check', 'src/maps/generated.vgmap.json'], project)

	step('in Node as it is: the engine, a server, workers, the client with no page')
	run('node', ['check.mjs'], project)

	step("the page with the campaign's game, built by Vite with no plugin")
	run('npx', ['vite', 'build', '--config', 'vite.checks.config.mjs'], project)
	console.log(describeEager(await eagerJs(join(project, 'dist'), { editor: true, maxKB: CHECKS_KB })))
	const built = await readdir(join(project, 'dist/assets'))
	// (`.woff2`: the theme's typefaces, which come with the client and are asked of no font service; no `.wasm` since
	// Babylon's physics went, 2026-11-22: the paths' recast is in its own JavaScript)
	for (const kind of ['.js', '.css', '.woff2']) {
		if (!built.some((file) => file.endsWith(kind))) throw new Error(`the page was built without a ${kind} file`)
	}

	if (browser) {
		step('the built page in a real browser: each game draws, each editor opens')
		const { checkDevPage, checkInBrowser } = await import('./browser.mjs')
		await checkInBrowser(project)
		step("the game on the project's dev server in a real browser: the debug panel's button, which the built page has not")
		await checkDevPage(project)
	}

	step('and by esbuild, a bundler that knows nothing of Vite')
	// the project's game alone, in a page of its own
	await writeFile(
		join(project, 'small.ts'),
		"import { launch } from '@v12-engine/client'\nimport '@v12-engine/client/styles.css'\nimport '@v12-engine/client/fonts.css'\nimport { game } from './src/game'\nlaunch({ target: '#game', game })\n"
	)
	run(
		'npx',
		[
			'esbuild',
			'small.ts',
			'--bundle',
			'--format=esm',
			'--splitting',
			'--outdir=esbuild',
			'--loader:.svg=dataurl',
			'--loader:.woff2=file',
			'--log-level=warning'
		],
		project
	)
	const bundled = await readdir(join(project, 'esbuild'))
	for (const file of ['small.js', 'small.css']) {
		if (!bundled.includes(file)) throw new Error(`esbuild made no ${file}`)
	}
}

/**
 * The packages' published types (`scripts/types.mjs`: what is `@internal` left out) read by the type checker with
 * nothing skipped (`skipLibCheck: false`), every entry of each imported: an error in one of them fails, where a
 * project, which skips them, would only see `any`. What the other libraries' own types say is theirs (Ark UI's)
 */
async function strictTypes(project) {
	const packages = ['engine', 'render', 'client', 'editor']
	const entries = []
	for (const name of packages) {
		const packageJson = JSON.parse(await readFile(join(root, 'packages', name, 'package.json'), 'utf8'))
		for (const [entry, target] of Object.entries(packageJson.exports))
			if (typeof target === 'object' && target.types) entries.push(`${packageJson.name}${entry.slice(1)}`)
	}
	await writeFile(
		join(project, 'types-read.ts'),
		`${entries.map((entry, at) => `import * as entry${at} from '${entry}'`).join('\n')}\nexport const entries = [${entries.map((_, at) => `entry${at}`).join(', ')}]\n`
	)
	const config = JSON.parse(await readFile(join(project, 'tsconfig.json'), 'utf8'))
	await writeFile(
		join(project, 'tsconfig.types.json'),
		JSON.stringify({ compilerOptions: { ...config.compilerOptions, skipLibCheck: false }, include: ['types-read.ts'] }, null, '\t')
	)
	let said = ''
	try {
		execFileSync('npx', ['tsc', '-p', 'tsconfig.types.json'], { cwd: project, encoding: 'utf8' })
	} catch (error) {
		said = `${error.stdout ?? ''}${error.stderr ?? ''}`
	}
	const ours = said.split('\n').filter((line) => packages.some((name) => line.includes(`node_modules/@v12-engine/${name}/`)) && /error TS/.test(line))
	if (ours.length) throw new Error(`the published types do not read clean (${ours.length}):\n${ours.slice(0, 30).join('\n')}`)
	console.log(`${entries.length} entries of ${packages.join(', ')} read clean`)
}

/**
 * A project of a starter with options, made and installed as the main one is, outside the main one's folder: its
 * test where it has one, the type checker, its page built, its server joined where it has one; and with `--browser`,
 * its page drawn and its editor opened, with no file missing
 */
async function extraProject(name, { room, play = 'Play', dependencies = {}, maxKB, ...options }) {
	step(`${name}: a project of the ${options.starter} starter (${describe(options)}), that installs them`)
	const where = join(scratch, name)
	const made = await createProject(where, {
		...options,
		dependencies: {
			// the project's own, where it has any (`solid-js`: a Solid component of the project's names it)
			...dependencies,
			'@v12-engine/engine': await tarball('engine'),
			'@v12-engine/client': await tarball('client'),
			// the map editor's, in a project made with the editor (its layer names it)
			'@v12-engine/editor': await tarball('editor'),
			'@v12-engine/assets': await tarball('assets'),
			// the `v12` command (`npm run map`), a dev dependency of a project with the editor
			'@v12-engine/create': await tarball('create')
		}
	})
	await renderFromPack(where)
	run('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], where)
	// a project without the editor installs none of its packages, and its build has no chunk of it (`eagerJs` below)
	if (!made.editor) noEditorInstalled(where)
	// one Solid, whether the project names it or not
	await oneCopy(where, 'solid-js')
	if (made.tests) {
		step(`${name}: its test`)
		run('npm', ['test', '--silent'], where)
	}
	step(`${name}: the type checker, its page built, and what it loads at start`)
	run('npm', ['run', 'typecheck', '--silent'], where)
	run('npm', ['run', 'build', '--silent', '--', '--logLevel', 'warn', '--manifest'], where)
	console.log(describeEager(await eagerJs(join(where, 'dist'), { editor: made.editor, maxKB })))
	if (made.desktop) {
		step(`${name}: its desktop app packaged, and started where there is a screen`)
		const { packageAndStart } = await import('./desktop.mjs')
		console.log(JSON.stringify(await packageAndStart(where)))
	}
	if (made.server !== 'none') {
		step(`${name}: its server, joined by a player${room ? ` in the room ${room}` : ''}`)
		await writeFile(join(where, 'join-check.mjs'), JOIN)
		await joinServer(where, room ? [room] : [])
	}
	if (browser) {
		step(`${name}: the built page in a real browser`)
		const { checkPages } = await import('./browser.mjs')
		await checkPages(where, [
			{ path: '/', what: `${name}'s game`, play },
			...(made.editor ? [{ path: '/?editor', what: `${name}'s map editor`, editor: true }] : [])
		])
	}
}

/** What a project was made with, in a few words */
function describe({ starter, ...options }) {
	return (
		Object.entries(options)
			.map(([option, value]) => (value === true ? option : value === false ? `no ${option}` : `${option} ${value}`))
			.join(', ') || 'every option'
	)
}

/** Starts the project's server on a free port (`PORT=0`), has a player join it (`join-check.mjs`, given `args` after the port), and stops it */
async function joinServer(project, args = []) {
	const server = spawn('npm', ['run', 'server', '--silent'], {
		cwd: project,
		env: { ...process.env, PORT: '0' },
		stdio: ['ignore', 'pipe', 'inherit'],
		// a group of its own: npm runs the server in a shell of its own, which a signal to npm alone leaves running
		detached: true
	})
	try {
		const port = await new Promise((resolve, reject) => {
			let said = ''
			server.stdout.on('data', (chunk) => {
				said += chunk
				const found = /ws:\/\/localhost:(\d+)/.exec(said)
				if (found) resolve(found[1])
			})
			server.once('exit', (code) => reject(new Error(`the project's server stopped (${code}) before it listened: ${said}`)))
			setTimeout(() => reject(new Error(`the project's server did not say where it listens: ${said}`)), 60_000)
		})
		run('npx', ['tsx', 'join-check.mjs', port, ...args], project)
	} finally {
		// the whole group: npm, its shell and the server (else the server keeps this script from ending)
		// (Windows has no process groups to signal: taskkill ends the tree)
		if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
		else process.kill(-server.pid, 'SIGINT')
	}
}
